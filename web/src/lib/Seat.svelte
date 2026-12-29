<script lang="ts">
  import type { SeatView } from './types';
  import Free from './Free.svelte';
  import Tricks from './Tricks.svelte';

  // One of the four: who it is, how the evening goes for them, what they are in this deal, and the tricks they have. Once somebody surely has
  // none of a suit, and you keep count of it, that stands in place of the total. The gold edge is on whoever
  // speaks or plays next. On a phone on its side there is no box, and these four stand around the card (Table).
  let { seat }: { seat: SeatView } = $props();
</script>

<section class="seat" class:next={seat.next} aria-label={seat.name}>
  <strong>{seat.name}</strong>
  {#if seat.free}<span class="total"><Free {...seat.free} /></span>{:else}<span class="total">{seat.total}</span>{/if}
  <span class="tag">{seat.tag}</span>
  <Tricks won={seat.won} />
</section>

<style>
  /* Both rows have a word left and a number right, and neither row's words make the other wider. */
  .seat { display: grid; grid-template-columns: minmax(0, 1fr); align-content: space-evenly; align-items: center; min-width: 0; height: var(--seat); padding: 2px var(--inner);
    border: 1px solid var(--edge-quiet); border-radius: 10px; background: var(--felt-deep); font-size: var(--size-seat); line-height: 1.15; white-space: nowrap; transition: border-color .15s, box-shadow .15s; }
  .next { border-color: var(--gold-words); box-shadow: 0 0 0 1.5px var(--gold-words), 0 0 14px #f0c86944; }
  strong { grid-area: 1 / 1; font-weight: 700; }
  .total { grid-area: 1 / 1; justify-self: end; font-size: .87em; font-variant-numeric: tabular-nums; }
  .seat > :global(.tricks) { grid-area: 2 / 1; }
  .tag { grid-area: 2 / 1; min-height: 1.15em; color: var(--gold-words); font-size: var(--size-tag); font-weight: 700; }
  @media (min-width: 360px) { .total { font-size: .9375em; } }
  @media (max-height: 500.98px) and (orientation: landscape) {
    .seat { display: contents; }
    strong, .total { align-self: center; font-size: var(--size-seat); }
    .total { grid-area: 1 / 2; justify-self: start; font-size: var(--size-tag); }
    .tag { grid-area: 2 / 2; min-height: 0; margin-top: 4px; line-height: 1.2; white-space: normal; }
    .seat > :global(.tricks) { grid-area: 3 / 2; justify-self: start; margin-top: 4px; }
  }
</style>
