<script lang="ts">
  import type { CardSet } from './types';
  import { Back, Face } from './faces.js';

  // One card as wide as the box around it; without a number, its back. A veil lies over a card that may not be played, and a ring marks the one
  // under the finger, in blue, or the one that takes the trick, in white: gold is the border of the trumps. It is from the set on the screen, unless
  // `set` names another.
  let { number = null, trump = false, veiled = false, ring = null, set = null }:
    { number?: number | null; trump?: boolean; veiled?: boolean; ring?: 'lifted' | 'takes' | null; set?: CardSet | null } = $props();
</script>

<span class="card" class:face={number !== null} class:trump class:veiled data-ring={ring}>
  {#if number === null}<Back />{:else}<Face card={number} {trump} {set} />{/if}
</span>

<style>
  .card { --ring: 0 0 #0000; container-type: inline-size; position: relative; display: block; width: 100%; aspect-ratio: 5 / 9; border-radius: 11% / 6.1%; box-shadow: var(--ring), 0 1px 2px #0006, 0 3px 8px #0003; }
  .card[data-ring='lifted'] { --ring: 0 0 0 var(--ring-wide, 3px) var(--blue); }
  .card[data-ring='takes'] { --ring: 0 0 0 var(--ring-wide, 3px) var(--words); }
  /* A browser may round the box to other points than the face in it: what shows between that and the ring is dark like the edge, or gold like the border. */
  .face { background: var(--ink); }
  .face.trump { background: var(--gold); }
  .veiled::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: var(--felt-deep); opacity: .62; }
</style>
