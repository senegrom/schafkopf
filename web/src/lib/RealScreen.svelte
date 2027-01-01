<script lang="ts">
  import { untrack } from 'svelte';
  import { FILES } from '../../network/files.js';
  import type { Aside, CardSet, Entry, Ledger, OnEarlier, Place, RealButton, RealEvening, RealHeld, RealPicture, RealState, Settings } from './types';
  import Bar from './Bar.svelte';
  import BillSheet from './BillSheet.svelte';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import ChangeSheet from './ChangeSheet.svelte';
  import Counts from './Counts.svelte';
  import EarlierSheet from './EarlierSheet.svelte';
  import GuideSheet from './GuideSheet.svelte';
  import Hand from './Hand.svelte';
  import Keys from './Keys.svelte';
  import MoreSheet from './MoreSheet.svelte';
  import Naming from './Naming.svelte';
  import OutSheet from './OutSheet.svelte';
  import Places from './Places.svelte';
  import PriceSheet from './PriceSheet.svelte';
  import RealSheet from './RealSheet.svelte';
  import ReviewSheet from './ReviewSheet.svelte';
  import SaidSheet from './SaidSheet.svelte';
  import Words from './Words.svelte';
  import { setOf } from '../cards/sets.js';
  import { ready, showSet } from './card-pictures.js';
  import { guessesOf, outOf } from './counting.js';
  import { earlierOf } from './earlier.js';
  import { Shapes } from './faces.js';
  import { heardThere } from './heard.js';
  import { pastOf } from './past.js';
  import { cameTooSoon, onePress } from './press.js';
  import { showReal, sortedHand } from './real-screen.js';
  import { canEndEarly } from './real-table.js';
  import { moreOf } from './screen.js';
  import { AND_ON, BACK, CHANGE, GUESS_MEANS_THERE, NAMES_THERE, NEXT_DEAL, NOT_WRITTEN, REAL_TABLE, REVIEW, REVIEW_MARKS_THERE, WRITE } from './words.de.js';

  // A game with real cards, told by whoever holds the phone, from data alone: the four at the table with the cards of this trick, what is asked, the zone in which it is answered, your hand and
  // the foot. All of it stays where it is from one answer to the next, and only the zone holds something else. `on` holds what every press leads to; `ledger` is the evening, whose totals
  // stand under the bill; `isPaid` says that the large network is loaded for the other table as well, `waits` that there is a new version, and `note` why it could not be loaded.
  let { state: now, held, settings, ledger, isPaid = false, canGuess = false, part = 0, waits = false, note = '', on }: {
    state: RealState; held: RealHeld; settings: Pick<Settings, 'cards' | 'realTips' | 'tally'>; ledger: Ledger; isPaid?: boolean; canGuess?: boolean; part?: number; waits?: boolean; note?: string;
    on: { tap(card: number): void; tell(entry: Entry): void; nobody(): void; back(): void; deals(place: Place): void; change(at: number | null, card?: number): void; own(card: number): void; next(writes: boolean): void; early(isEarly: boolean): void; finish(): void;
      lift(card: number | null): void; aside(word: Aside | null): void; sheet(open: RealHeld['sheet'], more?: number): void; want(index: number): void; tips(isOn: boolean): void; tally(on: boolean): void; guess(on: boolean): void; update(): void; leave(): void;
      past: { look(step: number): void; go(by: -1 | 1): void; ask(card: number | null): void; bring(): void; leave(): void; explain(isOn: boolean): void }; earlier: OnEarlier;
      real: Pick<RealEvening, 'tell' | 'type' | 'step' | 'write' | 'back' | 'ask' | 'restart'> };
  } = $props();

  // As at the other table (Screen): a set that was just chosen takes the place of the last one as soon as its pictures are there.
  let wished = $derived(setOf(settings.cards)), isThere = $derived(!wished.pictures || $ready.includes(wished.pictures)), last = $state.raw<CardSet | null>(null);
  $effect.pre(() => { if (isThere) last = wished; });
  let cards = $derived(isThere ? wished : last ?? wished);
  showSet(() => cards);

  const NAME = 34;
  let picture = $derived(showReal(now, held)), isOn = $derived(settings.realTips !== false), { view, stage } = $derived(now);
  let hand = $derived(view ?? sortedHand(now.hand)), isYours = $derived(picture.zone === 'tip'), open = $derived(stage === 'hand' ? hand.hand : isYours && !now.change ? now.asks!.open.map(({ move }) => move) : []);
  // The place of your card stays empty until the trick is gone, and where you lead the next one until then, so that no card moves as you press it.
  let played = $derived((isYours && !view?.trick ? view?.last : view?.trick)?.cards[0] ?? null);
  let games = $derived(Object.fromEntries(Object.entries(picture.flags).filter(([move]) => Number(move) >= NAME).map(([move, flag]) => [Number(move) - NAME, flag])));
  /** The line of the bill that says what it stands for. */
  let opened = $state.raw<{ deal: number; line: number | null }>({ deal: 0, line: null });
  let more = $derived(held.sheet === 'more' ? moreOf(now.mine[held.more]?.state, held.tips[held.more], NAMES_THERE) : null);

  let out = $derived(held.sheet === 'out' && held.tally && view ? outOf(held.tally, view, NAMES_THERE) : null);
  let guesses = $derived(out && held.tally && view && held.guess?.parts ? guessesOf(held.guess.parts, held.tally, view).slice(0, Math.max(3, out.who.length)) : []);

  /** The deal that one looks back at. */
  let past = $derived(held.sheet === 'review' && held.back ? pastOf(held.back.review, held.back.asked, held.back.ki) : null);
  let earlier = $derived(held.earlier ? earlierOf(held.earlier, isPaid || settings.realTips ? 0 : FILES.large.bytes) : null);

  // A Tout is meant for the one question that is asked.
  let tout = $state(false);
  $effect.pre(() => { void [now.at, now.change]; tout = false; });
  const name = (game: number | null) => { if (game !== null) on.tell({ place: (now.change ?? now.asks)?.place ?? null, move: NAME + game }); };

  // Where the zone holds something else, the second half of a double tap would answer what nobody has read yet. The cards to tap on stay as they are from one answer to the next, and whoever
  // is quick with them loses none.
  let holds = $derived(picture.zone === 'keys' ? 'keys' : [picture.zone, held.aside, now.change?.about, now.asks?.what, now.deal].join()), since = 0;
  $effect.pre(() => { void holds; since = performance.now(); });
  const tooSoon = (event: MouseEvent) => { if (cameTooSoon(event, since)) event.stopPropagation(); };

  // A card of your hand goes as the finger leaves it, and the click that comes after that finds what has taken its place: the next one's cards on a phone on its side, or the bill.
  let gone = -Infinity;
  function lay(card: number) { gone = performance.now(); on.tap(card); }
  function ownClick(event: MouseEvent) {
    if (event.detail && event.timeStamp - gone < 350) { event.stopPropagation(); event.preventDefault(); }
    gone = -Infinity;
  }

  function press({ id, entry }: RealButton) {
    const [what, which] = id.split('-');
    if (entry) on.tell(entry);
    else if (what === 'nobody') on.nobody();
    else if (what === 'back') { if (held.aside) on.aside(null); else on.back(); }
    else if (what === 'aside') on.aside(which as Aside);
    else if (what === 'more') on.sheet('more', Number(which));
    else if (what === 'tip') on.want(Number(which));
    else if (what === 'change' || what === 'out') on.sheet(what);
    else if (what === 'early') on.early(true);
  }

  // What comes to lie there and what is asked is told to a screen reader too, and what the KI would do in a line of its own.
  let told = $state(''), before = untrack(() => ({ state: now, picture }));
  $effect.pre(() => {
    const words = heardThere(before, { state: now, picture });
    before = { state: now, picture };
    if (words) told = words;
  });

  // A button that goes takes the focus with it: it goes on to where the next answer is given.
  let screen: HTMLElement, had = false;
  $effect.pre(() => { void [picture, held.sheet]; had = Boolean(document.activeElement?.closest('main, dialog')); });
  $effect(() => { void [picture, held.sheet]; if (had && document.activeElement === document.body) screen.querySelector<HTMLElement>(isYours ? '.hand' : '.zone [tabindex="0"], .zone button')?.focus({ preventScroll: true }); });
  function key(event: KeyboardEvent) {
    if (event.key !== 'Backspace' || held.sheet || now.isEarly || event.repeat || event.target instanceof Element && event.target.closest('input')) return;
    event.preventDefault();
    press(picture.foot[0]!);
  }
</script>

<svelte:window onkeydown={key} onclickcapture={ownClick} />

{#snippet advice(says: NonNullable<RealPicture['says']>)}
  <div class="says list">
    {#if isYours}<div class="spot">{#if says.card !== null}{@const card = says.card}<button aria-label={says.title} onclick={onePress(() => on.tap(card))}><Card number={card} trump={view?.trumps.includes(card)} /></button>{/if}</div>{/if}
    <div><h2><Words words={says.title} /></h2>{#each says.lines as words, index (index)}<p><Words {words} /></p>{/each}</div>
  </div>
{/snippet}

<Shapes />
<main class="real" class:help={isOn} data-zone={picture.zone} data-cards={!cards.pictures || $ready.includes(cards.pictures) ? cards.id : null} data-ki={held.ki.state} bind:this={screen}>
  <Bar text={picture.bar} stake={picture.stake} line={picture.line} dot={waits} help={isOn || settings.tally} opens={Boolean(view?.said.length)} menu={REAL_TABLE} onsaid={() => { if (view?.said.length) on.sheet('said'); }} onmenu={() => on.sheet('menu')} onleave={on.leave} />
  <Places seats={picture.seats} ondeals={on.deals} onchange={on.change} />
  <p class="line" style:--letters={picture.line.length}>{picture.line}</p>
  <section class="zone" aria-label={picture.line} onclickcapture={tooSoon}>
    {#if picture.zone === 'keys'}<Keys open={picture.open} chosen={picture.chosen} trumps={view?.trumps ?? []} label={picture.line} onpress={on.tap} />
    {:else if picture.zone === 'games'}<Naming open={picture.open.map(move => move - NAME)} {tout} flags={games} direct onpick={name} ontout={isOn => { tout = isOn; }} onclosed={name} />
    {:else}
      {#if picture.says}{@render advice(picture.says)}{/if}
      {#if picture.fields}<div class="counts"><Counts fields={picture.fields} apart onopen={onePress(() => on.sheet('out'))} /></div>{/if}
      {#if picture.who.length}<div class="who">{#each picture.who as one (one.id)}<div><Button words={one.words} flag={one.flag} onpress={() => press(one)} /></div>{/each}</div>{/if}
    {/if}
  </section>
  <div class="mine" class:aside={picture.zone === 'keys' || picture.zone === 'games' && now.asks?.place !== 0}>
    <Hand cards={hand.hand} gap={hand.gap} trumps={hand.trumps} {open} lifted={held.lifted} {played} flags={isYours ? picture.flags : {}} twice={false} turn={now.at} deal={now.deal} asleep={held.sheet !== null || now.isEarly || !isYours} still onlift={on.lift} onplay={lay} onclosed={lay} />
  </div>
  <footer>
    {#each picture.foot as button, index (index)}
      <div>{#if button}<Button words={button.words} faint={button.faint} flag={button.flag} opens={['change', 'early', 'out'].includes(button.id) || button.id.startsWith('more')} onpress={() => press(button)} />{/if}</div>
    {/each}
  </footer>
</main>
<p class="visually-hidden" role="status">{told}</p>
<p class="visually-hidden" role="status">{picture.tip}</p>

{#if stage === 'over' && now.bill && view?.game && !now.change && !held.sheet}
  <BillSheet bill={now.bill} game={view.game} trumps={view.trumps} totals={ledger.totals} four={NAMES_THERE} open={opened.deal === now.deal ? opened.line : null} onopen={line => { opened = { deal: now.deal, line }; }}>
    {#snippet others()}
      <div class="after">
        <div class="again">
          <Button words={BACK} onpress={on.back} />
          <Button words={CHANGE} opens onpress={() => on.sheet('change')} />
          <!-- In a Sie there was nothing to decide. -->
          {#if view.game?.kind !== 'sie'}<Button words={REVIEW} opens onpress={() => on.sheet('review')} />{/if}
        </div>
        <Button words={NEXT_DEAL} small={NOT_WRITTEN} onpress={() => on.next(false)} />
        <Button words={WRITE} small={AND_ON} main onpress={() => on.next(true)} />
      </div>
    {/snippet}
  </BillSheet>
{/if}
{#if held.sheet === 'menu'}<RealSheet {isOn} {isPaid} tally={settings.tally} ki={held.ki} isKept={now.isKept} canLeave={stage === 'asks'} canEnd={canEndEarly(now)} canLook={held.canLook} {waits} {note} onupdate={on.update} ontally={on.tally} ontips={on.tips} onprice={() => on.sheet('price')} onreview={() => on.sheet('review')} onearlier={() => on.sheet('earlier')} onearly={() => on.early(true)} onguide={() => on.sheet('guide')} onnext={() => on.next(false)} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'change'}<ChangeSheet state={now} onchange={on.change} onown={on.own} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'said' && view}<SaidSheet said={view.said} game={view.game} trumps={view.trumps} four={NAMES_THERE} onclose={() => on.sheet(null)} />{/if}
{#if more}<MoreSheet {more} onclose={() => on.sheet(null)} />{/if}
{#if out}<OutSheet {out} guess={held.guess} cards={guesses} {part} {canGuess} means={GUESS_MEANS_THERE} onguess={on.guess} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'price'}<PriceSheet real={ledger} on={on.real} onclose={() => on.sheet(null)} />{/if}
{#if now.isEarly && ledger.early}<PriceSheet real={ledger} on={on.real} onwrite={on.finish} onclose={() => on.early(false)} />{/if}
{#if held.sheet === 'guide'}<GuideSheet onclose={() => on.sheet(null)} />{/if}
<!-- It stays under a deal that was opened from it, which is why it comes first. -->
{#if earlier}<EarlierSheet {earlier} top={held.earlier?.top} at={held.earlier?.at} covered={past !== null} on={on.earlier} onclose={() => on.sheet(null)} />{/if}
{#if past}<ReviewSheet {past} covered={held.back?.explains} four={NAMES_THERE} onlook={on.past.look} ongo={on.past.go} onask={on.past.ask} onbring={on.past.bring} onstop={on.past.leave} onexplain={() => on.past.explain(true)} onclose={() => on.sheet(earlier ? 'earlier' : null)} />{/if}
{#if past && held.back?.explains}<GuideSheet marks={REVIEW_MARKS_THERE} onclose={() => on.past.explain(false)} />{/if}

<style>
  /* Six rows that fill the window. All but the zone are as high in every state, and the zone has what they leave: room for all 32 cards, each as large as a finger needs it, on a phone of 320 by 568
     too. Where a window is lower the hand gives way first, which is here for a look and a tap alone, as the cards themselves are in one's other hand. */
  .real { --around: 494px; --root-card: var(--card); position: fixed; inset: 0 0 auto; display: grid; grid-template: auto auto auto minmax(0, 1fr) auto auto / minmax(0, 1fr); height: var(--high); background: radial-gradient(ellipse 95% 75% at 50% 40%, var(--felt-light), var(--felt) 65%, var(--felt-dark));
    touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .help { --flags: var(--flag); }
  /* A long sentence is written a little smaller, so that all of it stands there in one row. */
  .line:empty::before { content: "\200b"; }
  .line { --size: min(var(--size-line), 4.9vw, 178vw / max(1, var(--letters))); min-height: 26px; padding-inline: 8px; overflow: hidden; font-size: var(--size); font-weight: 700; line-height: max(26px, var(--size) * 1.6); text-align: center; white-space: nowrap; text-overflow: ellipsis; }
  .mine { --card: min(var(--root-card), max(32px, (var(--high) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - var(--around)) / 1.8)); --size-flag: min(var(--flag) - 1px, .36 * var(--card)); min-width: 0; }

  .zone { container: table / size; position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; margin-inline: 2px; }
  .zone > :global(.keys) { margin: auto; }
  /* Where it goes on beyond its edge a shadow lies there, as in a sheet. */
  .zone > :global(.list) { overflow: auto; overscroll-behavior: contain; padding: 2px 3px; border-radius: 12px; box-shadow: 0 0 0 1px var(--edge-quiet); background: linear-gradient(var(--sheet) 40%, transparent) top / 100% 28px, linear-gradient(transparent, var(--sheet) 60%) bottom / 100% 28px,
    linear-gradient(#000b, transparent) top / 100% 12px, linear-gradient(transparent, #000b) bottom / 100% 12px, var(--sheet); background-repeat: no-repeat; background-attachment: local, local, scroll, scroll, local; }
  .says { flex: 1 1 0; min-height: 0; display: flex; gap: 12px; align-items: safe center; width: 100%; max-width: 560px; margin-inline: auto; font-size: min(1rem, 4.7vw); line-height: 1.3; }
  .zone > :global(.says.list) { padding: 8px 12px; }
  .says > div:last-child { flex: 1; min-width: 0; }
  .counts { display: flex; gap: 6px; align-items: center; justify-content: center; height: 100%; padding-inline: 2px; }
  h2 { font-size: 1.2em; font-weight: 700; }
  .says p { margin-top: 6px; }
  /* The card is large enough to be seen from where the phone lies, and its place is there before it comes. */
  .spot { flex: none; width: min(32cqw, (100cqh - 24px) / 1.8, 130px); aspect-ratio: 5 / 9; border-radius: 8px; box-shadow: inset 0 0 0 1.5px var(--edge-quiet); }
  .spot button { display: block; width: 100%; border-radius: 8px; }
  .spot button:active { filter: brightness(.88); }

  .who { --under-flag: calc(var(--flags) / 2 + 1px); flex: none; display: flex; flex-wrap: wrap; gap: 8px 6px; width: 100%; max-width: 560px; margin: auto auto 2px; padding-inline: 4px; }
  .who > div { flex: 1 1 30%; }
  /* The row above is only 8 away. */
  .who > div:nth-child(n + 4) { --above: 7px; }

  footer { --under-flag: calc(var(--flags) / 2 + 1px); --size-button: min(.9375rem, 4.4vw, 14.5px); --button-inner: 2px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; align-items: center; min-height: calc(var(--foot-high) + env(safe-area-inset-bottom, 0px));
    padding: 6px max(6px, (100% - 560px) / 2) calc(6px + env(safe-area-inset-bottom, 0px)); background: var(--felt-deep); }
  /* The place of a button that is not there now is as high, and the others stay where they are. */
  footer > div { display: grid; align-self: stretch; align-content: center; }
  .after { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  /* Each as wide as its word needs it, or all three have no room beside each other on a small phone. */
  .again { grid-column: 1 / -1; display: flex; gap: 8px; }
  .again > :global(.button) { flex: 1 1 auto; width: auto; }

  @media (min-width: 360px) { .real { --around: 510px; } }
  @media (max-height: 640px) and (orientation: portrait) { .real { --foot-high: 60px; --button-high: 48px; } }
  @media (min-width: 360px) and (max-height: 640px) and (orientation: portrait) { .real { --around: 498px; } }
  @media (min-width: 761px) and (min-height: 501px) {
    .real { --around: 526px; }
    .line { line-height: max(32px, var(--size) * 1.8); }
    footer { --size-button: min(1.0625rem, max(15px, 2.4vh), 20px); }
  }

  /* Where the page is enlarged as well the hand gives its place to the cards to tap on and to the games. */
  @media (max-width: 307.98px) { .aside, .real:has(:global(.naming)) > .mine { display: none; } .zone > :global(.keys.list) { border-radius: 3px; } }

  /* On its side: the four at the left, the buttons at the right, and the line in the bar. While a card of somebody else is told the hand gives its place to the cards to tap on, or they would have none. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .real { grid-template: auto minmax(0, 1fr) auto / min(18.7vw, 128px) minmax(0, 1fr) auto; padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px); }
    .real > :global(header) { grid-area: 1 / 1 / 2 / 4; margin-inline: calc(-1 * env(safe-area-inset-left, 0px)) calc(-1 * env(safe-area-inset-right, 0px)); }
    .real > :global(.places) { grid-area: 2 / 1 / 4 / 2; }
    .line { display: none; }
    .zone > :global(.keys.list) { padding-block: 1px; }
    .zone { grid-area: 2 / 2; }
    .real:has(> .aside) .zone { grid-area: 2 / 2 / 4 / 3; }
    .aside { display: none; }
    .mine { --card: min((100vw - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px) - min(18.7vw, 128px) - var(--buttons) - 16px - 2 * var(--side) - 7 * var(--gap) - var(--group)) / 8, .17 * var(--high)); grid-area: 3 / 2; }
    .who { --under-flag: calc(var(--flags) + 2px); --size-button: min(1rem, 2.4vw); --button-inner: 3px; flex-wrap: nowrap; }
    .who > div { flex: 1 1 0; min-width: 44px; }
    footer { --one: 64px; grid-area: 2 / 3 / 4 / 4; --under-flag: calc(var(--flags) + 2px); --size-button: min(.9375rem, 2.4vw); grid-template: repeat(4, minmax(0, var(--one))) / minmax(0, 1fr); align-content: end; gap: 2px; width: calc(var(--buttons) + 16px); min-height: 0; padding: 2px 8px calc(4px + env(safe-area-inset-bottom, 0px)); background: none; }
    /* All five below each other, each as high as a finger needs it, fill the lowest window. */
    .after { --button-high: 44px; grid-template-columns: 1fr; gap: 6px; }
    .again { display: contents; }
    .again > :global(.button) { width: 100%; }
  }
  /* On whole points, or the words on a flag are blurred. */
  @supports (width: round(down, 1px, 2px)) {
    @media (max-height: 500.98px) and (orientation: landscape) { footer { --one: round(down, min(64px, (var(--high) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 56px) / 4), 2px); } }
  }
</style>
