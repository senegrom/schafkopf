<script lang="ts">
  import type { Bill } from './types';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import Sheet from './Sheet.svelte';
  import { ALL_TRICKS, BACK, cardName, NAMES, NEXT_DEAL, POINTS } from './words.de.js';

  // The eight tricks of the deal, a column for each player; a white ring is on the card that took the trick, and the one that led has the mark it had on
  // the table. On a phone on its side they stand four beside four, and the names over both. Where no deal comes after this one there is no `onnext`.
  let { tricks, trumps, onback, onnext }: { tricks: Bill['all']; trumps: number[]; onback: () => void; onnext?: () => void } = $props();
</script>

{#snippet names()}<td></td>{#each NAMES as name (name)}<th scope="col">{name}</th>{/each}<th class="points" scope="col">{POINTS}</th>{/snippet}

<Sheet title={ALL_TRICKS} tall onclose={onback}>
  <table>
    <thead><tr>{@render names()}</tr><tr aria-hidden="true">{@render names()}</tr></thead>
    <tbody>
      {#each tricks as trick, index (index)}
        <tr>
          <th scope="row">{index + 1}</th>
          {#each trick.cards as card, place (place)}
            <td>{#if card !== null}<div role="img" aria-label={cardName(card, trumps.includes(card))}><Card number={card} trump={trumps.includes(card)} ring={trick.best === place ? 'takes' : null} />{#if trick.led === place}<b>1.</b>{/if}</div>{/if}</td>
          {/each}
          <td class="points">{trick.points}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#snippet buttons()}
    <Button words={BACK} onpress={onback} />
    {#if onnext}<Button words={NEXT_DEAL} main onpress={onnext} />{/if}
  {/snippet}
</Sheet>

<style>
  /* Laid out as a grid, so that the rows share the height there is and the cards take their size from it. */
  table { display: grid; grid-template-rows: auto minmax(0, 1fr); height: 100%; font-size: var(--size-tricks, min(1rem, 4.6vw)); }
  tr { display: grid; grid-template-columns: 1.4em repeat(4, 1fr) 3.2em; align-items: center; }
  tr + tr[aria-hidden] { display: none; }
  thead th { font-size: .9em; font-weight: 400; line-height: 1.7; text-align: center; }
  tbody { container-type: size; display: grid; grid-auto-rows: 1fr; }
  th, td { padding: 0; }
  tbody :is(th, .points) { font-weight: 700; font-variant-numeric: tabular-nums; text-align: left; }
  tr .points { text-align: right; }
  div { --ring-wide: 2px; position: relative; width: min(48px, (100cqh / 8 - 6px) / 1.8); margin: auto; }
  b { position: absolute; top: -4px; right: calc(100% - 1px); padding: 1px .3em; border: 1px solid var(--gold-words); border-radius: 5px; background: var(--felt-deep); font-size: .8em; line-height: 1.2; }
  @media (max-height: 500.98px) and (orientation: landscape) {
    table { --size-tricks: min(1rem, max(13px, 2.3vw)); }
    thead { display: grid; grid-template-columns: 1fr 1fr; column-gap: 22px; }
    thead .points { visibility: hidden; overflow: hidden; }
    tr + tr[aria-hidden] { display: grid; }
    tr { grid-template-columns: 1.2em repeat(4, 1fr) 1.6em; }
    tbody { grid-auto-flow: column; grid-template-rows: repeat(4, 1fr); grid-auto-columns: 1fr; column-gap: 22px; }
    div { width: min(48px, (100cqh / 4 - 8px) / 1.8); }
    /* Here the cards stand too close for it to lie beside them. */
    b { top: auto; bottom: -4px; right: calc(100% - 8px); }
  }
</style>
