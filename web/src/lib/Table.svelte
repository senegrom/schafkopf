<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cubicIn, cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import type { Fields, SeatView } from './types';
  import Card from './Card.svelte';
  import Counts from './Counts.svelte';
  import Seat from './Seat.svelte';
  import Words from './Words.svelte';
  import { Sign } from './faces.js';
  import { onePress } from './press.js';
  import { cardName } from './words.de.js';

  // The middle of the screen: the other three with the cards they play under them, your card in the middle below, and over them the words that
  // are for all. On a phone on its side the four lie in one row, and then your name stands here too. `still` is for cards that change without
  // being played, as when the last trick is looked at again. `panel` is what lies over the table while you choose a game, and `asks` says that the button
  // for a tip stands in the lower right corner, or may yet come there (Screen). `fields` are what you can keep count of, in both lower corners, and lead to more (`onout`).
  let { seats, trumps = [], outline = false, large = '', largeCard = null, largeSign = null, sie = null, still = false, panel, asks = false, fields = null, onhurry, onout }:
    { seats: SeatView[]; trumps?: number[]; outline?: boolean; large?: string; largeCard?: number | null; largeSign?: number | null; sie?: number[] | null;
      still?: boolean; panel?: Snippet; asks?: boolean; fields?: Fields | null; onhurry: () => void; onout?: (event: MouseEvent) => void } = $props();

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
    const from = card.getBoundingClientRect(), name = table.querySelector(`[data-place='${taker}'] strong`)?.getBoundingClientRect(), all = table.getBoundingClientRect();
    const to = taker && name ? { x: name.x + name.width / 2, y: name.y + name.height / 2 } : { x: all.x + all.width / 2, y: all.bottom + from.height / 2 };
    const x = to.x - from.x - from.width / 2, y = to.y - from.y - from.height / 2;
    return { duration: 340, easing: cubicIn, css: (t: number, u: number) => `transform: translate(${x * u}px, ${y * u}px) scale(${1 - .8 * u}); opacity: ${Math.min(1, 3 * t)}` };
  }
</script>

<section class="table" class:shows={largeCard !== null || largeSign !== null} class:laid={sie !== null} class:covered={Boolean(panel)} bind:this={table}>
  <button class="hurry" tabindex="-1" aria-hidden="true" onclick={onePress(onhurry)}></button>
  <div class="places">
    {#each [1, 2, 3, 0] as place (place)}
      {@const seat = seats[place]}
      <div class="place" class:next={seat.next} class:says={Boolean(seat.words)} data-place={place}>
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
  {#if fields && onout}<Counts {fields} onopen={onout} />{/if}
  {#if large}
    <div class="large" class:alone={largeCard === null && largeSign === null && !sie} class:sie class:over={asks && largeSign !== null}>
      <p><Words words={large} /></p>
      {#if largeCard !== null}<div class="shown" role="img" aria-label={cardName(largeCard)}><Card number={largeCard} trump={trumps.includes(largeCard)} /></div>{/if}
      {#if largeSign !== null}<div class="shown sign"><Sign suit={largeSign} /></div>{/if}
      {#if sie}<ul>{#each sie as number (number)}<li role="img" aria-label={cardName(number)}><Card {number} trump /></li>{/each}</ul>{/if}
    </div>
  {/if}
  {@render panel?.()}
</section>

<style>
  .table { --seat: max(52px, var(--size-seat) * 2.4 + 12px); --drop: 28px; --between: 4px; --top: 2px; --inner: 6px; --size-seat: min(.9375rem, 4.6vw); --size-tag: min(.8125rem, 4.1vw);
    --size-bubble: min(.875rem, 4.4vw); container: table / size; position: relative; min-width: 0; min-height: 0; }
  @media (min-width: 360px) {
    .table { --seat: max(56px, var(--size-seat) * 2.4 + 12px); --drop: 40px; --between: 6px; --top: 4px; --inner: 9px; --size-seat: min(1.0625rem, 4.3vw); --size-tag: min(.9375rem, 3.75vw);
      --size-bubble: min(1rem, 4.1vw); }
  }
  @media (min-width: 761px) and (min-height: 501px) {
    .table { --between: 16px; --inner: 14px; --size-seat: min(1.125rem, max(16px, 2.6vh)); --size-tag: min(1rem, max(14px, 2.3vh)); --size-bubble: min(1.125rem, max(16px, 2.6vh)); }
  }

  /* A tap anywhere on the felt ends the pause. What lies on it lets the tap through. */
  .hurry { position: absolute; inset: 0; width: 100%; cursor: default; }
  .places, .large { pointer-events: none; }

  /* The height that is left goes into the two cards in the middle, up to a card as large as anybody needs; the rest stays free above and below. */
  .places, .large { --column: calc((100cqw - 4 * var(--between)) / 3); --trick: min((100cqh - var(--seat) - var(--top) - 18px) / 2, 1.8 * (var(--column) - 20px), 187px); }
  .places { position: absolute; inset: var(--top) 0 6px; display: grid; grid-template-columns: repeat(3, var(--column)); grid-template-rows: calc(var(--seat) + 2 * var(--trick) + 12px); place-content: center; column-gap: var(--between); }
  @media (min-width: 761px) and (min-height: 501px) {
    .places, .large { --column: 240px; }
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
  /* At the foot of the card: some old ones have their only sign in the corner above. */
  b { position: absolute; bottom: -3px; left: -5px; padding: 1px .4em; border: 1px solid var(--gold-words); border-radius: 6px; background: var(--felt-deep); font-size: var(--size-tag); line-height: 1.3; }

  .bubble { position: absolute; z-index: 1; top: calc(var(--seat) + 6px); left: 0; right: 0; display: grid; place-items: center; min-height: calc(var(--size-bubble) * 1.3 + 14px); padding: 7px 4px; border-radius: 12px;
    background: var(--words); color: var(--ink); font-size: var(--size-bubble); font-weight: 700; line-height: 1.3; text-align: center; box-shadow: 0 2px 6px #0004; animation: appear .16s ease-out; }
  /* A point shows whose words these are. */
  .bubble::before { content: ''; position: absolute; bottom: 100%; left: calc(50% - 7px); border: 7px solid transparent; border-top-width: 0; border-bottom: 6px solid var(--words); }
  /* What you said stands where your card will lie. */
  .place[data-place='0'] .bubble { top: auto; bottom: 0; left: 50%; right: auto; width: max-content; max-width: calc(100cqw - 16px); padding-inline: 14px; transform: translateX(-50%); }
  .place[data-place='0'] .bubble::before { bottom: auto; top: 100%; transform: scaleY(-1); }

  .large { position: absolute; z-index: 1; inset: auto 8px 6px; display: grid; justify-items: center; gap: 10px; text-align: center; animation: appear .2s ease-out; }
  /* On a narrow phone the longest names reach over the button in the corner: there they stand as high as its upper edge. */
  .large.over { bottom: max(6px, var(--ask) + var(--button-high) - 8px - var(--trick) / 1.8); }
  .large p { font-size: min(1.375rem, 6.8vw); font-weight: 700; line-height: 1.2; }
  .large.alone { inset: 62% 8px auto; }
  .large.alone p { font-size: min(1.5rem, 7.2vw); transform: translateY(-50%); }
  .shown { width: calc(var(--trick) / 1.8); }
  .sign { aspect-ratio: 1; }
  .sie p { color: var(--gold-words); }
  ul { display: grid; grid-template-columns: repeat(8, var(--card)); gap: var(--gap); }

  /* On a low table the panel takes the place of the seats, which it would cover in part, and the large words that of the bubble which says the same. */
  @container table (max-height: 332px) { .covered .places, .shows .bubble { display: none; } }
  @media (min-width: 360px) {
    @container table (max-height: 366px) { .covered .places { display: none; } }
  }

  /* On its side: the four in one row, name and total over the card, and beside it the tag, which may take two lines, and the tricks. What is shown
     to all takes the place of the cards, and of the names too where it needs the height. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .table { --seat: max(24px, var(--size-seat) * 1.7); --size-seat: min(1rem, max(14px, 2.2vw)); --size-tag: min(.875rem, max(12px, 1.9vw)); --size-bubble: min(1rem, max(14px, 2.2vw)); }
    .places, .large { --column: calc((100cqw - 30px) / 4); --trick: min(100cqh - var(--seat) - 11px, 1.8 * (var(--column) - 47px)); }
    .places { inset: 0 6px; grid-template-columns: repeat(4, var(--column)); grid-template-rows: 100%; column-gap: 6px; }
    .place[data-place] { grid-column: auto; align-self: start; grid-template: var(--seat) calc(var(--size-tag) * 2.4 + 4px) auto 1fr / calc(var(--trick) / 1.8) 1fr; gap: 0 7px; margin-top: 0; }
    .place[data-place='0'] :global(.seat) { display: contents; }
    /* Yours is the last and may take the gap beside it: "gerufen" is the longest of these words. */
    .place[data-place='0'] { margin-right: -6px; }
    .next::before { content: ''; position: absolute; inset: 1px 0 auto -4px; height: calc(var(--seat) - 1px); border-radius: 8px; box-shadow: 0 0 0 1.5px var(--gold-words); }
    .spot { grid-area: 2 / 1 / 5 / 2; margin-top: 5px; }
    .place[data-place] .bubble { inset: calc(var(--seat) + 2px) 0 auto; width: auto; max-width: none; padding-inline: 4px; transform: none; }
    .place[data-place] .bubble::before { inset: auto auto 100% calc(50% - 7px); border-bottom-width: 4px; transform: none; }
    .shows .spot, .says :global(:is(.tag, .tricks)), .laid .places { display: none; }
    /* The large words leave no room under the names, so what somebody is stands in place of his points: who plays, and who has said Kontra. */
    .shows .place :global(.tag) { display: block; grid-area: 1 / 2; align-self: center; margin-top: 0; white-space: nowrap; }
    .shows .place :global(.total:has(+ .tag:not(:empty))) { display: none; }
    .large, .large.over { inset: calc(var(--seat) + 2px) 6px 4px; grid-auto-flow: column; place-content: center; align-items: center; gap: 18px; }
    .sign { width: calc(var(--trick) * .7); }
    .large.alone { inset: auto 6px 6px; }
    .large.alone p { font-size: min(1.375rem, 16cqh); transform: none; }
    .large.sie { inset: 0 6px 4px; grid-auto-flow: row; align-content: end; gap: 4px; }
    .large.sie p { font-size: min(1.375rem, 16cqh); }
  }

  @keyframes appear { from { opacity: 0; } }
</style>
