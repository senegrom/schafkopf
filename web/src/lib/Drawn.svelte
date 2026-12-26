<script lang="ts">
  import { RANKS } from './Signs.svelte';

  // A face that the page draws itself: the rank over the sign of the suit. As on Bavarian cards the sign is above on an Ober and below on an Unter,
  // and here their other half is dark, so that they are seen at once and not mistaken for each other. A trump has gold ground, and a bar along its
  // foot that is seen without colour too; what stands above the bar moves up a little.
  const UNTER = 3, OBER = 4, HERZ = 2;
  let { card, trump = false }: { card: number; trump?: boolean } = $props();
  let suit = $derived(card >> 3), rank = $derived(card & 7);
  let foot = $derived(trump ? 163 : 177), up = $derived(trump ? 7 : 0);
  let letter = $derived(rank === OBER ? (88 + foot) / 2 - 33 : rank === UNTER ? 11.5 : 14);
  let sign = $derived(rank === OBER ? 11 : rank === UNTER ? 99 - up : 95 - up);
</script>

<svg viewBox="0 0 100 180" class:trump class:herz={suit === HERZ} aria-hidden="true">
  <rect class="ground" x="1.5" y="1.5" width="97" height="177" rx="9.5" />
  {#if rank === OBER}<rect class="dark" x="3" y="88" width="94" height={foot - 88} rx="8" />{/if}
  {#if rank === UNTER}<rect class="dark" x="3" y="3" width="94" height="83" rx="8" />{/if}
  <use href="#rank-{rank}" class:light={rank === OBER || rank === UNTER} x={50 - RANKS[rank].wide / 2} y={letter} width={RANKS[rank].wide} height="66" />
  <use href="#sign-{suit}" x="16" y={sign} width="68" height="68" />
  {#if trump}
    <rect class="bar" x="3" y="163" width="94" height="14" rx="6" />
    <rect class="line" x="3" y="161" width="94" height="4" />
  {/if}
</svg>

<style>
  svg { display: block; width: 100%; height: 100%; color: #1d1a16; }
  .herz { color: #c8201c; }
  .light { color: #fbf6e8; }
  .ground { fill: #fbf6e8; stroke: #1d1a16; stroke-width: 3; }
  .trump .ground { fill: #f3d58a; }
  .dark { fill: #23303f; }
  .bar { fill: #e0a526; }
  .line { fill: #1d1a16; }
</style>
