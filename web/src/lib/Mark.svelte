<script lang="ts">
  import type { Column } from './types';

  // What the KI would have done beside what you did: the same, another thing, or quite another; and three dots until it has answered. Drawn, since not every
  // phone has a letter for each of them. Where there is nothing to be said it is an empty place.
  let { mark }: { mark: Column['mark'] } = $props();
</script>

<svg viewBox="0 0 16 16" aria-hidden="true">
  {#if mark === 'same'}<path d="M3 8.5L6.5 12L13 4" />
  {:else if mark === 'other'}<circle cx="8" cy="8" r="2.4" />
  {:else if mark === 'far'}<path d="M2.5 5.6H13.5M2.5 10.4H13.5M11 2L5 14" />
  {:else if mark === 'asked'}<circle cx="3" cy="10" r="1.3" /><circle cx="8" cy="10" r="1.3" /><circle cx="13" cy="10" r="1.3" />{/if}
</svg>

<style>
  svg { display: block; width: 1em; height: 1em; }
  path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  circle { fill: currentColor; }
</style>
