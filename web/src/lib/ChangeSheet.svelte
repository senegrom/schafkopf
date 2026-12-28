<script lang="ts">
  import type { RealCard, RealState } from './types';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import Sheet from './Sheet.svelte';
  import { onePress } from './press.js';
  import { CANCEL, gameThere, NAMES_THERE, playerThere, saidThere, wrongThere, WRONG, YOUR_HAND } from './words.de.js';

  // Everything that was told of this deal and can have been wrong: the cards that you still have; who plays, and which game; who has said Kontra and Re, also where nobody has; and every card that lies or lay on
  // the table, the last trick first, as it is the last taps that go wrong. A tap on one of them says that this is the one, and then it is asked what it was. The white ring is on the card that has
  // taken the trick.
  let { state: now, onchange, onown, onclose }: { state: RealState; onchange: (at: number | null, card?: number) => void; onown: (card: number) => void; onclose: () => void } = $props();

  const ROUND = [1, 2, 3, 0];
  let { view, tricks, plays, game, kontra, re } = $derived(now), hand = $derived(view?.hand ?? []), isTrump = $derived((card: number) => view?.trumps.includes(card) ?? false);
  let rows = $derived(tricks.map((trick, index) => ({ ...trick, number: index + 1 })).slice().reverse());
</script>

{#snippet lay(place: number, { card, at }: RealCard, takes: boolean)}
  <button aria-label={wrongThere(NAMES_THERE[place], card, isTrump(card))} onclick={onePress(() => onchange(at, card))}><Chip {card} trump={isTrump(card)} {takes} /></button>
{/snippet}

<Sheet title={WRONG} lists {onclose}>
  <h2>{WRONG}</h2>
  {#if hand.length}
    <section aria-label={YOUR_HAND}>
      <p>{YOUR_HAND}</p>
      <div class="own">{#each hand as card (card)}<button aria-label={wrongThere(YOUR_HAND, card, isTrump(card))} onclick={onePress(() => onown(card))}><Chip {card} trump={isTrump(card)} /></button>{/each}</div>
    </section>
  {/if}
  {#if plays && plays.place !== null && game !== null && view?.game}
    <div class="said">
      <Button words={playerThere(plays.place)} onpress={() => onchange(plays.at)} />
      <Button words={gameThere(view.game)} onpress={() => onchange(game)} />
      {#if kontra}<Button words={saidThere('kontra', kontra.place)} onpress={() => onchange(kontra.at)} />{/if}
      {#if re}<Button words={saidThere('re', re.place)} onpress={() => onchange(re.at)} />{/if}
    </div>
  {/if}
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
  .said { --button-high: 44px; --size-button: min(.9375rem, 4.1vw); display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .said > :global(*) { flex: 1 1 40%; width: auto; }
  button { container-type: size; width: 100%; height: 44px; padding: 2px; border-radius: 8px; }
  button :global(.chip) { font-size: min(27cqw, 41cqh); }
  button:active { filter: brightness(.88); }
  table { display: block; margin: 8px -4px 0; padding-inline: 4px; }
  thead, tbody { display: grid; gap: 2px; }
  tr { display: grid; grid-template-columns: 1.2em repeat(4, minmax(0, 1fr)); gap: 4px; align-items: center; }
  th, td { padding: 0; }
  thead th { font-size: min(.875em, 5.2vw); font-weight: 400; text-align: center; }
  tbody th { text-align: left; font-variant-numeric: tabular-nums; }
  @media (max-height: 500.98px) and (orientation: landscape) { .own { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
</style>
