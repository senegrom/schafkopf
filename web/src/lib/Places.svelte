<script lang="ts">
  import type { Place, RealSeat } from './types';
  import Chip from './Chip.svelte';
  import Tricks from './Tricks.svelte';
  import { onePress } from './press.js';
  import { dealsThere, wrongThere } from './words.de.js';

  // The four at a real table, in the order in which they play: what each is in this deal, how many tricks he has, and the card that he has laid into this one. As long as nobody has led to
  // the next one the last trick stays, darker. The gold edge is on whoever is asked for. Until somebody has said something a tap on somebody says that he deals, and later one on his card that it was
  // another one.
  let { seats, ondeals, onchange }: { seats: RealSeat[]; ondeals: (place: Place) => void; onchange: (at: number | null, card: number) => void } = $props();
</script>

{#snippet inside({ name, tag, won, card, isTrump, led, takes }: RealSeat)}
  <strong>{name}</strong><Tricks {won} />
  <span class="tag">{tag}</span>
  <span class="laid">{#if card}{#if led}<b>1.</b>{/if}{#key card.card}<i><Chip card={card.card} trump={isTrump} {takes} /></i>{/key}{/if}</span>
{/snippet}

<ul class="places">
  {#each seats as seat (seat.place)}
    {@const { place, name, card, next, isOld, isChanged, deals } = seat}
    <li class:next class:old={isOld} class:changed={isChanged}>
      {#if deals !== null}<button class="seat" aria-label={dealsThere(place)} aria-pressed={deals} onclick={onePress(() => ondeals(place))}>{@render inside(seat)}</button>
      {:else if card}<button class="seat" aria-label={wrongThere(name, card.card, seat.isTrump)} onclick={onePress(() => onchange(card.at, card.card))}>{@render inside(seat)}</button>
      {:else}<div class="seat">{@render inside(seat)}</div>{/if}
    </li>
  {/each}
</ul>

<style>
  ul { --size-name: min(.9375rem, 3.75vw); --size-tag: min(.8125rem, 3.5vw); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; width: min(100%, var(--wide)); margin-inline: auto; padding: 4px 4px 0; }
  li { min-width: 0; }
  .seat { display: grid; grid-template: auto minmax(1.15em, auto) 28px / minmax(0, 1fr) auto; align-content: space-between; width: 100%; min-height: 64px; padding: 2px 4px 3px; border: 1px solid var(--edge-quiet); border-radius: 8px; background: var(--felt-deep); text-align: left; white-space: nowrap;
    line-height: 1.15; transition: border-color .15s, box-shadow .15s; }
  .next .seat { border-color: var(--gold-words); box-shadow: 0 0 0 1.5px var(--gold-words); }
  strong { font-size: var(--size-name); font-weight: 700; }
  .seat > :global(.tricks) { --size-tag: min(.75rem, 3.2vw); align-self: center; }
  .tag { grid-column: 1 / -1; color: var(--gold-words); font-size: var(--size-tag); font-weight: 700; }
  /* The place of the card is there before it comes. */
  .laid { grid-column: 1 / -1; display: flex; align-items: end; justify-content: center; gap: 4px; }
  i { width: min(54px, 76%); height: 24px; container-type: size; animation: come .16s ease-out; }
  i :global(.chip) { font-size: min(31cqw, 70cqh); }
  b { color: var(--gold-words); font-size: var(--size-tag); line-height: 24px; }
  .old i { opacity: .5; }
  .changed i { border-radius: 6px; outline: 3px solid var(--blue); outline-offset: 1px; }
  button { cursor: pointer; }
  button:focus-visible { outline-color: var(--blue); outline-offset: 0; }
  button:active { filter: brightness(.88); }
  @media (min-width: 360px) { ul { gap: 6px; padding: 4px 6px 0; } .seat { padding-inline: 5px; } }
  @media (min-width: 761px) and (min-height: 501px) {
    ul { --size-name: min(1.125rem, max(16px, 2.6vh)); --size-tag: min(1rem, max(14px, 2.3vh)); gap: 16px; padding: 8px 16px 0; }
    .seat { grid-template-rows: auto minmax(1.15em, auto) 34px; min-height: 78px; padding-inline: 10px; }
    i { width: 64px; height: 30px; }
    b { line-height: 30px; }
    .seat > :global(.tricks) { --size-tag: min(1rem, max(14px, 2.3vh)); }
  }
  /* Where the page is enlarged there is room for the number of the tricks alone. */
  @media (max-width: 307.98px) { .seat { padding-inline: 5px; } .seat > :global(.tricks i) { display: none; } }
  /* On its side they stand below each other at the left, each with his card at the right of his name. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    ul { --size-name: min(1rem, max(14px, 2.3vw)); --size-tag: min(.875rem, max(10.5px, 1.75vw)); grid-template: repeat(4, minmax(0, 1fr)) / minmax(0, 1fr); gap: 3px; height: 100%; padding: 4px 0 4px 4px; }
    .seat { grid-template: 1fr 1fr / minmax(0, 1fr) auto; column-gap: 4px; height: 100%; min-height: 44px; }
    .seat > :global(.tricks) { grid-area: 2 / 1; justify-self: start; }
    .tag { grid-area: 2 / 1; }
    .tag:not(:empty) { justify-self: start; }
    .seat:has(.tag:not(:empty)) > :global(.tricks) { display: none; }
    .tag:empty { display: none; }
    .laid { grid-area: 1 / 2 / 3 / 3; flex-direction: column; justify-content: end; align-items: center; gap: 4px; padding-bottom: 2px; }
    b { line-height: 1; }
    i { width: 38px; }
  }
  @keyframes come { from { opacity: 0; transform: scale(.8); } }
</style>
