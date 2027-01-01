<script lang="ts">
  import { untrack } from 'svelte';
  import type { More } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { Token } from './faces.js';
  import { DONE, LESS, LESS_ASKED, LESS_IS_THERE, LESS_LOST, lessSpoken, lessThanTip, percent, percentSpoken, SURE, TIP } from './words.de.js';

  // What stands behind a tip: what is said of it, and why, and a bar for each move that shows how sure the KI is of it, light for the one it advises as its flag is. At the right end stands what each
  // card brings less than the tip, where that can be known. It comes after the sheet is there, and has its place until then.
  let { more, onclose }: { more: More; onclose: () => void } = $props();

  // That it has come is heard once.
  let told = $state(''), before = untrack(() => more.costs);
  $effect.pre(() => {
    const { costs } = more;
    if (costs !== before) told = costs === 'there' ? LESS_IS_THERE : costs === 'lost' ? LESS_LOST : '';
    before = costs;
  });
</script>

<Sheet title={more.title} {onclose}>
  <h2><Words words={more.title} /></h2>
  {#each more.says as words, index (index)}<p><Words {words} /></p>{/each}
  {#if more.rows.length}
    <ul class:weighed={more.costs}>
      {#each more.rows as { move, card, words, part, isTip, less } (move)}
        <li class:tip={isTip}>
          <span class="visually-hidden">{[words, part === null ? '' : percentSpoken(part), isTip || less === null ? '' : lessSpoken(less)].filter(Boolean).join(', ')}</span>
          <span class="what" aria-hidden="true">{#if card === null}{words}{:else}<Token {card} />{/if}</span>
          {#if part !== null}
            <span class="bar" aria-hidden="true">{#if Math.round(100 * part) > 0}<i style:width="{100 * part}%"></i>{/if}</span>
            <span class="part" aria-hidden="true">{percent(part)}</span>
          {/if}
          {#if more.costs}<span class="less" aria-hidden="true">{isTip ? TIP : less !== null ? lessThanTip(less) : more.costs === 'asked' ? LESS_ASKED : ''}</span>{/if}
        </li>
      {/each}
    </ul>
    <div class="notes">
      {#if more.rows[0].part !== null}<p>{SURE}</p>{/if}
      {#if more.costs}<p>{more.costs === 'lost' ? LESS_LOST : LESS}</p>{/if}
    </div>
    <p class="visually-hidden" role="status">{told}</p>
  {/if}
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 8px; line-height: 1.35; }
  ul { display: grid; gap: 3px; margin-block: 12px; }
  li { display: grid; grid-template-columns: 3.5em minmax(0, 1fr) 2.8em; gap: 8px; align-items: center; min-height: 1.5em; }
  /* Here each is a card, which needs less room than a word; and at the right there is room for "−528", also in a wider font than those of the phones unless the words are large. */
  .weighed li { grid-template-columns: 2.8em minmax(0, 1fr) 2.75em minmax(2.6em, 3em); }
  .weighed { container: rows / inline-size; }
  .what { display: flex; font-weight: 700; }
  .bar { height: 12px; border-radius: 6px; background: var(--felt-deep); }
  .bar i { display: block; min-width: 4px; height: 100%; border-radius: inherit; background: var(--edge); }
  .tip i { background: var(--words); }
  .part, .less { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .part { grid-column: 3; }
  .less { grid-column: 4; font-weight: 700; }
  .tip .part { font-weight: 700; }
  .tip .less { font-weight: 400; }
  /* In large words on a small phone so little would be left for the bars that they would say nothing. */
  @container rows (max-width: 10em) { .bar { display: none; } }
  /* In a low window eight cards and all that is said of the first have room only so close together. */
  @media (max-height: 600px) { h2, p { margin-bottom: 6px; } ul { gap: 1px; margin-block: 8px; } li { min-height: 1.4em; } .weighed + .notes { font-size: .875em; } .weighed + .notes p { display: inline; } }
</style>
