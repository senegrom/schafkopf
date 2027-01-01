<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Bill, Game, Place } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { Token } from './faces.js';
  import { onePress } from './press.js';
  import { ALL_TRICKS, amount, cardNames, exercised, LOST, NAMES, NEXT_DEAL, names, number, part, partMeans, POINTS, REVIEW, signed, STANDING, SUM, TRICKS_WORD, WON } from './words.de.js';

  // What the deal has brought: both sides over a bar, yours in gold, with a mark where the game is won; what the price is made of; and what
  // everybody gets, over their new totals. In a Tout tricks are counted and not points. A Sie is not played, so there is nothing to count.
  // A line of the price says what it stands for once it is pressed, one at a time (`open`), and the Laufenden show their cards, the first of the `trumps`. Where you had
  // something to decide (`decided`) one can look back at the deal from here. At the real table the four have other names, and other buttons lead on from there.
  // A deal once more at the side table is an exercise, which is in nobody's total: in place of that stands what it was then (`before`).
  let { bill, game, trumps, totals, four = NAMES, open = null, decided = false, before: was = '', onopen, ontricks = () => {}, onreview = () => {}, onnext = () => {}, others }:
    { bill: Bill; game: Game; trumps: number[]; totals: number[]; four?: string[]; open?: number | null; decided?: boolean; before?: string; onopen: (line: number | null) => void; ontricks?: () => void; onreview?: () => void; onnext?: () => void; others?: Snippet } = $props();

  const PLACES: Place[] = [0, 1, 2, 3];
  let ended = $derived(was ? exercised(bill.paid[0] > 0) : bill.paid[0] > 0 ? WON : LOST);
  let mine = $derived(bill.side.includes(0) ? 0 : 1);
  // Your side is named first, and on it you.
  let sides = $derived([true, false].map(yours => PLACES.filter(place => (bill.side.includes(place) === bill.side.includes(0)) === yours)));
  let counts = $derived(game.tout ? bill.tricks : bill.points);
  let whole = $derived(game.tout ? 8 : 120);
  // What a press opens comes into sight with all that it says, where a low window or large words leave no room for everything.
  const lines: HTMLElement[] = $state([]);
  let before = untrack(() => open);
  $effect(() => { if (open !== null && open !== before) lines[open]?.scrollIntoView({ block: 'nearest' }); before = open; });
</script>

<Sheet title="{ended} {signed(bill.paid[0])}">
  <h2><span>{ended}</span> <span class:plus={bill.paid[0] > 0}>{signed(bill.paid[0])}</span></h2>
  {#if was}<p class="was">{was}</p>{/if}
  {#if game.kind !== 'sie'}
    <p class="sides"><span>{names(sides[0], four)} <b>{counts[mine]}</b> {game.tout ? TRICKS_WORD : POINTS}</span> <span><b>{counts[1 - mine]}</b> {names(sides[1], four)}</span></p>
    <div class="scale" class:tout={game.tout} aria-hidden="true"><i style:width="{100 * counts[mine] / whole}%"></i></div>
  {/if}
  <div class="sums">
    <div class="price">
      {#each bill.parts as entry, line (line)}
        {@const isOpen = open === line}
        <div bind:this={lines[line]}>
          <button aria-expanded={isOpen} aria-controls="line-{line}" onclick={onePress(() => onopen(isOpen ? null : line))}>
            <span>{part(entry, game)} <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 4L6 8.5L10.5 4" /></svg></span> <span>{amount(entry)}</span>
          </button>
          <div class="means" id="line-{line}">
            {#if isOpen}
              <p><Words words={partMeans(entry.what, bill)} /></p>
              {#if entry.what === 'laufende'}{@const cards = trumps.slice(0, entry.count)}<p class="cards"><span class="visually-hidden">{cardNames(cards)}</span>{#each cards as card (card)}<Token {card} />{/each}</p>{/if}
            {/if}
          </div>
        </div>
      {/each}
      <p class="sum"><span>{SUM}</span> <span>{number(bill.value)}</span></p>
    </div>
    <ul class:was>
      {#if !was}<li class="heading" aria-hidden="true"><span>{STANDING}</span></li>{/if}
      {#each four as name, place (place)}<li><span>{name}</span> <strong class:plus={bill.paid[place] > 0}>{signed(bill.paid[place])}</strong>{#if !was}{' '}<span><span class="visually-hidden">{STANDING}</span> {signed(totals[place] + bill.paid[place])}</span>{/if}</li>{/each}
    </ul>
  </div>
  {#snippet buttons()}
    {#if others}{@render others()}
    {:else}
      {#if bill.all.length}<Button words={ALL_TRICKS} onpress={ontricks} />{/if}
      {#if decided}<Button words={REVIEW} opens onpress={onreview} />{/if}
      <Button words={NEXT_DEAL} main onpress={onnext} />
    {/if}
  {/snippet}
</Sheet>

<style>
  /* Three buttons side by side need all their room for the words. */
  :global(dialog):has(.price) { --button-inner: 2px; }
  h2 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: 12px; font-size: 1.5em; font-weight: 700; line-height: 1.3; }
  h2 span + span { font-size: 1.17em; }
  .plus { color: var(--gold-words); }
  p.was { font-size: 1.0625em; font-weight: 700; }
  .sides { display: flex; justify-content: space-between; gap: 8px; margin-top: 2px; font-size: min(1em, 4.3vw); }
  .scale { position: relative; height: 12px; margin: 8px 0 12px; border-radius: 6px; background: #5b7565; }
  .scale i { display: block; height: 100%; border-radius: 6px; background: var(--gold-words); }
  .scale::after { content: ''; position: absolute; top: -4px; left: calc(50% - 1px); width: 2px; height: 20px; border-radius: 1px; background: var(--words); }
  .tout::after { left: auto; right: 0; }
  .price { line-height: 1.5; font-variant-numeric: tabular-nums; }
  button, .sum { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; text-align: left; }
  /* Each line is high enough for a finger, and only its sign says that there is more behind it. */
  button { min-height: 44px; }
  svg { width: 10px; height: 10px; margin-left: .15em; fill: none; stroke: var(--edge); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: transform .15s; }
  [aria-expanded='true'] svg { transform: scaleY(-1); }
  .means p { padding-bottom: 6px; font-size: .875em; line-height: 1.3; }
  .means .cards { display: flex; flex-wrap: wrap; gap: 3px 8px; font-size: .8125em; }
  /* Five columns of the longest numbers fill the sheet, however wide it is. */
  .sums { container-type: inline-size; }
  .sum { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--edge); font-weight: 700; }
  ul { display: grid; grid-template-columns: auto repeat(4, 1fr); column-gap: .3em; margin-top: 12px; text-align: center; font-size: min(1em, 4.8cqw); font-variant-numeric: tabular-nums; }
  ul.was { grid-template-columns: repeat(4, 1fr); }
  li { display: grid; line-height: 1.4; }
  .heading { align-content: end; }
  strong { font-size: 1.125em; }
  /* In a low window four lines, one of them open, have room only so close together. */
  @media (max-height: 600px) and (orientation: portrait) {
    .scale { margin-block: 6px 8px; }
    .means p { padding-bottom: 4px; }
    .sum { margin-top: 2px; padding-top: 4px; }
    ul { margin-top: 8px; }
  }
  /* On its side the price and the four who pay it stand beside each other, unless large words leave no room for that. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .sums { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9em), 1fr)); gap: 12px 28px; }
    .scale { margin: 6px 0 8px; }
    .price { line-height: 1.4; }
    ul, ul.was { grid-template-columns: none; align-content: start; margin-top: 0; font-size: min(1em, 4.6cqw); }
    li { grid-template-columns: 1fr 1.2fr 1.2fr; column-gap: 6px; align-items: baseline; text-align: right; line-height: 1.5; }
    li > span:first-child { text-align: left; }
    .heading > span:first-child { grid-column: 3; text-align: right; }
  }
</style>
