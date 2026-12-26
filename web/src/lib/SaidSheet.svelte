<script lang="ts">
  import type { Said } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import { DONE, NAMES, said as words, SAID } from './words.de.js';

  // All that was said in this deal, by whom and in order.
  let { said, onclose }: { said: Said[]; onclose: () => void } = $props();
</script>

<Sheet title={SAID} {onclose}>
  <h2>{SAID}</h2>
  <ol>{#each said as entry, index (index)}<li><span>{NAMES[entry.place]}</span> <strong>{words(entry)}</strong></li>{/each}</ol>
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25rem; font-weight: 700; }
  li { display: grid; grid-template-columns: 4.2em 1fr; align-items: baseline; padding-block: 2px; font-size: 1.0625rem; line-height: 1.35; }
  strong { font-weight: 700; }
</style>
