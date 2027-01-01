<script lang="ts">
  import type { NetworkStatus } from './types';
  import Button from './Button.svelte';
  import Check from './Check.svelte';
  import Sheet from './Sheet.svelte';
  import Tips from './Tips.svelte';
  import { DONE, EARLIER, EARLY, GUIDE, LEFT_OUT, LOAD_UPDATE, NEXT_DEAL, NOT_PLAYED_OUT, NONE_OVER, NOT_SAVED, PRICE, REAL_TABLE, REVIEW, TALLY, TALLY_OF, TIPS_THERE } from './words.de.js';

  // What belongs to the real table beside the game itself: whether the page keeps count of the cards, as at the other table; whether there are tips, which holds for here alone; the bill, with what everybody has; the deals that are over, the last one or all of them; what the marks mean; and the way to the next deal for
  // whoever has lost this one. `isKept` says whether the browser keeps what is told, `canLeave` whether there is a deal to be left out, `canEnd` whether it can end before its last card, `canLook`
  // whether there is one to look back at, `waits` whether there is a new version, and `note` why
  // it could not be loaded.
  let { isOn, isPaid, tally, ki, isKept, canLeave, canEnd, canLook = false, waits = false, note = '', ontally, ontips, onprice, onreview, onearlier, onearly, onguide, onnext, onupdate, onclose }:
    { isOn: boolean; isPaid: boolean; tally: boolean; ki: NetworkStatus; isKept: boolean; canLeave: boolean; canEnd: boolean; canLook?: boolean; waits?: boolean; note?: string; ontally: (on: boolean) => void; ontips: (on: boolean) => void; onprice: () => void; onreview: () => void; onearlier: () => void; onearly: () => void; onguide: () => void; onnext: () => void; onupdate: () => void; onclose: () => void } = $props();
</script>

<Sheet title={REAL_TABLE} {onclose}>
  <h2>{REAL_TABLE}</h2>
  <Check words={TALLY} small={TALLY_OF} checked={tally} onchange={ontally} />
  <Tips choices={TIPS_THERE} chosen={isOn ? 'immer' : 'aus'} {isOn} {isPaid} {ki} onchoose={choice => ontips(choice !== 'aus')} />
  <div class="ways">
    <Button words={PRICE} opens arrow onpress={onprice} />
    <div class="pair"><Button words={REVIEW} small={canLook ? '' : NONE_OVER} faint={!canLook} opens onpress={() => { if (canLook) onreview(); }} /><Button words={EARLIER} opens onpress={onearlier} /></div>
    {#if canEnd}<Button words={EARLY} small={NOT_PLAYED_OUT} opens arrow onpress={onearly} />{/if}
    <Button words={NEXT_DEAL} small={LEFT_OUT} faint={!canLeave} onpress={() => { if (canLeave) onnext(); }} />
  </div>
  {#if note}<p class="note" role="alert">{note}</p>{:else if !isKept}<p class="note">{NOT_SAVED}</p>{/if}
  {#snippet buttons()}
    {#if waits}<Button words={LOAD_UPDATE} main onpress={onupdate} />{/if}
    <Button words={GUIDE} opens onpress={onguide} />
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  .ways { display: grid; gap: 8px; margin-block: 8px 6px; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .note { margin-block: 6px; color: var(--gold-words); }
</style>
