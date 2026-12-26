<script lang="ts">
  import type { Settings } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import { CANCEL, DONE, LICENCE, LOAD_UPDATE, NOT_SAVED, PACE, PACES, RESTART, RESTART_QUESTION, SETTINGS, TWICE } from './words.de.js';

  // How fast the three play and how a card is played, and what else belongs to the page. Starting anew asks first, in the same place.
  // `saved` says whether the browser keeps the game, `waits` whether there is a new version, and `note` why it could not be loaded.
  let { settings, saved = true, waits = false, note = '', onpace, ontwice, onrestart, onupdate, onclose }:
    { settings: Pick<Settings, 'pace' | 'twice'>; saved?: boolean; waits?: boolean; note?: string; onpace: (pace: Settings['pace']) => void; ontwice: (on: boolean) => void;
      onrestart: () => void; onupdate: () => void; onclose: () => void } = $props();
  let asking = $state(false);
</script>

<Sheet title={SETTINGS} {onclose}>
  <h2>{SETTINGS}</h2>
  <p id="pace">{PACE}</p>
  <div class="paces" role="group" aria-labelledby="pace">
    {#each Object.keys(PACES) as Settings['pace'][] as pace (pace)}<Button words={PACES[pace]} pressed={settings.pace === pace} onpress={() => onpace(pace)} />{/each}
  </div>
  <label><input type="checkbox" checked={settings.twice} onchange={event => ontwice(event.currentTarget.checked)} /><span>{TWICE}</span></label>
  {#if asking}<p class="question" role="alert">{RESTART_QUESTION}</p>{:else if note}<p class="note" role="alert">{note}</p>{:else if !saved}<p class="note">{NOT_SAVED}</p>{/if}
  <div class="pair">
    {#if asking}
      <Button words={CANCEL} onpress={() => asking = false} />
      <Button words={RESTART} main onpress={onrestart} />
    {:else}
      <Button words={RESTART} onpress={() => asking = true} />
      <a href="LICENSE.txt" target="_blank" rel="noopener">{LICENCE}</a>
    {/if}
  </div>
  {#snippet buttons()}
    {#if waits}<Button words={LOAD_UPDATE} main onpress={onupdate} />{/if}
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 6px; }
  .paces { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  label { display: flex; align-items: center; gap: 12px; min-height: 48px; margin-block: 8px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  input { flex: none; appearance: none; width: 28px; height: 28px; margin: 0; border: 2px solid var(--words); border-radius: 7px; background: none center / 20px no-repeat; cursor: pointer; }
  input:checked { border-color: var(--gold-words); background-color: var(--gold-words);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%231d1a16' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5 8 15 16.5 5'/%3E%3C/svg%3E"); }
  .question { font-weight: 700; }
  .note { color: var(--gold-words); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-height: 500.98px) and (orientation: landscape) {
    h2 { margin-bottom: 2px; }
    label { margin-block: 4px; }
  }
  a { display: grid; place-items: center; min-height: var(--button-high); border: 1px solid var(--edge); border-radius: 11px; background: var(--button); color: inherit; font-size: var(--size-button); font-weight: 700; text-decoration: none; }
</style>
