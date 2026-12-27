<script lang="ts">
  import Part from './Part.svelte';
  import { fit, type Box } from './cut.js';
  import { ready, shownSet } from './card-pictures.js';

  // The sign of a suit by itself, Eichel, Gras, Herz, Schellen from 0: that of the set on the screen, cut out with a rim of its paper, which keeps
  // clear of the words below it.
  let { suit }: { suit: number } = $props();
  const shown = shownSet(), FIELD: [number, number] = [100, 100];
  let signs = $derived($ready.includes(shown().pictures) ? shown().pictures?.signs : null);
  const withRim = ([x, y, wide, high]: Box, rim: number): Box => [x - rim, y - rim, wide + 2 * rim, high + 2 * rim];
</script>

{#if signs}
  <!-- As the page is looked at again the game may go on at once. The sign over the table then has no suit any more, and is still asked to draw itself. -->
  {@const part = withRim(signs.boxes[suit ?? 0], signs.rim)}
  <span><Part url={signs.url} {part} place={fit([4, 0, 92, 92], part[2], part[3])} field={FIELD} /></span>
{:else}<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#sign-{suit}" /></svg>
{/if}

<style>
  svg, span { position: relative; display: block; width: 100%; height: 100%; }
</style>
