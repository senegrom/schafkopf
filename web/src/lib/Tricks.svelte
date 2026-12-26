<script lang="ts">
  import { Back } from './faces.js';
  import { TRICKS } from './words.de.js';

  // The tricks somebody has: a card's back and their number, and nothing at all before the first.
  let { won }: { won: number } = $props();
</script>

{#if won}<span class="tricks" role="img" aria-label={TRICKS(won)}><i><Back /></i>{won}</span>{/if}

<style>
  .tricks { display: inline-flex; align-items: center; gap: .3em; justify-self: end; font-size: var(--size-tag); font-weight: 700; font-variant-numeric: tabular-nums; }
  i { width: .82em; height: 1.2em; }
</style>
