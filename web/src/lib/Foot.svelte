<script lang="ts">
  import { untrack } from 'svelte';
  import type { Ask, Button as Choice, Fields, Flag, SeatView } from './types';
  import Button from './Button.svelte';
  import Counts from './Counts.svelte';
  import Tricks from './Tricks.svelte';
  import { cameTooSoon } from './press.js';
  import { TIP } from './words.de.js';

  // Under the hand: the buttons when something is to be said, the harmless one left and the costly one right and red, and else you, between
  // the buttons of the play. A gold line over them runs down while a question waits only `window` milliseconds; it stands while the game does.
  // `question` is another one with every question, also where the buttons are the same, and `deal` counts the deals. `ask` is the button for a tip where it
  // stands here, for which the place is kept where it may still come (`hasRoom`), so that nothing moves for it; `fields` are what you can keep count of, for which there is room here alone on a phone on its side, and `flags` are what the KI thinks of the other two. One that is right of you asks nothing, and opens a sheet.
  let { left = null, right = null, ask = null, hasRoom = false, flags = [null, null], wide = false, window: time = null, paused = false, question = '', deal = 0, fields = null, you, onpress, onout }:
    { left?: Choice | null; right?: Choice | null; ask?: Ask | null; hasRoom?: boolean; flags?: [Flag | null, Flag | null]; wide?: boolean; window?: number | null; paused?: boolean; question?: string; deal?: number; fields?: Fields | null; you: SeatView; onpress: (id: string) => void; onout?: (event: MouseEvent) => void } = $props();

  // The second half of a double tap would answer a question nobody has read. A button whose words change with the game you pick is not new.
  let shown = $derived(`${question} ${left?.id} ${right?.id}`);
  let since = 0;
  // Nor may a tap for a tip say Kontra, whose red button comes at any time where "Tipp" was: that one takes none at all at first.
  let stood = false, isWhereTipWas = false;
  $effect.pre(() => { void shown; since = performance.now(); isWhereTipWas = stood; });
  $effect(() => { stood = ask !== null; });
  // "Ich spiele" comes where "Nächstes Spiel" was: whoever taps there once too often would have to play. The deal is derived, for an effect that reads
  // a prop itself runs with every picture.
  const DEALING = 1600;
  let latest = $derived(deal), dealt = 0;
  $effect.pre(() => { void latest; dealt = performance.now(); });
  const chosen = (choice: Choice) => (event: MouseEvent) => {
    if (cameTooSoon(event, since, isWhereTipWas && choice === right) || choice.id === 'yes' && event.timeStamp - dealt < DEALING) return;
    onpress(choice.id);
  };

  // The line begins as long as the time that was left when the question came, and goes on from there after a pause.
  let asked = '', whole = $state(0);
  $effect.pre(() => {
    const before = asked === shown ? untrack(() => whole) : 0;
    asked = shown;
    whole = Math.max(before, time ?? 0);
  });
</script>

{#snippet tip(ask: Ask)}<Button words={ask.words} faint={ask.faint} opens={ask.id !== 'tip'} onpress={chosen(ask)} />{/snippet}

<footer class:wide class:beside={ask?.place === 'left'}>
  {#if time !== null}{#key `${shown}${time}`}<i class="time" class:paused style:--left={`${time}ms`} style:--share={whole ? time / whole : 1}></i>{/key}{/if}
  {#if left}<div class="left"><Button words={left.words} small={left.small} faint={left.faint} flag={flags[0]} onpress={chosen(left)} /></div>{/if}
  {#if ask?.place === 'left'}<div class="left ask">{@render tip(ask)}</div>{/if}
  {#if !wide}
    <section class="you" aria-label={you.name}>
      <p>{you.name} <span>{you.total}</span></p>
      {#if you.tag || you.won}<p class="more">{#if you.tag}<b>{you.tag}</b>{/if}<Tricks won={you.won} /></p>{/if}
    </section>
  {/if}
  {#if right}<div class="right"><Button words={right.words} small={right.small} faint={right.faint} flag={flags[1]} costs={wide} opens={right.id === 'review'} onpress={chosen(right)} /></div>{/if}
  {#if ask?.place === 'right'}<div class="right ask">{@render tip(ask)}</div>{:else if hasRoom && !wide}<div class="right room"><Button words={TIP} onpress={() => {}} /></div>{/if}
  {#if fields && onout}<div class="counts"><Counts {fields} small onopen={onout} /></div>{/if}
</footer>

<style>
  footer { --side-button: 88px; --size-you: min(1rem, 4.8vw); --size-tag: min(.875rem, 4vw); position: relative; display: grid; grid-template-columns: var(--side-button) minmax(0, 1fr) var(--side-button); align-items: center;
    min-height: calc(max(var(--foot-high), var(--size-button) * 3.75) + env(safe-area-inset-bottom, 0px)); padding: 6px max(8px, (100% - 560px) / 2) calc(6px + env(safe-area-inset-bottom, 0px)); background: var(--felt-deep); }
  /* At the side a button's two words stand one over the other. */
  footer:not(.wide) { --size-button: min(.9375rem, 4.6vw); --button-inner: 14px; }
  footer:not(.wide) :is(.ask, .right) { --button-inner: 6px; }
  /* Half of a flag lies on its button, and the words keep clear of it. */
  .wide { --under-flag: calc(var(--flags) / 2 + 1px); grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; }
  .beside { grid-template-columns: 2fr 3fr; }
  .left { grid-column: 1; }
  .right { grid-column: 3; }
  .wide > div { grid-column: auto; }
  .you { grid-column: 2; min-width: 0; font-size: var(--size-you); text-align: center; line-height: 1.25; }
  .you p { font-weight: 700; font-variant-numeric: tabular-nums; }
  .more { display: flex; align-items: center; justify-content: center; gap: 8px; }
  b { color: var(--gold-words); font-size: var(--size-tag); }
  .counts { display: none; }
  .room { visibility: hidden; }
  .time { position: absolute; top: 1px; left: max(8px, (100% - 560px) / 2); right: max(8px, (100% - 560px) / 2); height: 3px; border-radius: 2px; background: var(--gold-words); transform-origin: left;
    animation: run var(--left) linear forwards; animation-duration: var(--left) !important; }
  .paused { animation-play-state: paused; }
  @keyframes run { from { transform: scaleX(var(--share)); } to { transform: scaleX(0); } }
  @media (min-width: 360px) { footer { --side-button: 96px; --size-you: min(1.0625rem, 4.8vw); --size-tag: min(.9375rem, 4vw); } }
  @media (min-width: 761px) and (min-height: 501px) {
    footer { --side-button: 130px; --size-you: min(1.125rem, max(16px, 2.6vh)); --size-tag: min(1rem, max(14px, 2.3vh)); }
    footer:not(.wide) { --size-button: min(1.0625rem, max(15px, 2.4vh)); --button-inner: 6px; }
  }

  /* On its side: one button under the other in a column of its own, and you stand among the four at the table. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    footer, .wide { --under-flag: calc(var(--flags) + 2px); display: flex; flex-direction: column; align-items: stretch; justify-content: end; gap: 6px; min-height: 0; width: calc(var(--buttons) + 16px); padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); background: none; }
    footer:not(.wide) { --button-inner: 6px; }
    .ask, .room { order: -2; }
    .counts { display: block; order: -1; }
    :is(.counts, :is(.ask, .room):not(:has(~ .counts))) { margin-bottom: auto; }
    .you { display: none; }
    .time { position: static; flex: none; }
  }
</style>
