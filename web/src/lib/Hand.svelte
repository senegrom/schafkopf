<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import type { Flag as Mark, Press } from './types';
  import Card from './Card.svelte';
  import Flag from './Flag.svelte';
  import { places } from './hand.js';
  import { digitOf, press } from './press.js';
  import { cardName, YOUR_CARDS } from './words.de.js';

  // Your cards. What a touch, a click or a key on them means is press.js's to say; here is only where the finger is and which card is under it.
  // `open` holds the cards that may be played now, none while it is not your turn; `turn` changes with every turn and every card, so that a
  // touch from before it plays nothing; `played` is your card on the table, whose place stays empty. `deal` counts the deals, and `dealt` says
  // that this one has just been dealt. `asleep` while a sheet lies over the cards, and `still` where none may fly in over what a finger is about to press. `flags` are what the KI thinks of them, by card; and where it `warns` you
  // of one that you lift, a card is always lifted first.
  let { cards, gap, trumps, open, lifted, played = null, flags = {}, twice = true, warns = false, turn = 0, deal = 0, dealt = false, asleep = false, still = false, onlift, onplay, onclosed }:
    { cards: number[]; gap: number; trumps: number[]; open: number[]; lifted: number | null; played?: number | null; flags?: Record<number, Mark>; twice?: boolean; warns?: boolean; turn?: number; deal?: number; dealt?: boolean; asleep?: boolean; still?: boolean;
      onlift: (card: number | null) => void; onplay: (card: number) => void; onclosed: (card: number) => void } = $props();

  type Touch = { type: 'down' | 'move' | 'up' | 'cancel' | 'key'; card?: number; x: number; y: number; mouse: boolean; key?: string };
  // A finger a little beside the outer cards still means them.
  const BESIDE = 12;
  let row: HTMLElement;
  let touch: Press = { lifted: null, down: null, x: 0, y: 0, turn: 0 };
  let raised = $state(0);

  // New cards come in no order, as cards do, and a moment later sort themselves. The order they come in is made up: nobody else tells it.
  const SORTING = 440;
  let mixed = $state.raw<number[] | null>(null);
  $effect.pre(() => {
    void deal;
    if (!untrack(() => dealt) || prefersReducedMotion.current) return;
    mixed = [...untrack(() => cards)].sort((a, b) => a * 11 % 32 - b * 11 % 32);
    const sorting = setTimeout(() => { mixed = null; }, SORTING);
    return () => { clearTimeout(sorting); mixed = null; };
  });
  let laid = $derived(mixed ? { slots: mixed, gap: 0 } : places(cards, gap, trumps, played));
  let marked = $derived(lifted !== null && cards.includes(lifted) ? lifted : null);
  // For the Tab key the hand is one stop, or the buttons under it were eight stops away.
  let stop = $derived(marked ?? laid.slots.find(card => cards.includes(card)));

  /** A card goes to its new place at its own size. With fewer cards its share of the row is wider, and Svelte's own `flip` would stretch it by that. */
  function glide(_: Element, { from, to }: { from: DOMRect; to: DOMRect }) {
    const way = from.x + from.width / 2 - to.x - to.width / 2;
    return { duration: prefersReducedMotion.current ? 0 : 220, easing: cubicOut, css: (_: number, left: number) => `transform: translateX(${way * left}px)` };
  }

  function under(x: number) {
    const slots = [...row.children].map(slot => slot.getBoundingClientRect());
    const at = slots.findIndex((slot, index) => x >= slot.left - (index ? 0 : BESIDE) && x < slot.right + (index < slots.length - 1 ? 0 : BESIDE));
    return cards.includes(laid.slots[at]) ? laid.slots[at] : undefined;
  }

  function means(event: Touch) {
    const { now, play, closed } = press({ ...touch, lifted: marked }, event, { cards, open, twice, warns, turn });
    touch = now;
    raised = now.down === null ? 0 : Math.max(0, Math.min(56, now.y - event.y));
    if (now.lifted !== marked) onlift(now.lifted);
    if (closed !== undefined) onclosed(closed);
    if (play !== undefined) onplay(play);
  }

  const pointer = (type: 'down' | 'move' | 'up' | 'cancel') => (event: PointerEvent) => {
    if (!event.isPrimary || event.button > 0) return;
    if (type === 'down') row.setPointerCapture(event.pointerId);
    else if (touch.down === null) return;
    means({ type, card: under(event.clientX), x: event.clientX, y: event.clientY, mouse: event.pointerType === 'mouse' });
  };

  // A screen reader, and Enter on the card that has focus, press it with no pointer at all.
  const clicked = (card: number) => (event: MouseEvent) => {
    if (!event.detail) means({ type: 'key', key: 'Enter', card, x: 0, y: 0, mouse: false });
  };

  // A number held down would lift its card and then play it: only the arrows go on for as long as they are held.
  async function key(event: KeyboardEvent) {
    if (asleep || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat && !event.key.startsWith('Arrow')) return;
    const on = event.target instanceof Element ? event.target.closest('button, a, input') : null;
    const name = digitOf(event) ?? event.key;
    if (!/^([1-8]|ArrowLeft|ArrowRight|Enter)$/.test(name) || name === 'Enter' && on) return;
    event.preventDefault();
    means({ type: 'key', key: name, x: 0, y: 0, mouse: false });
    await tick();
    row.querySelector<HTMLElement>('[data-lifted]')?.focus({ preventScroll: true });
  }
</script>

<svelte:window onkeydown={key} />

<div class="hand" role="group" aria-label={YOUR_CARDS} tabindex="-1" bind:this={row} onpointerdown={pointer('down')} onpointermove={pointer('move')} onpointerup={pointer('up')} onpointercancel={pointer('cancel')}>
  {#key deal}{#each laid.slots as card, index (card)}
    <div class="slot" class:split={index === laid.gap && index > 0} animate:glide>
      {#if cards.includes(card)}
        {@const closed = open.length > 0 && !open.includes(card)}
        <button tabindex={card === stop ? 0 : -1} style:--raised={card === marked ? `${raised}px` : null} data-lifted={card === marked || undefined} aria-disabled={closed || undefined} aria-label={[cardName(card, trumps.includes(card)), flags[card]?.spoken].filter(Boolean).join(', ')}
          onclick={clicked(card)} in:fly|global={{ y: -90, duration: still || prefersReducedMotion.current ? 0 : 200, delay: index < 4 || still || prefersReducedMotion.current ? 0 : 140 }}>
          <Card number={card} trump={trumps.includes(card)} veiled={closed} ring={card === marked ? 'lifted' : null} />
          {#if flags[card]}<Flag flag={flags[card]} place="card" />{/if}
        </button>
      {/if}
    </div>
  {/each}{/key}
</div>

<style>
  /* Gold around a card is for trumps, so what the keys are on has the blue of the lifted card. */
  button:focus-visible { outline-color: var(--blue); }
  /* Under a flag that line is where the ring of a lifted card is. */
  button:has(:global(.flag)):focus-visible { outline-offset: 0; }
  .hand { --above: calc(var(--above-hand) + var(--flags)); display: flex; justify-content: center; width: min(100%, var(--wide)); height: calc(var(--above) + var(--card) * 1.8 + 6px); margin-inline: auto; padding: var(--above) calc(var(--side) - var(--gap) / 2) 0;
    touch-action: none; }
  /* A card's share of the row takes the finger, not the card alone. */
  .slot { display: grid; flex: 0 1 calc(var(--card) * 1.4); justify-content: center; min-width: 0; }
  .split { margin-left: var(--group); }
  button { position: relative; width: var(--card); height: calc(var(--card) * 1.8); border-radius: calc(var(--card) * .11); touch-action: none; transition: transform .12s ease-out; }
  button[data-lifted] { transform: translateY(calc(-1 * var(--lift) - var(--raised, 0px))); }
  @media (min-width: 761px) and (min-height: 501px) {
    .slot { flex-basis: calc(var(--card) + var(--gap)); }
  }
</style>
