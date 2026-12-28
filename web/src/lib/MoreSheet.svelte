<script lang="ts">
  import type { More } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { Token } from './faces.js';
  import { DONE, percent, percentSpoken, SURE } from './words.de.js';

  // What stands behind a tip: what is said of it, and why, and a bar for each move that shows how sure the KI is of it, light for the one it advises as its flag is.
  let { more, onclose }: { more: More; onclose: () => void } = $props();
</script>

<Sheet title={more.title} {onclose}>
  <h2><Words words={more.title} /></h2>
  {#each more.says as words, index (index)}<p><Words {words} /></p>{/each}
  {#if more.rows.length}
    <ul>
      {#each more.rows as { move, card, words, part, isTip } (move)}
        <li class:tip={isTip}>
          <span class="visually-hidden">{words}, {percentSpoken(part)}</span>
          <span class="what" aria-hidden="true">{#if card === null}{words}{:else}<Token {card} />{/if}</span>
          <span class="bar" aria-hidden="true"><i style:width="{100 * part}%"></i></span>
          <span class="part" aria-hidden="true">{percent(part)}</span>
        </li>
      {/each}
    </ul>
    <p>{SURE}</p>
  {/if}
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 8px; line-height: 1.35; }
  ul { display: grid; gap: 3px; margin-block: 12px; }
  li { display: grid; grid-template-columns: 3.5em minmax(0, 1fr) 2.8em; gap: 8px; align-items: center; min-height: 1.5em; }
  .what { display: flex; font-weight: 700; }
  .bar { height: 12px; border-radius: 6px; background: var(--felt-deep); }
  .bar i { display: block; min-width: 4px; height: 100%; border-radius: inherit; background: var(--edge); }
  .tip i { background: var(--words); }
  .part { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .tip .part { font-weight: 700; }
  /* In a low window eight cards and all that is said of the first have room only so close together. */
  @media (max-height: 600px) { h2, p { margin-bottom: 6px; } ul { gap: 1px; margin-block: 8px; } li { min-height: 1.4em; } }
</style>
