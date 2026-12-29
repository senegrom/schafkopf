<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Bill, Game, Place } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import { ALL_TRICKS, amount, LOST, NAMES, NEXT_DEAL, names, number, part, POINTS, signed, STANDING, SUM, TRICKS_WORD, WON } from './words.de.js';

  // What the deal has brought: both sides over a bar, yours in gold, with a mark where the game is won; what the price is made of; and what
  // everybody gets, over their new totals. In a Tout tricks are counted and not points. A Sie is not played, so there is nothing to count. At the real table the
  // four have other names, and other buttons lead on from there.
  let { bill, game, totals, four = NAMES, ontricks = () => {}, onnext = () => {}, others }: { bill: Bill; game: Game; totals: number[]; four?: string[]; ontricks?: () => void; onnext?: () => void; others?: Snippet } = $props();

  const PLACES: Place[] = [0, 1, 2, 3];
  let mine = $derived(bill.side.includes(0) ? 0 : 1);
  // Your side is named first, and on it you.
  let sides = $derived([true, false].map(yours => PLACES.filter(place => (bill.side.includes(place) === bill.side.includes(0)) === yours)));
  let counts = $derived(game.tout ? bill.tricks : bill.points);
  let whole = $derived(game.tout ? 8 : 120);
</script>

<Sheet title="{bill.paid[0] > 0 ? WON : LOST} {signed(bill.paid[0])}">
  <h2><span>{bill.paid[0] > 0 ? WON : LOST}</span> <span class:plus={bill.paid[0] > 0}>{signed(bill.paid[0])}</span></h2>
  {#if game.kind !== 'sie'}
    <p class="sides"><span>{names(sides[0], four)} <b>{counts[mine]}</b> {game.tout ? TRICKS_WORD : POINTS}</span> <span><b>{counts[1 - mine]}</b> {names(sides[1], four)}</span></p>
    <div class="scale" class:tout={game.tout} aria-hidden="true"><i style:width="{100 * counts[mine] / whole}%"></i></div>
  {/if}
  <div class="sums">
    <dl>
      {#each bill.parts as entry, index (index)}<div><dt>{part(entry, game)}</dt><dd>{amount(entry)}</dd></div>{/each}
      <div class="sum"><dt>{SUM}</dt><dd>{number(bill.value)}</dd></div>
    </dl>
    <ul>
      <li class="heading" aria-hidden="true"><span>{STANDING}</span></li>
      {#each four as name, place (place)}<li><span>{name}</span> <strong class:plus={bill.paid[place] > 0}>{signed(bill.paid[place])}</strong> <span><span class="visually-hidden">{STANDING}</span> {signed(totals[place] + bill.paid[place])}</span></li>{/each}
    </ul>
  </div>
  {#snippet buttons()}
    {#if others}{@render others()}
    {:else}
      {#if bill.all.length}<Button words={ALL_TRICKS} onpress={ontricks} />{/if}
      <Button words={NEXT_DEAL} main onpress={onnext} />
    {/if}
  {/snippet}
</Sheet>

<style>
  h2 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: 12px; font-size: 1.5em; font-weight: 700; line-height: 1.3; }
  h2 span + span { font-size: 1.17em; }
  .plus { color: var(--gold-words); }
  .sides { display: flex; justify-content: space-between; gap: 8px; margin-top: 2px; font-size: min(1em, 4.3vw); }
  .scale { position: relative; height: 12px; margin: 8px 0 12px; border-radius: 6px; background: #5b7565; }
  .scale i { display: block; height: 100%; border-radius: 6px; background: var(--gold-words); }
  .scale::after { content: ''; position: absolute; top: -4px; left: calc(50% - 1px); width: 2px; height: 20px; border-radius: 1px; background: var(--words); }
  .tout::after { left: auto; right: 0; }
  dl { line-height: 1.5; }
  dl div { display: flex; justify-content: space-between; gap: 12px; }
  dd { font-variant-numeric: tabular-nums; }
  /* Five columns of the longest numbers fill the sheet, however wide it is. */
  .sums { container-type: inline-size; }
  .sum { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--edge); font-weight: 700; }
  ul { display: grid; grid-template-columns: auto repeat(4, 1fr); column-gap: .3em; margin-top: 12px; text-align: center; font-size: min(1em, 4.8cqw); font-variant-numeric: tabular-nums; }
  li { display: grid; line-height: 1.4; }
  .heading { align-content: end; }
  strong { font-size: 1.125em; }
  /* On its side the price and the four who pay it stand beside each other, unless large words leave no room for that. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .sums { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9em), 1fr)); gap: 12px 28px; }
    .scale { margin: 6px 0 8px; }
    dl { line-height: 1.4; }
    ul { grid-template-columns: none; align-content: start; margin-top: 0; font-size: min(1em, 4.6cqw); }
    li { grid-template-columns: 1fr 1.2fr 1.2fr; column-gap: 6px; align-items: baseline; text-align: right; line-height: 1.5; }
    li > span:first-child { text-align: left; }
    .heading > span:first-child { grid-column: 3; text-align: right; }
  }
</style>
