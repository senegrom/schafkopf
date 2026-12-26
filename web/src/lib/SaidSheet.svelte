<script lang="ts">
  import type { Said } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { DONE, NAMES, said as words, SAID } from './words.de.js';

  // All that was said in this deal, by whom and in order.
  let { said, onclose }: { said: Said[]; onclose: () => void } = $props();
</script>

<Sheet title={SAID} {onclose}>
  <h2>{SAID}</h2>
  <ol>{#each said as entry, index (index)}<li><span>{NAMES[entry.place]}</span> <strong><Words words={words(entry)} /></strong></li>{/each}</ol>
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  /* Where the longest word does not fit beside the name, the words go under it. */
  li { display: flex; flex-wrap: wrap; align-items: baseline; padding-block: 2px; font-size: 1.0625em; line-height: 1.35; }
  li > span { flex: none; width: 3.8em; }
  strong { flex: 1 1 auto; width: min-content; font-weight: 700; }
</style>
