<script lang="ts">
  import { untrack } from 'svelte';
  import type { CardSet, Held, NetworkStatus, Picture, Settings, State } from './types';
  import Bar from './Bar.svelte';
  import BillSheet from './BillSheet.svelte';
  import Foot from './Foot.svelte';
  import Hand from './Hand.svelte';
  import Naming from './Naming.svelte';
  import SaidSheet from './SaidSheet.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import Table from './Table.svelte';
  import TricksSheet from './TricksSheet.svelte';
  import { setOf } from '../cards/sets.js';
  import { heard } from './heard.js';
  import { Shapes } from './faces.js';
  import { ready, showSet } from './card-pictures.js';

  // The whole of what is seen, from data alone: five rows that fill the window and stay where they are, and the sheet that lies over them.
  // `hand` is yours as it lies now, sorted for the game you are about to name; `note` is what the settings have to say, and `network` how it stands with
  // the opponents that are chosen; `on` holds what every press leads to, with the engine's numbers for cards and games.
  let { state: now, held, picture, hand, settings, network = { state: 'off', part: 0 }, saved = true, note = '', on }: {
    state: State; held: Held; picture: Picture; hand: { hand: number[]; gap: number; trumps: number[] }; settings: Omit<Settings, 'rules'>; network?: NetworkStatus; saved?: boolean; note?: string;
    on: { press(id: string): void; sheet(open: Held['sheet']): void; hurry(): void; lift(card: number | null): void; play(card: number): void; closed(move: number | null): void;
      pick(game: number): void; tout(on: boolean): void; pace(pace: Settings['pace']): void; twice(on: boolean): void; cards(id: string): void; opponent(id: Settings['opponent']): void; restart(): void; update(): void; next(): void };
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
  // Another number with every deal, every card of yours and every turn.
  let turn = $derived(now.deal * 100 + view.hand.length * 2 + (mine.length ? 1 : 0));
  // Kontra is asked for twice, before the lead and with the first card.
  let question = $derived(`${now.deal} ${view.said.length} ${view.trick !== null}`);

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
    if (words) told = words;
  });

  // A button that goes takes the focus with it: it goes on to the cards, where the keys of the game work.
  let screen: HTMLElement, had = false;
  $effect.pre(() => { void [picture, held.sheet]; had = Boolean(document.activeElement?.closest('main, dialog')); });
  $effect(() => { void [picture, held.sheet]; if (had && document.activeElement === document.body) screen.querySelector<HTMLElement>('.hand')?.focus({ preventScroll: true }); });
</script>

{#snippet naming()}<Naming open={games ?? []} picked={held.picked} tout={held.tout} onpick={on.pick} ontout={on.tout} onclosed={game => on.closed(game === null ? null : NAME_A_GAME + game)} />{/snippet}

<Shapes />
<main class="screen" data-cards={!cards.pictures || $ready.includes(cards.pictures) ? cards.id : null} data-network={network.state} bind:this={screen}>
  <Bar text={picture.bar} stake={picture.stake} line={picture.line} dot={picture.dot} opens={view.said.length > 0} onsaid={() => { if (view.said.length) on.sheet('said'); }} onmenu={() => on.sheet('settings')} />
  <Table seats={picture.seats} trumps={view.trumps} outline={picture.outline} large={picture.large} largeCard={picture.largeCard} largeSign={picture.largeSign} sie={now.stage === 'sie' ? view.sie : null} {still} panel={games ? naming : undefined} onhurry={on.hurry} />
  <p class="line">{picture.line}</p>
  <Hand cards={hand.hand} gap={hand.gap} trumps={hand.trumps} open={mine} lifted={held.lifted} {played} twice={settings.twice} {turn} deal={now.deal} dealt={now.stage === 'dealt'} asleep={held.sheet !== null} onlift={on.lift} onplay={on.play} onclosed={on.closed} />
  <Foot left={picture.left} right={picture.right} wide={picture.wide} window={now.window} paused={held.sheet !== null} {question} deal={now.deal} you={picture.seats[0]} onpress={on.press} />
</main>
<p class="visually-hidden" role="status">{told}</p>

{#if held.sheet === 'said'}<SaidSheet said={view.said} onclose={() => on.sheet(null)} />{/if}
{#if held.sheet === 'bill' && now.bill && view.game}<BillSheet bill={now.bill} game={view.game} totals={now.totals} ontricks={() => on.sheet('tricks')} onnext={on.next} />{/if}
{#if held.sheet === 'tricks' && now.bill}<TricksSheet tricks={now.bill.all} trumps={view.trumps} onback={() => on.sheet('bill')} onnext={on.next} />{/if}
{#if held.sheet === 'settings'}<SettingsSheet {settings} {network} {saved} {note} waits={held.waits} onpace={on.pace} ontwice={on.twice} oncards={on.cards} onopponent={on.opponent} onrestart={on.restart} onupdate={on.update} onclose={() => on.sheet(null)} />{/if}

<style>
  /* The table takes what the other rows leave, and is lit a little in the middle. */
  .screen { position: fixed; inset: 0 0 auto; display: grid; grid-template: auto minmax(0, 1fr) auto auto auto / minmax(0, 1fr); height: var(--high); background: radial-gradient(ellipse 95% 75% at 50% 40%, var(--felt-light), var(--felt) 65%, var(--felt-dark));
    touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .line { min-height: max(26px, var(--size-line) * 1.7); padding-inline: 8px; overflow: hidden; font-size: var(--size-line); font-weight: 700; line-height: max(26px, var(--size-line) * 1.7); text-align: center; white-space: nowrap; text-overflow: ellipsis; }
  @media (min-width: 360px) { .line { min-height: max(28px, var(--size-line) * 1.7); line-height: max(28px, var(--size-line) * 1.7); } }
  @media (min-width: 761px) and (min-height: 501px) { .line { min-height: max(32px, var(--size-line) * 1.8); line-height: max(32px, var(--size-line) * 1.8); } }

  /* On its side: the bar has the line, and the buttons stand in a column beside the table and the hand. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .screen { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) auto; padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px); }
    .screen > :global(header) { grid-area: 1 / 1 / 2 / 3; margin-inline: calc(-1 * env(safe-area-inset-left, 0px)) calc(-1 * env(safe-area-inset-right, 0px)); }
    .screen > :global(.table) { grid-area: 2 / 1; }
    .screen > :global(.hand) { grid-area: 3 / 1; }
    .screen > :global(footer) { grid-area: 2 / 2 / 4 / 3; }
    .line { display: none; }
  }
</style>
