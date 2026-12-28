<script lang="ts">
  import { onMount } from 'svelte';
  import type { Game, Said } from './types';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { cardName, COUNTS, DONE, NAMES, needs, said as words, SAID, TRUMPS } from './words.de.js';

  // All that was said in this deal, by whom and in order; and once the game is named, what every beginner asks: its trumps from the highest, what each card
  // counts, and what is needed to win. In a Tout no Augen are counted.
  let { said, game = null, trumps = [], four = NAMES, onclose }: { said: Said[]; game?: Game | null; trumps?: number[]; four?: string[]; onclose: () => void } = $props();

  // Of a long auction the last words are in sight: the game, and a Kontra.
  let list: HTMLElement;
  onMount(() => { list.scrollTop = list.scrollHeight; });
</script>

<Sheet title={SAID} lists {onclose}>
  <h2>{SAID}</h2>
  <ol class="list" style:--least={Math.min(said.length, 6)} bind:this={list}>{#each said as entry, index (index)}<li><span>{four[entry.place]}</span> <strong><Words words={words(entry)} /></strong></li>{/each}</ol>
  {#if game}
    <section>
      <h3 id="trumps">{TRUMPS}</h3>
      <ul aria-labelledby="trumps">{#each trumps as number (number)}<li role="img" aria-label={cardName(number)}><Card {number} trump /></li>{/each}</ul>
      <p>{#if !game.tout}{COUNTS}{' '}{/if}{needs(game)}</p>
    </section>
  {/if}
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  /* As many words as there are in most deals are always in sight. The shadow at an edge can be seen beside them. */
  ol { min-height: calc(var(--least) * (1.0625em * 1.35 + 4px)); margin-inline: -4px; padding-inline: 4px; }
  /* Where the longest word does not fit beside the name, the words go under it. */
  ol li { display: flex; flex-wrap: wrap; align-items: baseline; padding-block: 2px; font-size: 1.0625em; line-height: 1.35; }
  ol li > span { flex: none; width: 3.8em; }
  strong { flex: 1 1 auto; width: min-content; font-weight: 700; }
  section { margin-top: 10px; }
  h3 { margin: 0 0 6px; font: inherit; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, 28px); gap: 4px; margin-bottom: 8px; }
  p { margin-bottom: 4px; line-height: 1.3; }
  /* On its side the trumps stand beside the words. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    :global(.content):has(> section) { display: grid; grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 1.1fr); column-gap: 16px; align-items: start; }
    section { grid-area: 1 / 2 / 3 / 3; margin-top: 0; }
  }
</style>
