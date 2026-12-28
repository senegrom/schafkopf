<script lang="ts">
  import type { RealCard, RealState } from './types';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import Sheet from './Sheet.svelte';
  import { onePress } from './press.js';
  import { CANCEL, NAMES_THERE, playsThere, wrongThere, WRONG, YOUR_HAND } from './words.de.js';

  // Everything that was told of this deal and can have been wrong: the cards that you still have, the game, and every card that lies or lay on the table, the last trick first, as it is the last taps
  // that go wrong. A tap on one of them says that this is the one, and then it is asked what it was. The one of the tricks that takes them has a white ring.
  let { state: now, onchange, onown, onclose }: { state: RealState; onchange: (at: number | null) => void; onown: (card: number) => void; onclose: () => void } = $props();

  const ROUND = [1, 2, 3, 0];
  let { view, tricks, game } = $derived(now), hand = $derived(view?.hand ?? []), isTrump = $derived((card: number) => view?.trumps.includes(card) ?? false);
  let rows = $derived(tricks.map((trick, index) => ({ ...trick, number: index + 1 })).toReversed());
</script>

{#snippet lay(place: number, { card, at }: RealCard, takes: boolean)}
  <button aria-label={wrongThere(NAMES_THERE[place], card, isTrump(card))} onclick={onePress(() => onchange(at))}><Chip {card} trump={isTrump(card)} {takes} /></button>
{/snippet}

<Sheet title={WRONG} lists {onclose}>
  <h2>{WRONG}</h2>
  {#if hand.length}
    <section aria-label={YOUR_HAND}>
      <p>{YOUR_HAND}</p>
      <div class="own">{#each hand as card (card)}<button aria-label={wrongThere(YOUR_HAND, card, isTrump(card))} onclick={onePress(() => onown(card))}><Chip {card} trump={isTrump(card)} /></button>{/each}</div>
    </section>
  {/if}
  {#if game !== null && view?.game && view.declarer !== null}<div class="game"><Button words={playsThere(view.declarer, view.game)} arrow onpress={() => onchange(game)} /></div>{/if}
  {#if rows.length}
    <table class="list">
      <thead><tr><td></td>{#each ROUND as place (place)}<th scope="col">{NAMES_THERE[place]}</th>{/each}</tr></thead>
      <tbody>
        {#each rows as { number, cards, best } (number)}
          <tr><th scope="row">{number}</th>{#each ROUND as place (place)}{@const one = cards[place]}<td>{#if one}{@render lay(place, one, best === place)}{/if}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#snippet buttons()}<Button words={CANCEL} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 4px; }
  .own { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
  .game { margin-top: 8px; }
  button { width: 100%; height: 44px; padding: 2px; border-radius: 8px; font-size: 18px; }
  button:active { filter: brightness(.88); }
  table { display: block; margin: 8px -4px 0; padding-inline: 4px; }
  thead, tbody { display: grid; gap: 2px; }
  tr { display: grid; grid-template-columns: 1.2em repeat(4, minmax(0, 1fr)); gap: 4px; align-items: center; }
  th, td { padding: 0; }
  thead th { font-size: .875em; font-weight: 400; text-align: center; }
  tbody th { text-align: left; font-variant-numeric: tabular-nums; }
  @media (max-height: 500.98px) and (orientation: landscape) { .own { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
</style>
