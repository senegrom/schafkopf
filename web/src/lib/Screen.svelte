<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Button as Choice, CardSet, Flag, Held, NetworkStatus, OnEarlier, Picture, RealEvening, Settings, State } from './types';
  import Bar from './Bar.svelte';
  import BillSheet from './BillSheet.svelte';
  import Button from './Button.svelte';
  import EarlierSheet from './EarlierSheet.svelte';
  import Foot from './Foot.svelte';
  import GuideSheet from './GuideSheet.svelte';
  import Hand from './Hand.svelte';
  import HelpSheet from './HelpSheet.svelte';
  import MoreSheet from './MoreSheet.svelte';
  import Naming from './Naming.svelte';
  import OutSheet from './OutSheet.svelte';
  import PriceSheet from './PriceSheet.svelte';
  import ReviewSheet from './ReviewSheet.svelte';
  import SaidSheet from './SaidSheet.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import Table from './Table.svelte';
  import TricksSheet from './TricksSheet.svelte';
  import { setOf } from '../cards/sets.js';
  import { earlierOf } from './earlier.js';
  import { heard } from './heard.js';
  import { Shapes } from './faces.js';
  import { ready, showSet } from './card-pictures.js';
  import { guessesOf, outOf } from './counting.js';
  import { pastOf } from './past.js';
  import { cameTooSoon, isForTheTable } from './press.js';
  import { moreOf, moveOf } from './screen.js';
  import { REVIEW_MARKS } from './words.de.js';

  // The whole of what is seen, from data alone: five rows that fill the window and stay where they are, and the sheet that lies over them.
  // `hand` is yours as it lies now, sorted for the game you are about to name; `note` is what the settings have to say, `network` how it stands with the
  // opponents that are chosen, and `ki` with whoever gives the tips and looks back at a deal with you, which `costs` so many bytes whoever has not got it yet; `on` holds
  // what every press leads to, with the engine's numbers for cards and games. `canGuess` says that the KI is here to guess who has which card, and `part` how much of it has come.
  // The side table has the same screen (SideScreen): a cross in place of the menu, which it calls by a name (`side`), and its own `bills`; and where the KI plays for you, `controls` under the foot.
  let { state: now, held, picture, hand, settings, network = { state: 'off', part: 0 }, ki = { state: 'off', part: 0 }, costs = 0, canGuess = false, part = 0, saved = true, note = '', side = null, bills, controls, on }: {
    state: State; held: Held; picture: Picture; hand: { hand: number[]; gap: number; trumps: number[] }; settings: Omit<Settings, 'rules'>; network?: NetworkStatus; ki?: NetworkStatus; costs?: number; canGuess?: boolean; part?: number; saved?: boolean; note?: string;
    side?: { name: string; end: string; word: string; onend: () => void } | null; bills?: Snippet; controls?: Snippet;
    on: { press(id: string): void; sheet(open: Held['sheet']): void; hurry(): void; lift(card: number | null): void; play(card: number): void; closed(move: number | null): void;
      pick(game: number): void; tout(on: boolean): void; pace(pace: Settings['pace']): void; twice(on: boolean): void; cards(id: string): void; opponent(id: Settings['opponent']): void;
      tips(when: Settings['tips']): void; shares(on: boolean): void; tally(on: boolean): void; guess(on: boolean): void; there(): void; restart(): void; update(): void; next(): void;
      part(line: number | null): void; look(step: number): void; go(by: -1 | 1): void; ask(card: number | null): void; bring(): void; leave(): void; explain(on: boolean): void; again?(): void; watch?(): void; earlier?: OnEarlier;
      real: Pick<RealEvening, 'tell' | 'type' | 'step' | 'write' | 'back' | 'ask' | 'restart'> | null };
  } = $props();

  // A set that was just chosen takes the place of the last one as soon as its pictures are there.
  let chosen = $derived(setOf(settings.cards)), isThere = $derived(!chosen.pictures || $ready.includes(chosen.pictures)), last = $state.raw<CardSet | null>(null);
  $effect.pre(() => { if (isThere) last = chosen; });
  let cards = $derived(isThere ? chosen : last ?? chosen);
  showSet(() => cards);

  const NAME_A_GAME = 34;
  let view = $derived(now.view);
  let mine = $derived(now.choices.filter(move => move < 32));
  let games = $derived(view.phase === 'name' && view.turn === 0 ? now.choices.filter(move => move >= NAME_A_GAME).map(move => move - NAME_A_GAME) : null);
  // The place of your card stays empty until the trick is gone, and where you lead the next one until then, so that no card moves as you press it.
  let leads = $derived(view.turn === 0 && !view.trick);
  let played = $derived((now.stage === 'full' || leads ? view.last : view.trick)?.cards[0] ?? null);
  // So many letters of the full size the line has room for on every phone. Only what one is told while one counts can be longer.
  const ROOM = 30;
  let long = $derived(Boolean(held.tally) && picture.line.length > ROOM);
  // Another number with every deal, every card of yours and every turn.
  let turn = $derived(now.deal * 100 + view.hand.length * 2 + (mine.length ? 1 : 0));
  // Kontra is asked for twice, before the lead and with the first card.
  let question = $derived(`${now.deal} ${view.said.length} ${view.trick !== null}`);

  // The flags of the games are on the panel, and not on the button that names the one you have picked.
  let flagsOfGames = $derived(Object.fromEntries(Object.entries(picture.flags).filter(([move]) => Number(move) >= NAME_A_GAME).map(([move, flag]) => [Number(move) - NAME_A_GAME, flag])));
  const flagOn = (button: Choice | null): Flag | null => (button && button.id !== 'name' ? picture.flags[moveOf(button.id, now, held) ?? -1] ?? null : null);
  let more = $derived(held.sheet === 'more' ? moreOf(now, held.tip) : null);
  let out = $derived(held.sheet === 'out' && held.tally ? outOf(held.tally, view) : null);
  let guesses = $derived(out && held.tally && held.guess?.parts ? guessesOf(held.guess.parts, held.tally, view).slice(0, Math.max(3, out.who.length)) : []);
  let past = $derived(held.sheet === 'review' && held.review ? pastOf(held.review, held.asked, ki) : null);
  // What the KI would cost whoever has the list gone through: nothing where it is here for something else.
  let earlier = $derived(held.earlier ? earlierOf(held.earlier, settings.opponent === 'gross' || settings.tips !== 'aus' ? 0 : costs) : null);

  // The button in the corner comes where the bare table was, with the last word of the others: just where somebody may be tapping to get on. And it changes its
  // words as the tip comes, which the second half of a double tap is not to open.
  let corner = $derived(picture.ask?.place === 'corner' ? picture.ask : null), shown = $derived(`${question} ${corner?.id}`);
  let since = 0, tapped = -Infinity;
  $effect.pre(() => { void shown; since = performance.now(); });
  const hurry = () => { tapped = performance.now(); on.hurry(); };
  const ask = (event: MouseEvent) => { if (corner && !cameTooSoon(event, since) && !isForTheTable(event, since, tapped)) on.press(corner.id); };

  // The fields lie on the table, where somebody may be tapping to get on: one that comes close upon a tap there still belongs to that.
  let came = 0;
  const areThere = $derived(picture.fields !== null);
  $effect.pre(() => { void areThere; came = performance.now(); });
  const openOut = (event: MouseEvent) => { if (event.detail === 0 || event.timeStamp - tapped > 400 && !isForTheTable(event, came, tapped)) on.sheet('out'); };

  // Going to the last trick and back changes the cards on the table without anybody playing them.
  let still = $state.raw(false), looked = false;
  $effect.pre(() => {
    still = held.last || looked;
    looked = held.last;
  });

  // Everything that is said, played and asked is told to a screen reader too, once.
  let told = $state(''), before: Picture | null = null;
  $effect.pre(() => {
    const words = heard(untrack(() => before), picture, view.trumps);
    before = picture;
    if (words) told = told || !side ? words : `${side.name}. ${words}`;
  });

  // A button that goes takes the focus with it: it goes on to the cards, where the keys of the game work.
  let screen: HTMLElement, had = false;
  $effect.pre(() => { void [picture, held.sheet]; had = Boolean(document.activeElement?.closest('main, dialog')); });
  $effect(() => { void [picture, held.sheet]; if (had && document.activeElement === document.body) screen.querySelector<HTMLElement>('.hand')?.focus({ preventScroll: true }); });
</script>

{#snippet naming()}<Naming open={games ?? []} picked={held.picked} tout={held.tout} flags={flagsOfGames} onpick={on.pick} ontout={on.tout} onclosed={game => on.closed(game === null ? null : NAME_A_GAME + game)} />{/snippet}

<Shapes />
<main class="screen" class:help={picture.flagged} class:watched={controls} data-side={side ? '' : undefined} data-cards={!cards.pictures || $ready.includes(cards.pictures) ? cards.id : null} data-network={network.state} data-ki={ki.state} data-news={held.news ? '' : undefined} bind:this={screen}>
  <Bar text={picture.bar} stake={picture.stake} line={picture.line} {long} dot={picture.dot} help={picture.help} opens={view.said.length > 0} onsaid={() => { if (view.said.length) on.sheet('said'); }} onmenu={side ? undefined : () => on.sheet('settings')} leave={side?.end} word={side?.word} onleave={side?.onend} />
  <Table seats={picture.seats} trumps={view.trumps} outline={picture.outline} large={picture.large} largeCard={picture.largeCard} largeSign={picture.largeSign} sie={now.stage === 'sie' ? view.sie : null} {still} panel={games ? naming : undefined} asks={corner !== null || picture.room === 'corner'} fields={picture.fields} onhurry={hurry} onout={openOut} />
  <p class="line" class:long>{picture.line}</p>
  <Hand cards={hand.hand} gap={hand.gap} trumps={hand.trumps} open={mine} lifted={held.lifted} {played} flags={picture.flags} twice={settings.twice} warns={settings.tips === 'warnen'} {turn} deal={now.deal} dealt={now.stage === 'dealt'} asleep={held.sheet !== null} onlift={on.lift} onplay={on.play} onclosed={on.closed} />
  <Foot left={picture.left} right={picture.right} ask={corner ? null : picture.ask} hasRoom={picture.room === 'right'} flags={[flagOn(picture.left), flagOn(picture.right)]} wide={picture.wide} window={now.window} paused={now.stands} {question} deal={now.deal}
    fields={picture.fields} you={picture.seats[0]} onpress={on.press} onout={openOut} />
  {@render controls?.()}
  {#if corner}<div class="ask" class:above={picture.seats[0].words !== ''}><Button words={corner.words} faint={corner.faint} opens={corner.id !== 'tip'} onpress={ask} /></div>{/if}
</main>
<p class="visually-hidden" role="status">{told}</p>
<!-- A tip often comes just after what it is about: said by a line of its own, neither takes the other's place. -->
<p class="visually-hidden" role="status">{picture.tip}</p>

{#if held.sheet === 'said'}<SaidSheet said={view.said} game={view.game} trumps={view.trumps} onclose={() => on.sheet(null)} />{/if}
{@render bills?.()}
{#if held.sheet === 'bill' && !bills && now.bill && view.game}<BillSheet bill={now.bill} game={view.game} trumps={view.trumps} totals={now.totals} open={held.part} decided={held.decided} onopen={on.part} ontricks={() => on.sheet('tricks')} onreview={() => on.sheet('review')} onnext={on.next} />{/if}
{#if held.sheet === 'tricks' && !bills && now.bill}<TricksSheet tricks={now.bill.all} trumps={view.trumps} onback={() => on.sheet('bill')} onnext={on.next} />{/if}
{#if held.sheet === 'settings'}<SettingsSheet {settings} {network} {costs} {saved} {note} help={picture.help} waits={held.waits} onpace={on.pace} onhelp={() => on.sheet('help')} oncards={on.cards} onopponent={on.opponent} onrestart={on.restart} onupdate={on.update} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'help'}<HelpSheet {settings} {ki} {costs} ontally={on.tally} ontips={on.tips} onshares={on.shares} ontwice={on.twice} onwatch={on.watch} onearlier={() => on.sheet('earlier')} onreal={on.there} onprice={() => on.sheet('price')} onguide={() => on.sheet('guide')} onclose={() => on.sheet(null)} />{/if}
{#if more}<MoreSheet {more} onclose={() => on.sheet(null)} />{/if}
{#if out}<OutSheet {out} guess={held.guess} cards={guesses} {part} {canGuess} onguess={on.guess} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'guide'}<GuideSheet onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'price' && held.real && on.real}<PriceSheet real={held.real} on={on.real} onclose={() => on.sheet(null)} />{/if}
<!-- It stays under a deal that was opened from it, which is why it comes first. -->
{#if earlier && on.earlier}<EarlierSheet {earlier} top={held.earlier?.top} at={held.earlier?.at} covered={past !== null} on={on.earlier} onclose={() => on.sheet(null)} />{/if}
<!-- Back to where it was opened from: a deal that was thrown in has no bill. -->
{#if past}<ReviewSheet {past} covered={held.explains} onlook={on.look} ongo={on.go} onask={on.ask} onbring={on.bring} onstop={on.leave} onexplain={() => on.explain(true)} onagain={on.again} onclose={() => on.sheet(earlier ? 'earlier' : now.bill ? 'bill' : null)} />{/if}
{#if past && held.explains}<GuideSheet marks={REVIEW_MARKS} onclose={() => on.explain(false)} />{/if}

<style>
  /* The table takes what the other rows leave, and is lit a little in the middle. */
  .screen { position: fixed; inset: 0 0 auto; display: grid; grid-template: auto minmax(0, 1fr) auto auto auto / minmax(0, 1fr); height: var(--high); background: radial-gradient(ellipse 95% 75% at 50% 40%, var(--felt-light), var(--felt) 65%, var(--felt-dark));
    touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  /* What one is told while one counts may be longer than all else, up to "Schellen-Sieben: kann gestochen werden", and is written a little smaller then, so that it stands there in one row. */
  .line { min-height: max(26px, var(--size-line) * 1.7); padding-inline: 8px; overflow: hidden; font-size: var(--size-line); font-weight: 700; line-height: max(26px, var(--size-line) * 1.7); text-align: center; white-space: nowrap; text-overflow: ellipsis; }
  .long { font-size: min(var(--size-line), 4.6vw); }
  /* As long as there are tips the hand has room for their flags above it, so that nothing moves as one comes. */
  .help { --flags: var(--flag); }
  /* Where the foot asks something, the button for a tip is above it in the lower right corner of the table: under the card there, which ends so far below the
     middle, or on a lower table clear of what you have said last (`above`). On a wide screen it is in line with the seats. The table keeps clear of it too, and
     both reckon with --ask, from the lower edge of the table and by its height, which for the button is that of the row. */
  .screen { --ends: 52px; --ask: min(64px, 50cqh - var(--ends) - var(--button-high) - 10px); }
  .ask { --side-button: 88px; --mine: 44px; --ask: min(64px, 50% - var(--ends) - var(--button-high) - 10px); position: absolute; grid-area: 2 / 1 / 3 / 2; z-index: 1; right: max(8px, (100% - 752px) / 2); bottom: var(--ask); width: var(--side-button); }
  .above { bottom: max(var(--mine), var(--ask)); }
  @media (max-height: 500.98px) and (orientation: portrait) { .ask { --button-high: 44px; --mine: 36px; } }
  @media (min-width: 360px) { .screen { --ends: 67px; } .ask { --side-button: 96px; } }
  @media (min-width: 360px) { .line { min-height: max(28px, var(--size-line) * 1.7); line-height: max(28px, var(--size-line) * 1.7); } }
  @media (min-width: 761px) and (min-height: 501px) {
    .line { min-height: max(32px, var(--size-line) * 1.8); line-height: max(32px, var(--size-line) * 1.8); }
    .ask { --side-button: 130px; }
  }

  .watched { grid-template-rows: auto minmax(0, 1fr) auto auto auto auto; }
  /* Under the foot the controls have the edge of the phone. It is as high with one of its own buttons as with a question. */
  .watched { --least: max(var(--button-high) + 8px, var(--size-button) * 3.75); }
  .watched > :global(footer) { min-height: var(--least); padding-block: 4px; }
  /* "mindestens Wenz-Tout" stands in one line there, in the iPhone's font too. */
  @media (max-width: 359.98px) { .watched > :global(footer small) { font-size: .74em; } }
  /* The table is so much lower for them that on a phone the large words always take the place of the bubble which says the same (Table). */
  @media (max-width: 760.98px) { .watched :global(.shows .bubble) { display: none; } }
  /* Where the page is enlarged as well, all games have room only in place of the hand, and the last words of the others in place of yours. */
  @media (max-height: 500.98px) and (orientation: portrait) {
    .watched:has(:global(.naming)) > :global(.hand), .watched :global([data-place='0'] .bubble) { display: none; }
  }
  /* On a low phone the seats beside you stand a little higher, so that there is room for the two fields under their cards. */
  @media (max-height: 600.98px) and (max-width: 760.98px) and (orientation: portrait) { .watched > :global(.table) { --drop: 28px; } }
  /* A lower table has no room for two that a finger finds. The one for a phone on its side stands in the foot then, where at your own table the button for a tip is. */
  @media (max-height: 540.98px) and (orientation: portrait) {
    .watched :global(.table .tally) { display: none; }
    .watched > :global(footer:not(.wide) .counts) { display: block; grid-area: 1 / 3; }
    .watched > :global(footer:not(.wide) .small) { display: grid; }
  }

  /* On its side: the bar has the line, and the buttons stand in a column beside the table and the hand. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .screen, .watched { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) auto; padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px); }
    .screen > :global(header) { grid-area: 1 / 1 / 2 / 3; margin-inline: calc(-1 * env(safe-area-inset-left, 0px)) calc(-1 * env(safe-area-inset-right, 0px)); }
    .screen > :global(.table) { grid-area: 2 / 1; }
    .screen > :global(.hand) { grid-area: 3 / 1; }
    .screen > :global(footer) { grid-area: 2 / 2 / 4 / 3; }
    .watched > :global(footer) { --button-high: 44px; --size-button: min(.875rem, 2.2vw); grid-area: 2 / 2 / 3 / 3; gap: 4px; min-height: 0; padding-block: 2px; }
    .watched > :global(.controls) { grid-area: 3 / 2 / 4 / 3; align-self: end; }
    .line { display: none; }
    .ask { grid-area: 2 / 2 / 4 / 3; inset: 8px 8px auto; width: auto; }
  }
</style>
