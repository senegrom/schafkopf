<script lang="ts">
  import { Back, Face } from './faces.js';

  // One card as wide as the box around it; without a number, its back. A veil lies over a card that may not be played, and a ring marks the one
  // under the finger or the one that takes the trick.
  let { number = null, trump = false, veiled = false, ring = null }:
    { number?: number | null; trump?: boolean; veiled?: boolean; ring?: 'lifted' | 'takes' | null } = $props();
</script>

<span class="card" class:veiled data-ring={ring}>
  {#if number === null}<Back />{:else}<Face card={number} {trump} />{/if}
</span>

<style>
  .card { --ring: 0 0 #0000; position: relative; display: block; width: 100%; aspect-ratio: 5 / 9; border-radius: 11% / 6.1%; box-shadow: var(--ring), 0 1px 2px #0006, 0 3px 8px #0003; }
  .card[data-ring='lifted'] { --ring: 0 0 0 var(--ring-wide, 3px) var(--blue); }
  .card[data-ring='takes'] { --ring: 0 0 0 var(--ring-wide, 3px) var(--gold-words); }
  .veiled::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: var(--felt-deep); opacity: .62; }
</style>
