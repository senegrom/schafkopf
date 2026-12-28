<script lang="ts">
  import type { Column } from './types';
  import Mark from './Mark.svelte';
  import { DECISIONS } from './words.de.js';

  // Your decisions in the order of play, a column for each: which trick it was, or a word; what the KI thinks of it; and under the tricks a line that is gold
  // as long as your side would win from there on with open cards, and red and lower where it would lose. It has a half before your card and one after it: so
  // one sees where a deal turned, and whether with a card of yours. Like the hand it means the column under the finger, also while that slides. For whoever
  // hears it, it is one control that says where it stands.
  let { columns, at, spoken, onlook }: { columns: Column[]; at: number; spoken: string; onlook: (step: number) => void } = $props();

  let strip: HTMLElement, isDown = false;
  const pointer = (type: 'down' | 'move' | 'up') => (event: PointerEvent) => {
    if (!event.isPrimary || event.button > 0) return;
    if (type === 'down') strip.setPointerCapture(event.pointerId);
    isDown = type === 'down' || isDown && type === 'move';
    if (!isDown) return;
    const ends = [...strip.children].map(column => column.getBoundingClientRect().right), nth = ends.findIndex(end => event.clientX < end), { step } = columns.at(nth) as Column;
    if (step !== columns[at]?.step) onlook(step);
  };
</script>

<div class="strip" role="slider" tabindex="0" aria-label={DECISIONS} aria-valuemin="1" aria-valuemax={columns.length} aria-valuenow={at + 1} aria-valuetext={spoken} bind:this={strip}
  onpointerdown={pointer('down')} onpointermove={pointer('move')} onpointerup={pointer('up')} onpointercancel={pointer('up')}>
  {#each columns as { step, words, mark, won }, nth (step)}
    <div class="column" class:chosen={nth === at} aria-hidden="true">
      <span class="what">
        {#if words}<b>{words}</b>{:else}<svg viewBox="0 0 16 16"><path d="M4 2H12A3 3 0 0 1 15 5V7A3 3 0 0 1 12 10H9L5 14V10H4A3 3 0 0 1 1 7V5A3 3 0 0 1 4 2Z" /></svg>{/if}
        <span class:quiet={mark === 'same' || mark === 'asked'}><Mark {mark} /></span>
      </span>
      {#if won}<span class="halves">{#each won as isWon, half (half)}<i class:won={isWon} class:lost={isWon === false}></i>{/each}</span>{/if}
    </div>
  {/each}
</div>

<style>
  /* Room for fourteen columns on a small phone, and nobody needs them wider than a finger. */
  .strip { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 3.4em); justify-content: center; height: max(44px, 3.1em); font-size: min(.875rem, 4.4vw); border-radius: 8px; cursor: pointer; touch-action: none; -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none; }
  .column { display: grid; grid-template-rows: 2.4em 1fr; }
  .what { display: grid; grid-template-rows: 1.25em 1.15em; place-items: center; margin-inline: 1px; border-radius: .35em; }
  b { font-weight: 700; line-height: 1.25; font-variant-numeric: tabular-nums; }
  svg { width: 1em; height: 1em; fill: currentColor; }
  /* What is not as the KI would have it is seen first, but only as it is lighter: that is no reproach. */
  .quiet { color: var(--faint); }
  .chosen .what { background: var(--words); color: var(--ink); }
  .chosen .quiet { color: inherit; }
  /* On two levels, so that nobody has to tell the colours apart. */
  .halves { display: grid; grid-template-columns: 1fr 1fr; align-items: start; padding-top: 3px; }
  i { height: 4px; background: var(--edge-quiet); }
  .won { background: var(--gold-words); }
  .lost { background: var(--lost); transform: translateY(3px); }
  @media (min-width: 761px) and (min-height: 501px) { .strip { font-size: 1rem; } }
  @media (max-height: 600px) and (orientation: landscape) { .strip { font-size: min(.875rem, 2.4vw); } }
  @media (max-height: 300px) and (orientation: landscape) { .strip { height: max(40px, 2.9em); } }
</style>
