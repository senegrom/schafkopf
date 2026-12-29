<script lang="ts">
  import type { Other } from './types';
  import Card from './Card.svelte';
  import { cardName, cardsOf, closedCards, LAY } from './words.de.js';

  // The other three with all hands open, a row each: who it is and what he was in the deal, his card in the trick, and then what he still had. The marks of that
  // card are those of the table: "1." if it led, white if it has taken the trick, and dark, here, if it came only after yours. At the
  // real table they have other names (`four`), and what nobody has seen of a hand lies there face down behind the rest.
  let { others, trumps, four }: { others: Other[]; trumps: number[]; four?: string[] } = $props();
  const spoken = (card: number, { lies, led, later }: Other) => [cardName(card, trumps.includes(card)), card === lies && led ? LAY.led : '', card === lies && later ? LAY.later : ''].filter(Boolean).join(', ');
</script>

{#each others as other (other.place)}
  {@const { place, name, tag, lies, led, takes, later, hand, gap, closed } = other}
  <div class="other">
    <p><strong>{name}</strong>{#if led}<b aria-hidden="true">1.</b>{/if}<span>{tag}</span></p>
    <ul aria-label={cardsOf(place, four)}>
      <!-- One list, so that a card which goes from the hand to the trick is moved there and not drawn anew. -->
      {#each lies === null ? hand : [lies, ...hand] as card, nth (card)}
        <li class:lies={card === lies} class:split={gap > 0 && nth === gap + (lies === null ? 0 : 1)}>
          <div role="img" aria-label={spoken(card, other)}><Card number={card} trump={trumps.includes(card)} veiled={card === lies && later} ring={card === lies && takes ? 'takes' : null} /></div>
        </li>
      {/each}
      {#each { length: closed }, nth (nth)}
        <li class:split={nth === 0 && hand.length > 0}><div role={nth ? undefined : 'img'} aria-hidden={nth ? true : undefined} aria-label={nth ? undefined : closedCards(closed)}><Card /></div></li>
      {/each}
    </ul>
  </div>
{/each}

<style>
  /* How large the names and the cards are says the review, which has to find room for everything. */
  .other { display: grid; grid-column: 1 / -1; grid-template-columns: var(--names) minmax(0, 1fr); align-items: center; min-height: var(--line); }
  /* With a wide font the column of all three is as wide as the longest of the names and of what they were, and the cards give way. */
  @supports (grid-template-columns: subgrid) { .other { grid-template-columns: subgrid; } }
  p { display: grid; grid-template-columns: auto auto; justify-content: space-between; align-items: center; column-gap: 3px; padding-right: 4px; line-height: 1.25; white-space: nowrap; }
  strong { font-size: .9375em; font-weight: 700; }
  b { padding: 0 .3em; border: 1px solid var(--gold-words); border-radius: 5px; font-size: .75em; line-height: 1.3; }
  span { grid-column: 1 / 3; min-height: 1.25em; color: var(--gold-words); font-size: .8125em; font-weight: 700; }
  ul { --ring-wide: 2px; display: flex; gap: 2px; }
  li { flex: 0 1 var(--small); min-width: 0; }
  .lies { margin-right: 6px; }
  .split { margin-left: 4px; }
</style>
