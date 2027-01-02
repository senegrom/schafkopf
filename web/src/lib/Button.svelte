<script lang="ts">
  import type { Flag as Mark } from './types';
  import Flag from './Flag.svelte';
  import Words from './Words.svelte';
  import { onePress } from './press.js';

  // Every button with words. The light one (`main`) is the way on, and the red one (`costs`) binds you to something or takes it from you. A faint one
  // cannot do its work now but may say why, so it keeps its focus and its press. `pressed` makes it one of several to choose from, `opens` says that a sheet
  // comes, for which `arrow` draws a sign, and `flag` is what the KI thinks of it. A `sign` stands in place of its words, which are only heard. So does an arrow on one
  // that leads a step `back` or `on`, and that takes every press, for nobody goes through many steps with a pause after each.
  // `room` is the most that it may say by turns: it is always as high as that needs.
  let { words, sign = '', small = '', main = false, costs = false, faint = false, pressed = undefined, opens = false, arrow = false, way = null, flag = null, room = null, onpress }:
    { words: string; sign?: string; small?: string; main?: boolean; costs?: boolean; faint?: boolean; pressed?: boolean; opens?: boolean; arrow?: boolean; way?: 'back' | 'on' | null; flag?: Mark | null; room?: { words: string; small: string } | null; onpress: (event: MouseEvent) => void } = $props();
</script>

<button class="button" class:main class:costs class:faint aria-disabled={faint || undefined} aria-pressed={pressed} aria-haspopup={opens ? 'dialog' : undefined} data-room={room?.words} data-room-small={room?.small || undefined} onclick={way ? onpress : onePress(onpress)}>
  <span class:visually-hidden={way || sign}><Words {words} /></span>
  {#if sign}<span aria-hidden="true">{sign}</span>
  {:else if way}<svg class="way" viewBox="0 0 12 12" aria-hidden="true"><path d={way === 'back' ? 'M8 1.5L3.5 6L8 10.5' : 'M4 1.5L8.5 6L4 10.5'} /></svg>
  {:else if small}<small><Words words={small} /></small>{/if}
  {#if arrow}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 1.5L8.5 6L4 10.5" /></svg>{/if}
  {#if flag}<Flag {flag} place="button" />{/if}
</button>

<style>
  .button { position: relative; display: grid; place-content: center; justify-items: center; width: 100%; min-height: var(--button-high); padding: max(4px, var(--under-flag, 0px)) var(--button-inner, 6px) 4px; border: 1px solid var(--edge); border-radius: 11px;
    background: var(--button); font-size: var(--size-button); font-weight: 700; line-height: 1.15; text-align: center; box-shadow: 0 1px 2px #0003; }
  small { margin-top: 1px; font-size: .8125em; font-weight: 400; }
  /* Unseen, in the same two rows; where there is nothing small the words stand in the middle of both. */
  .button[data-room]::before { grid-area: 1 / 1; content: attr(data-room); visibility: hidden; }
  .button[data-room-small]::after { grid-area: 2 / 1; margin-top: 1px; content: attr(data-room-small); visibility: hidden; font-size: .8125em; font-weight: 400; }
  .button[data-room] > :global(span) { grid-area: 1 / 1; align-self: center; }
  .button[data-room] > :global(span:last-child) { grid-row: 1 / 3; }
  .button[data-room] > small { grid-area: 2 / 1; }
  .main { border-color: transparent; background: var(--words); color: var(--ink); }
  .costs { border-color: transparent; background: var(--red); }
  .button[aria-pressed='true'] { border: 2px solid var(--gold-words); background: var(--words); color: var(--ink); }
  .faint { border-color: var(--edge-quiet); background: var(--button); color: var(--faint); box-shadow: none; cursor: default; }
  svg { position: absolute; top: calc(50% - 6px); right: 14px; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .way { position: static; width: 20px; height: 20px; }
  .button:active:not(.faint) { filter: brightness(.88); }
  @media (hover: hover) {
    .button:hover:not(.faint) { filter: brightness(1.12); }
  }
</style>
