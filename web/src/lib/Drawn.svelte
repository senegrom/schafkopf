<script lang="ts">
  import { RANKS } from './ranks.js';

  // A face that the page draws itself: the rank over the sign of the suit. As on Bavarian cards the sign is above on an Ober and below on an Unter,
  // and here their other half is dark, so that they are seen at once and not mistaken for each other. A trump has a gold border, which is told from the
  // dark edge of every other card without colour too.
  const UNTER = 3, OBER = 4, HERZ = 2;
  let { card, trump = false }: { card: number; trump?: boolean } = $props();
  let suit = $derived(card >> 3), rank = $derived(card & 7);
  let letter = $derived(rank === OBER ? 99.5 : rank === UNTER ? 11.5 : 14);
  let sign = $derived(rank === OBER ? 11 : rank === UNTER ? 99 : 95);
</script>

<svg viewBox="0 0 100 180" class:herz={suit === HERZ} aria-hidden="true">
  <rect class="ground" x="1.5" y="1.5" width="97" height="177" rx="9.5" />
  {#if rank === OBER}<rect class="dark" x="3" y="88" width="94" height="89" rx="8" />{/if}
  {#if rank === UNTER}<rect class="dark" x="3" y="3" width="94" height="83" rx="8" />{/if}
  <use href="#rank-{rank}" class:light={rank === OBER || rank === UNTER} x={50 - RANKS[rank].wide / 2} y={letter} width={RANKS[rank].wide} height="66" />
  <use href="#sign-{suit}" x="16" y={sign} width="68" height="68" />
  {#if trump}<rect class="line" width="100" height="180" rx="11" /><rect class="border" width="100" height="180" rx="11" />{/if}
</svg>

<style>
  /* Round like the card (Card.svelte), or the border would fill its corners. */
  svg { display: block; width: 100%; height: 100%; border-radius: 11% / 6.1%; overflow: hidden; color: #1d1a16; }
  .herz { color: #c8201c; }
  .light { color: #fbf6e8; }
  .ground { fill: #fbf6e8; stroke: #1d1a16; stroke-width: 3; }
  .dark { fill: #23303f; }
  /* As wide as on the cards from pictures (print.js): 1.5 points and 2 parts of 100 of the card. Of a line along its outline only the inner half is seen. */
  .line, .border { fill: none; vector-effect: non-scaling-stroke; }
  .line { stroke: #1d1a16; stroke-width: 6.4px; stroke-width: calc(4.8px + 4cqw); }
  .border { stroke: #e0a526; stroke-width: 4.6px; stroke-width: calc(3px + 4cqw); }
</style>
