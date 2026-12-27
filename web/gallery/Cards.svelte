<script>
  import Card from '../src/lib/Card.svelte';
  import { Shapes } from '../src/lib/faces.js';

  // All 32 cards of a set at one size: plain, as in a Rufspiel with two rings, as in a Wenz, and veiled; the backs at the end.
  let { set, size } = $props();
  const all = Array.from({ length: 32 }, (_, card) => card);
  const rufspiel = card => [3, 4].includes(card & 7) || card >> 3 === 2;
  const wenz = card => (card & 7) === 3;
  const LOOKS = [{ trump: () => false }, { trump: rufspiel }, { trump: wenz }, { trump: rufspiel, veiled: true }];
</script>

<Shapes />
<main>
  {#each LOOKS as look, index (index)}
    <div class="row" style:--card="{size}px">
      {#each all as card (card)}<span data-trump={look.trump(card)}><Card {set} number={card} trump={look.trump(card)} veiled={look.veiled} ring={index === 1 && card === 4 ? 'takes' : index === 1 && card === 20 ? 'lifted' : null} /></span>{/each}
      <span><Card /></span>
    </div>
  {/each}
</main>

<style>
  :global(html, body) { height: auto !important; overflow: visible !important; }
  main { display: grid; gap: 10px; padding: 12px; background: var(--felt); }
  .row { display: grid; grid-template-columns: repeat(auto-fill, var(--card)); gap: 5px; }
</style>
