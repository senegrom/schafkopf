<script lang="ts">
  import { untrack } from 'svelte';
  import type { NetworkStatus, Settings } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import { DONE, GUIDE, HELP, KI, PRICE, REAL_TABLE, SHARES, TIPS, TIPS_WHEN, TWICE } from './words.de.js';

  // What helps you to play: when the KI gives a tip, whether it says how sure it is, and how a card is played. All of it holds at once, also in the middle
  // of a trick. Below the tips stands how it is with the KI until that is there; the line keeps its place while it is empty. And here is the way to the bill for a
  // game with real cards.
  let { settings, network = { state: 'off', part: 0 }, ontips, onshares, ontwice, onprice, onguide, onclose }:
    { settings: Omit<Settings, 'rules'>; network?: NetworkStatus; ontips: (when: Settings['tips']) => void; onshares: (on: boolean) => void; ontwice: (on: boolean) => void; onprice: () => void; onguide: () => void; onclose: () => void } = $props();

  let isOn = $derived(settings.tips !== 'aus');
  let isLoading = $derived(isOn && network.state === 'loading');
  // Whoever has just asked for a download is told first how large it is, for long enough to read it.
  const FIRST = 4000;
  let isFirst = $state(false), wasLoading = untrack(() => isLoading);
  $effect.pre(() => {
    const begins = isLoading && !wasLoading;
    wasLoading = isLoading;
    if (!begins) return;
    isFirst = true;
    const read = setTimeout(() => { isFirst = false; }, FIRST);
    return () => { clearTimeout(read); isFirst = false; };
  });
  const failed = ({ isGivenUp }: NetworkStatus) => (isGivenUp ? KI.givenUp() : KI.failed());
  let stands = $derived(isLoading ? (network.size && (isFirst || network.part < .01) ? KI.first(Math.ceil(network.size)) : KI.loading(network.part)) : isOn && network.state === 'failed' ? failed(network) : '');

  // Only what comes of it is heard, and not every percent on the way.
  let told = $state(''), before = untrack(() => network.state);
  $effect.pre(() => {
    const { state } = network;
    if (state !== before) told = !isOn ? '' : state === 'ready' ? KI.ready() : state === 'failed' ? failed(network) : '';
    before = state;
  });
</script>

{#snippet choice(words: string, checked: boolean, onchange: (on: boolean) => void, disabled = false)}
  <label class:faint={disabled}><input type="checkbox" {checked} {disabled} onchange={event => onchange(event.currentTarget.checked)} /><span>{words}</span></label>
{/snippet}

<Sheet title={HELP} {onclose}>
  <h2>{HELP}</h2>
  <div role="group" aria-labelledby="tips">
    <p id="tips">{TIPS}</p>
    <div class="when">
      {#each Object.keys(TIPS_WHEN) as Settings['tips'][] as when (when)}<Button words={TIPS_WHEN[when]} pressed={settings.tips === when} onpress={() => ontips(when)} />{/each}
    </div>
    <p class="stands">{stands}</p>
  </div>
  {@render choice(SHARES, settings.shares, onshares, !isOn)}
  {@render choice(TWICE, settings.twice, ontwice)}
  <div class="real"><Button words={PRICE} small={REAL_TABLE} opens arrow onpress={onprice} /></div>
  <p class="visually-hidden" role="status">{told}</p>
  {#snippet buttons()}
    <Button words={GUIDE} opens onpress={onguide} />
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 6px; }
  .when { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; margin-bottom: 4px; }
  .stands { min-height: 1.35em; margin: 0; font-size: .9375em; line-height: 1.35; }
  label { --tick: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%231d1a16' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5 8 15 16.5 5'/%3E%3C/svg%3E");
    display: flex; align-items: center; gap: 12px; min-height: 48px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  input { flex: none; appearance: none; width: 28px; height: 28px; margin: 0; border: 2px solid var(--words); border-radius: 7px; background: none center / 20px no-repeat; cursor: inherit; }
  input:checked { border-color: var(--gold-words); background-color: var(--gold-words); background-image: var(--tick); }
  .faint { color: var(--faint); cursor: default; }
  .faint input { border-color: var(--edge); }
  .faint input:checked { background-color: var(--edge); }
  .real { margin-block: 6px 4px; }
  /* On a small phone on its side every line counts. A screen reader has the name of the sheet all the same. */
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
