<script lang="ts">
  import type { NetworkStatus, Settings } from './types';
  import Button from './Button.svelte';
  import Check from './Check.svelte';
  import Sheet from './Sheet.svelte';
  import Tips from './Tips.svelte';
  import { DONE, EARLIER, GUIDE, HELP, LOADS_ONCE, PRICE, REAL_TABLE, SHARES, TALLY, TALLY_OF, TIPS_WHEN, TWICE, TWICE_TO_WARN, WATCH, WHOLE } from './words.de.js';

  // What helps you to play: that the page keeps count of the cards for you, when the KI gives a tip or only warns you of a card, whether it says how sure it is, and how a card is played: always with two
  // taps where you are to be warned between them. All of it holds at once, also in the middle of a trick. What tips cost is said as long as neither the strong opponents need the same nor it is on the device (`costs`). And here is the way to the real table, to a
  // whole game with real cards and to the bill alone. For the tips there the large network is loaded too, and whoever goes there for the first time is told so on the button.
  // So is whoever watches the KI, for as long as it would have to be loaded for that. Beside that is the way to the deals that are over.
  let { settings, ki = { state: 'off', part: 0 }, costs = 0, ontally, ontips, onshares, ontwice, onwatch = () => {}, onearlier = () => {}, onreal, onprice, onguide, onclose }:
    { settings: Omit<Settings, 'rules'>; ki?: NetworkStatus; costs?: number; ontally: (on: boolean) => void; ontips: (when: Settings['tips']) => void; onshares: (on: boolean) => void; ontwice: (on: boolean) => void; onwatch?: () => void; onearlier?: () => void; onreal: () => void; onprice: () => void; onguide: () => void; onclose: () => void } = $props();

  let isOn = $derived(settings.tips !== 'aus'), warns = $derived(settings.tips === 'warnen'), isPaid = $derived(settings.opponent === 'gross' || !costs), isNew = $derived(!isOn && !isPaid && settings.realTips === null);
</script>

<Sheet title={HELP} {onclose}>
  <h2>{HELP}</h2>
  <Check words={TALLY} small={TALLY_OF} checked={settings.tally} onchange={ontally} />
  <Tips choices={TIPS_WHEN} chosen={settings.tips} {isOn} {isPaid} {ki} onchoose={ontips} />
  <Check words={SHARES} checked={settings.shares} disabled={!isOn} onchange={onshares} />
  <Check words={TWICE} small={warns ? TWICE_TO_WARN : ''} checked={settings.twice || warns} disabled={warns} onchange={ontwice} />
  <div class="pair"><Button words={WATCH} small={isOn || isPaid ? '' : LOADS_ONCE(costs)} onpress={onwatch} /><Button words={EARLIER} opens onpress={onearlier} /></div>
  <div class="real" role="group" aria-labelledby="real">
    <p id="real">{REAL_TABLE}</p>
    <div class="pair"><Button words={WHOLE} small={isNew ? LOADS_ONCE(costs) : ''} onpress={onreal} /><Button words={PRICE} opens onpress={onprice} /></div>
  </div>
  {#snippet buttons()}
    <Button words={GUIDE} opens onpress={onguide} />
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  .real { margin-block: 6px 4px; }
  .real p { margin-bottom: 6px; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  /* On a small phone on its side every line counts. A screen reader has the name of the sheet all the same. */
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
