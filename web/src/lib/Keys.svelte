<script lang="ts">
  import Chip from './Chip.svelte';
  import { onePress } from './press.js';
  import { rowsOf } from './real-screen.js';
  import { cardName } from './words.de.js';

  // All 32 cards to tap on, each at its own place for as long as the deal lasts, so that a finger finds it again: what can be told now is light, and what cannot be is dark and says why
  // when it is tapped. Those that are `chosen` are in your hand. Trumps come first and then suit by suit (rowsOf), and where the window has no room for whole rows they follow
  // each other as they come. For the Tab key all of them are one stop, and the arrows lead from one that can be told to the next.
  let { open, chosen = null, trumps, label, onpress }: { open: number[]; chosen?: number[] | null; trumps: number[]; label: string; onpress: (card: number) => void } = $props();

  let rows = $derived(rowsOf(trumps)), keys: HTMLElement;
  /** Where each card stands: its row and its place in it, held upright and in a wide window. */
  let places = $derived(Object.fromEntries((['high', 'wide'] as const).map(way => [way, new Map(rows[way].flatMap((row, line) => row.map((card, at) => [card, `${line + 1} / ${at + 1}`])))])));
  let last = $state<number | null>(null), stop = $derived(last !== null && open.includes(last) ? last : rows.high.flat().find(card => open.includes(card)));

  function press(card: number) {
    last = card;
    onpress(card);
  }
  /** The nearest one in this direction that can be told. */
  function key(event: KeyboardEvent) {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key], from = event.target instanceof Element ? event.target.closest('button') : null;
    if (!way || !from) return;
    event.preventDefault();
    const middle = (one: Element) => { const { x, y, width, height } = one.getBoundingClientRect(); return [x + width / 2, y + height / 2]; }, [x, y] = middle(from);
    const far = [...keys.querySelectorAll<HTMLElement>('button:not([aria-disabled])')].flatMap(one => {
      const [dx, dy] = middle(one).map((value, at) => value - [x, y][at]), along = dx * way[0] + dy * way[1], beside = Math.abs(dx * way[1] + dy * way[0]);
      return along > 4 ? [{ one, by: along + 3 * beside }] : [];
    });
    far.sort((a, b) => a.by - b.by)[0]?.one.focus();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="keys list" role="group" aria-label={label} style:--columns={Math.max(...rows.high.map(row => row.length))} bind:this={keys} onkeydown={key}>
  {#each rows.high.flat() as card (card)}
    {@const isOpen = open.includes(card)}
    {@const isTrump = trumps.includes(card)}
    <button tabindex={card === stop ? 0 : -1} class:open={isOpen} aria-disabled={!isOpen || undefined} aria-pressed={chosen?.includes(card)} aria-label={cardName(card, isTrump)}
      style:--high={places.high.get(card)} style:--wide={places.wide.get(card)} onclick={onePress(() => press(card))}><Chip {card} trump={isTrump} /></button>
  {/each}
</div>

<style>
  /* The targets touch one another, and the signs in them do not. Seven beside each other have room for a finger on the smallest phone. */
  .keys { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); grid-auto-rows: minmax(44px, 60px); align-content: safe center; width: 100%; max-width: 460px; max-height: 100%; }
  button { container-type: size; grid-area: var(--high); padding: 2px; border-radius: 8px; }
  button :global(.chip) { font-size: min(33cqw, 48cqh, 26px); }
  button:not(.open) :global(.chip) { border-color: transparent; background: none; box-shadow: none; opacity: .32; }
  button:not(.open) :global(.chip:not(.herz)) { color: var(--words); }
  button[aria-pressed='true'] :global(.chip) { background: var(--blue); }
  button:focus-visible { outline-color: var(--blue); outline-offset: -2px; }
  .open:active { filter: brightness(.88); }
  @media (hover: hover) { .open:hover { filter: brightness(1.08); } }
  /* Five rows of seven, where there is less height than width, and on a screen that nobody holds. */
  @media (max-height: 500.98px) and (orientation: landscape), (min-width: 761px) and (min-height: 501px) {
    .keys { grid-template-columns: repeat(7, minmax(0, 1fr)); max-width: 620px; }
    button { grid-area: var(--wide); }
  }
  /* In a low window that is held upright, and in large text, there are five rows too. All of a deal has the same number of them, as this zone has one height. */
  @media (min-width: 308px) {
    @container table (max-height: 269.98px) {
      .keys { grid-template-columns: repeat(7, minmax(0, 1fr)); }
      button { grid-area: var(--wide); }
    }
  }
  /* Where the page is enlarged as well, no row has room for a whole suit. */
  @media (max-width: 307.98px) {
    .keys { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    button { grid-area: auto; }
  }
</style>
