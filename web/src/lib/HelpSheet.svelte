<script lang="ts">
  import type { NetworkStatus, Settings } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Tips from './Tips.svelte';
  import { DONE, GUIDE, HELP, LOADS_ONCE, PRICE, REAL_TABLE, SHARES, TIPS_WHEN, TWICE, WATCH, WHOLE } from './words.de.js';

  // What helps you to play: when the KI gives a tip, whether it says how sure it is, and how a card is played. All of it holds at once, also in the middle
  // of a trick. What tips cost is said as long as neither the strong opponents need the same nor it is on the device (`costs`). And here is the way to the real table, to a
  // whole game with real cards and to the bill alone. For the tips there the large network is loaded too, and whoever goes there for the first time is told so on the button.
  // So is whoever watches the KI, for as long as it would have to be loaded for that.
  let { settings, ki = { state: 'off', part: 0 }, costs = 0, ontips, onshares, ontwice, onwatch = () => {}, onreal, onprice, onguide, onclose }:
    { settings: Omit<Settings, 'rules'>; ki?: NetworkStatus; costs?: number; ontips: (when: Settings['tips']) => void; onshares: (on: boolean) => void; ontwice: (on: boolean) => void; onwatch?: () => void; onreal: () => void; onprice: () => void; onguide: () => void; onclose: () => void } = $props();

  let isOn = $derived(settings.tips !== 'aus'), isPaid = $derived(settings.opponent === 'gross' || !costs), isNew = $derived(!isOn && !isPaid && settings.realTips === null);
</script>

{#snippet choice(words: string, checked: boolean, onchange: (on: boolean) => void, disabled = false)}
  <label class:faint={disabled}><input type="checkbox" {checked} {disabled} onchange={event => onchange(event.currentTarget.checked)} /><span>{words}</span></label>
{/snippet}

<Sheet title={HELP} {onclose}>
  <h2>{HELP}</h2>
  <Tips choices={TIPS_WHEN} chosen={settings.tips} {isOn} {isPaid} {ki} onchoose={ontips} />
  {@render choice(SHARES, settings.shares, onshares, !isOn)}
  {@render choice(TWICE, settings.twice, ontwice)}
  <Button words={WATCH} small={isOn || isPaid ? '' : LOADS_ONCE(costs)} arrow onpress={onwatch} />
  <div class="real" role="group" aria-labelledby="real">
    <p id="real">{REAL_TABLE}</p>
    <div><Button words={WHOLE} small={isNew ? LOADS_ONCE(costs) : ''} onpress={onreal} /><Button words={PRICE} opens onpress={onprice} /></div>
  </div>
  {#snippet buttons()}
    <Button words={GUIDE} opens onpress={onguide} />
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  label { --tick: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%231d1a16' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5 8 15 16.5 5'/%3E%3C/svg%3E");
    display: flex; align-items: center; gap: 12px; min-height: 48px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  input { flex: none; appearance: none; width: 28px; height: 28px; margin: 0; border: 2px solid var(--words); border-radius: 7px; background: none center / 20px no-repeat; cursor: inherit; }
  input:checked { border-color: var(--gold-words); background-color: var(--gold-words); background-image: var(--tick); }
  .faint { color: var(--faint); cursor: default; }
  .faint input { border-color: var(--edge); }
  .faint input:checked { background-color: var(--edge); }
  .real { margin-block: 6px 4px; }
  .real p { margin-bottom: 6px; }
  .real div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  /* On a small phone on its side every line counts. A screen reader has the name of the sheet all the same. */
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
