<script lang="ts">
  import type { Guess, NetworkStatus, Settings, SideState, SideTable } from './types';
  import BillSheet from './BillSheet.svelte';
  import Button from './Button.svelte';
  import Screen from './Screen.svelte';
  import TricksSheet from './TricksSheet.svelte';
  import Watch from './Watch.svelte';
  import { controlsOf, pictureOf, settingsOf } from './side-screen.js';
  import { ALL_TRICKS, backThen, DONE, END, EXERCISE, NEXT_DEAL, ONCE_MORE, WATCH } from './words.de.js';

  // The side table looks like any other. A cross in place of the menu ends it, and its bills lead on in their own way: from a deal once more to the same decision again or back, and from one in which
  // the KI has played for you to the next. `on` is the table itself (aside.js), and `ondone` whatever ends it. Who the KI thinks has which card is asked and told as at one's own table (`guess`).
  let { side, settings, network, ki, guess = null, canGuess = false, part = 0, on, onguess = () => {}, ondone }:
    { side: SideState; settings: Omit<Settings, 'rules'>; network?: NetworkStatus; ki?: NetworkStatus; guess?: Guess | null; canGuess?: boolean; part?: number; onguess?: (on: boolean) => void; ondone: () => void;
      on: Pick<SideTable, 'press' | 'sheet' | 'lift' | 'play' | 'closed' | 'pick' | 'tout' | 'part' | 'hurry' | 'nextDeal' | 'nextMove' | 'auto' | 'retry'> } = $props();

  const nothing = () => {};
  /** What any table can be asked for, and nothing of what is set. */
  const table = {
    press: (id: string) => on.press(id), sheet: (open: SideState['held']['sheet']) => on.sheet(open), lift: (card: number | null) => on.lift(card), play: (card: number) => on.play(card), closed: (move: number | null) => on.closed(move),
    pick: (game: number) => on.pick(game), tout: (isTout: boolean) => on.tout(isTout), part: (line: number | null) => on.part(line), hurry: () => on.hurry(), next: () => on.nextDeal(),
    pace: nothing, twice: nothing, cards: nothing, opponent: nothing, tips: nothing, shares: nothing, tally: nothing, guess: (isOn: boolean) => onguess(isOn), there: nothing, restart: nothing, update: nothing, look: nothing, go: nothing, ask: nothing, bring: nothing, leave: nothing, explain: nothing, real: null,
  };

  let { now, held, then } = $derived(side), picture = $derived(pictureOf(side, settings)), controls = $derived(controlsOf(side));
  let name = $derived(then ? { name: EXERCISE, end: END.exercise, word: EXERCISE, onend: ondone } : { name: WATCH, end: END.watch, word: '', onend: ondone });
</script>

{#snippet bills()}
  {#if held.sheet === 'bill' && now.bill && now.view.game}
    <BillSheet bill={now.bill} game={now.view.game} trumps={now.view.trumps} totals={now.totals} open={held.part} before={then ? backThen(then) : ''} onopen={on.part.bind(on)}>
      {#snippet others()}
        {#if now.bill?.all.length}<Button words={ALL_TRICKS} onpress={() => on.sheet('tricks')} />{/if}
        {#if then}
          <Button words={ONCE_MORE} onpress={() => on.press('again')} />
          <Button words={DONE} main onpress={ondone} />
        {:else}
          <Button words={DONE} onpress={ondone} />
          <Button words={NEXT_DEAL} main onpress={() => on.nextDeal()} />
        {/if}
      {/snippet}
    </BillSheet>
  {/if}
  {#if held.sheet === 'tricks' && now.bill}<TricksSheet tricks={now.bill.all} trumps={now.view.trumps} onback={() => on.sheet('bill')} onnext={then ? undefined : () => on.nextDeal()} />{/if}
{/snippet}
{#snippet watch()}{#if controls}<Watch {controls} shown={`${now.at} ${held.tip?.state}`} onauto={isAuto => on.auto(isAuto)} onmore={() => on.press('more')} onnext={() => on.nextMove()} onretry={() => on.retry()} />{/if}{/snippet}

{#key side.round}<Screen state={now} held={{ ...held, guess }} {picture} hand={side.hand} settings={settingsOf(side, settings)} {network} {ki} {canGuess} {part} side={name} {bills} controls={controls ? watch : undefined} on={table} />{/key}
