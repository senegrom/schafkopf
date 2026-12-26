<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cubicIn, cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import type { SeatView } from './types';
  import Card from './Card.svelte';
  import Seat from './Seat.svelte';
  import Words from './Words.svelte';
  import { Sign } from './faces.js';
  import { cardName } from './words.de.js';

  // The middle of the screen: the other three with the cards they play under them, your card in the middle below, and over them the words that
  // are for all. On a phone on its side the four lie in one row, and then your name stands here too. `still` is for cards that change without
  // being played, as when the last trick is looked at again. What is drawn in between, such as the games to choose from, comes as `children`.
  let { seats, trumps = [], outline = false, large = '', largeCard = null, largeSign = null, sie = null, still = false, onhurry, children }:
    { seats: SeatView[]; trumps?: number[]; outline?: boolean; large?: string; largeCard?: number | null; largeSign?: number | null; sie?: number[] | null;
      still?: boolean; onhurry: () => void; children?: Snippet } = $props();

  let table: HTMLElement;
  let quiet = $derived(still || prefersReducedMotion.current);
  // Whoever took the trick is known only while it lies there, and its cards go to them just after.
  let taker = 0;
  $effect.pre(() => {
    const now = seats.findIndex(seat => seat.takes);
    if (now >= 0) taker = now;
  });

  /** A card comes from its owner's seat, and yours from the hand below. */
  function arrive(_: HTMLElement, place: number) {
    const from = place ? -55 : 75;
    return { duration: quiet ? 0 : 240, easing: cubicOut, css: (t: number, u: number) => `transform: translateY(${from * u}%) scale(${1 - .2 * u}); opacity: ${Math.min(1, 2 * t)}` };
  }

  /** The cards of a trick go to the seat that takes them, and yours down to your hand. */
  function leave(card: HTMLElement) {
    if (quiet) return { duration: 0 };
    const from = card.getBoundingClientRect(), seat = table.querySelector(`[data-place='${taker}'] .seat`)?.getBoundingClientRect(), all = table.getBoundingClientRect();
    const to = taker && seat ? { x: seat.x + seat.width / 2, y: seat.y + seat.height / 2 } : { x: all.x + all.width / 2, y: all.bottom + from.height / 2 };
    const x = to.x - from.x - from.width / 2, y = to.y - from.y - from.height / 2;
    return { duration: 340, easing: cubicIn, css: (t: number, u: number) => `transform: translate(${x * u}px, ${y * u}px) scale(${1 - .8 * u}); opacity: ${Math.min(1, 3 * t)}` };
  }
</script>

<section class="table" class:speaking={Boolean(large)} class:laid={sie !== null} bind:this={table}>
  <button class="hurry" tabindex="-1" aria-hidden="true" onclick={onhurry}></button>
  <div class="places">
    {#each [1, 2, 3, 0] as place (place)}
      {@const seat = seats[place]}
      <div class="place" data-place={place}>
        <Seat {seat} />
        <div class="spot" class:outline={outline && place === 0 && seat.card === null}>
          {#each seat.card === null ? [] : [seat.card] as number (number)}
            <div class="lying" role="img" aria-label={cardName(number, trumps.includes(number))} in:arrive={place} out:leave>
              <Card {number} trump={trumps.includes(number)} ring={seat.takes ? 'takes' : null} />
              {#if seat.led}<b>1.</b>{/if}
            </div>
          {/each}
        </div>
        {#if seat.words}<p class="bubble"><span><Words words={seat.words} /></span></p>{/if}
      </div>
    {/each}
  </div>
  {#if large}
    <div class="large" class:alone={largeCard === null && largeSign === null && !sie} class:sie>
      <p><Words words={large} /></p>
      {#if largeCard !== null}<div class="shown" role="img" aria-label={cardName(largeCard)}><Card number={largeCard} trump={trumps.includes(largeCard)} /></div>{/if}
      {#if largeSign !== null}<div class="shown sign"><Sign suit={largeSign} /></div>{/if}
      {#if sie}<ul>{#each sie as number (number)}<li role="img" aria-label={cardName(number)}><Card {number} trump /></li>{/each}</ul>{/if}
    </div>
  {/if}
  {@render children?.()}
</section>

<style>
  .table { --seat: max(52px, var(--size-seat) * 2.4 + 12px); --drop: 28px; --between: 4px; --top: 2px; --inner: 7px; --size-seat: min(.9375rem, 4.7vw); --size-tag: min(.75rem, 3.75vw);
    --size-bubble: min(.9375rem, 4.6vw); container: table / size; position: relative; min-width: 0; min-height: 0; }
  @media (min-width: 360px) {
    .table { --seat: max(56px, var(--size-seat) * 2.4 + 12px); --drop: 40px; --between: 6px; --top: 4px; --inner: 9px; --size-seat: min(1rem, 4.1vw); --size-tag: min(.875rem, 3.6vw);
      --size-bubble: min(1rem, 4.1vw); }
  }
  @media (min-width: 761px) and (min-height: 501px) {
    .table { --between: 16px; --inner: 12px; }
  }

  /* A tap anywhere on the felt ends the pause. What lies on it lets the tap through. */
  .hurry { position: absolute; inset: 0; width: 100%; cursor: default; }
  .places, .large { pointer-events: none; }

  /* The height that is left goes into the two cards in the middle, up to a card as large as anybody needs; the rest stays free above and below. */
  .places { --column: calc((100cqw - 4 * var(--between)) / 3); --trick: min((100cqh - var(--seat) - var(--top) - 18px) / 2, 1.8 * (var(--column) - 20px), 187px);
    position: absolute; inset: var(--top) 0 6px; display: grid; grid-template-columns: repeat(3, var(--column)); grid-template-rows: calc(var(--seat) + 2 * var(--trick) + 12px);
    place-content: center; column-gap: var(--between); }
  @media (min-width: 761px) and (min-height: 501px) {
    .places { --column: 240px; }
  }
  .place { grid-row: 1; position: relative; display: grid; align-content: start; row-gap: 6px; }
  .place[data-place='1'] { grid-column: 1; margin-top: var(--drop); }
  .place[data-place='2'] { grid-column: 2; }
  .place[data-place='3'] { grid-column: 3; margin-top: var(--drop); }
  .place[data-place='0'] { grid-column: 2; align-self: end; }
  .place[data-place='0'] :global(.seat) { display: none; }
  .spot { position: relative; justify-self: center; width: calc(var(--trick) / 1.8); height: var(--trick); border-radius: 8px; }
  .outline { box-shadow: 0 0 0 1.5px var(--gold-words); }
  .lying { position: absolute; inset: 0; }
  b { position: absolute; top: -6px; left: -7px; padding: 0 .35em; border: 1px solid var(--gold-words); border-radius: 6px; background: var(--felt-deep); font-size: var(--size-tag); line-height: 1.3; }

  .bubble { position: absolute; z-index: 1; top: calc(var(--seat) + 6px); left: 0; right: 0; display: grid; place-items: center; min-height: calc(var(--size-bubble) * 1.3 + 14px); padding: 7px 6px; border-radius: 12px;
    background: var(--words); color: var(--ink); font-size: var(--size-bubble); font-weight: 700; line-height: 1.3; text-align: center; box-shadow: 0 2px 6px #0004; animation: appear .16s ease-out; }
  /* What you said stands where your card will lie. */
  .place[data-place='0'] .bubble { top: auto; bottom: 0; left: 50%; right: auto; width: max-content; max-width: calc(100cqw - 16px); padding-inline: 14px; transform: translateX(-50%); }

  .large { position: absolute; z-index: 1; inset: auto 8px 6px; display: grid; justify-items: center; gap: 10px; text-align: center; animation: appear .2s ease-out; }
  .large p { font-size: min(1.375rem, 6.8vw); font-weight: 700; line-height: 1.2; }
  .alone { inset: 62% 8px auto; }
  .alone p { font-size: min(1.5rem, 7.2vw); transform: translateY(-50%); }
  .shown { --column: calc((100cqw - 4 * var(--between)) / 3); width: calc(min((100cqh - var(--seat) - var(--top) - 18px) / 2, 1.8 * (var(--column) - 20px), 187px) / 1.8); }
  .sign { aspect-ratio: 1; }
  .sie p { color: var(--gold-words); }
  ul { display: grid; grid-template-columns: repeat(8, var(--card)); gap: var(--gap); }

  /* On its side: name and total over the card, and beside it the tag and the tricks. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .table { --seat: 24px; --size-seat: min(.9375rem, 4.2vh); --size-tag: min(.8125rem, 4vh); }
    .places { --column: calc((100cqw - 30px) / 4); --trick: min(100cqh - var(--seat) - 10px, 1.8 * (var(--column) - 40px)); inset: 0 6px 6px; grid-template-columns: repeat(4, var(--column)); grid-template-rows: 100%;
      column-gap: 6px; }
    .place[data-place] { grid-column: auto; align-self: start; margin-top: 0; }
  }

  @keyframes appear { from { opacity: 0; } }
</style>
