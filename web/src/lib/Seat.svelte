<script lang="ts">
  import type { SeatView } from './types';
  import Tricks from './Tricks.svelte';

  // One of the other three: who it is, how the evening goes for them, what they are in this deal, and the tricks they have. The gold edge is on
  // whoever speaks or plays next.
  let { seat }: { seat: SeatView } = $props();
</script>

<section class="seat" class:next={seat.next} aria-label={seat.name}>
  <strong>{seat.name}</strong>
  <span class="total">{seat.total}</span>
  <span class="tag">{seat.tag}</span>
  <Tricks won={seat.won} />
</section>

<style>
  .seat { display: grid; grid-template-columns: auto auto; align-content: space-evenly; align-items: center; justify-content: space-between; height: var(--seat); padding: 2px var(--inner);
    border: 1px solid var(--edge-quiet); border-radius: 10px; background: var(--felt-deep); font-size: var(--size-seat); line-height: 1.15; white-space: nowrap; transition: border-color .15s, box-shadow .15s; }
  .next { border-color: var(--gold-words); box-shadow: 0 0 0 1.5px var(--gold-words), 0 0 14px #f0c86944; }
  strong { font-weight: 700; }
  .total { justify-self: end; font-size: .9375em; font-variant-numeric: tabular-nums; }
  .tag { min-height: 1.15em; color: var(--gold-words); font-size: var(--size-tag); font-weight: 700; }
</style>
