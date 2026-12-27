<script lang="ts">
  import type { Flag as Mark } from './types';
  import Flag from './Flag.svelte';
  import Words from './Words.svelte';
  import { onePress } from './press.js';

  // Every button with words. The light one (`main`) is the way on, and the red one (`costs`) binds you to something or takes it from you. A faint one
  // cannot do its work now but may say why, so it keeps its focus and its press. `pressed` makes it one of several to choose from, `opens` says that a sheet
  // comes, for which `arrow` draws a sign, and `flag` is what the KI thinks of it.
  let { words, small = '', main = false, costs = false, faint = false, pressed = undefined, opens = false, arrow = false, flag = null, onpress }:
    { words: string; small?: string; main?: boolean; costs?: boolean; faint?: boolean; pressed?: boolean; opens?: boolean; arrow?: boolean; flag?: Mark | null; onpress: (event: MouseEvent) => void } = $props();
</script>

<button class="button" class:main class:costs class:faint aria-disabled={faint || undefined} aria-pressed={pressed} aria-haspopup={opens ? 'dialog' : undefined} onclick={onePress(onpress)}>
  <span><Words {words} /></span>
  {#if small}<small><Words words={small} /></small>{/if}
  {#if arrow}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 1.5L8.5 6L4 10.5" /></svg>{/if}
  {#if flag}<Flag {flag} place="button" />{/if}
</button>

<style>
  .button { position: relative; display: grid; place-content: center; justify-items: center; width: 100%; min-height: var(--button-high); padding: max(4px, var(--under-flag, 0px)) var(--button-inner, 6px) 4px; border: 1px solid var(--edge); border-radius: 11px;
    background: var(--button); font-size: var(--size-button); font-weight: 700; line-height: 1.15; text-align: center; box-shadow: 0 1px 2px #0003; }
  small { margin-top: 1px; font-size: .8125em; font-weight: 400; }
  .main { border-color: transparent; background: var(--words); color: var(--ink); }
  .costs { border-color: transparent; background: var(--red); }
  .button[aria-pressed='true'] { border: 2px solid var(--gold-words); background: var(--words); color: var(--ink); }
  .faint { border-color: var(--edge-quiet); background: var(--button); color: var(--faint); box-shadow: none; cursor: default; }
  svg { position: absolute; top: calc(50% - 6px); right: 14px; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .button:active:not(.faint) { filter: brightness(.88); }
  @media (hover: hover) {
    .button:hover:not(.faint) { filter: brightness(1.12); }
  }
</style>
