<script lang="ts">
  import Button from './Button.svelte';

  // A sentence over the table where the game cannot go on by itself, and the one thing to do about it.
  let { words, button = '', onpress = () => {} }: { words: string; button?: string; onpress?: () => void } = $props();
</script>

<div class="notice" role="alert">
  <p>{words}</p>
  {#if button}<Button words={button} main {onpress} />{/if}
</div>

<style>
  .notice { position: fixed; z-index: 3; inset: 0; display: grid; align-content: center; justify-items: center; gap: 20px; padding: 24px; background: #0a1a12cc; text-align: center; font-size: 1.25rem; font-weight: 700; }
  p { max-width: 20em; }
  .notice :global(.button) { width: auto; min-width: 180px; padding-inline: 20px; }
</style>
