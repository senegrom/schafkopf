<script lang="ts">
  import { onMount } from 'svelte';
  import Button from './Button.svelte';

  // A sentence over everything where the game cannot go on by itself, and the one thing to do about it. Nothing under it can be pressed.
  let { words, button, onpress }: { words: string; button: string; onpress: () => void } = $props();

  let notice: HTMLDialogElement;
  const show = () => {
    if (!notice?.isConnected || notice.open) return;
    notice.showModal();
    notice.focus();
  };
  onMount(show);
</script>

<dialog class="notice" tabindex="-1" aria-labelledby="notice" bind:this={notice} oncancel={event => event.preventDefault()} onclose={show}>
  <p id="notice">{words}</p>
  <div><Button words={button} main {onpress} /></div>
</dialog>

<style>
  dialog { width: min(100vw - 32px, 420px); padding: min(24px, 6vh) 20px; border: 1px solid var(--gold); border-radius: 18px; background: var(--sheet); color: inherit; text-align: center; box-shadow: 0 8px 40px #0008; }
  dialog::backdrop { background: #0a1a12b3; }
  p { font-size: min(1.1875rem, 7vw, 9vh); font-weight: 700; text-wrap: balance; }
  div { width: min(100%, 220px); margin: min(20px, 5vh) auto 0; }
</style>
