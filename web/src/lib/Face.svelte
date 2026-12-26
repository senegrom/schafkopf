<script lang="ts">
  import type { CardSet } from './types';
  import Drawn from './Drawn.svelte';
  import Printed from './Printed.svelte';
  import { ready, shownSet } from './card-pictures.js';

  // The face of a card, from the set on the screen or from one that is named. The drawn one stands in as long as the pictures are not there.
  let { card, trump = false, set = null }: { card: number; trump?: boolean; set?: CardSet | null } = $props();
  const shown = shownSet();
  let from = $derived(set ?? shown());
</script>

{#if from.pictures && $ready.includes(from.pictures)}<Printed {card} {trump} pictures={from.pictures} />{:else}<Drawn {card} {trump} />{/if}
