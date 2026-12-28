<script lang="ts">
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import Flag from './Flag.svelte';
  import Mark from './Mark.svelte';
  import Sheet from './Sheet.svelte';
  import Tricks from './Tricks.svelte';
  import type { Flag as Flagged } from './types';
  import { DONE, GUIDE, HELP, MARKS, NAMES, percent, TIP } from './words.de.js';

  // What the marks of the table and of the review mean, each beside a small sample of it. What is no mark but a word stands there as that word. The keys are only
  // for whoever has some.
  let { onclose }: { onclose: () => void } = $props();
  /** Cards on which the marks lie: a Herz-Neun as a trump, and a Schellen-Neun. */
  const TRUMP = 18, PLAIN = 26;
  const CARDS: Record<string, { number: number; trump?: boolean; veiled?: boolean; ring?: 'lifted' | 'takes' }> = {
    trump: { number: TRUMP, trump: true }, takes: { number: PLAIN, ring: 'takes' }, lifted: { number: PLAIN, ring: 'lifted' }, veiled: { number: PLAIN, veiled: true }, later: { number: PLAIN, veiled: true },
  };
  const FLAGS: Record<string, Flagged> = { tip: { kind: 'tip', words: TIP, spoken: '' }, clear: { kind: 'tip', words: percent(.57), spoken: '' }, share: { kind: 'share', words: percent(.35), spoken: '' } };
  const DRAWN = [...Object.keys(CARDS), 'led', 'next', 'won', 'time', 'help', ...Object.keys(FLAGS), 'likes', 'halves'];
</script>

<Sheet title={GUIDE} lists {onclose}>
  <h2>{GUIDE}</h2>
  <dl class="list">
    {#each MARKS as { mark, name, means } (mark)}
      <div data-mark={mark}>
        <dt>
          {#if DRAWN.includes(mark)}
            <span class="sample" aria-hidden="true">
              {#if CARDS[mark]}<span class="small"><Card {...CARDS[mark]} /></span>
              {:else if mark === 'led'}<b>1.</b>
              {:else if mark === 'next'}<b class="next">{NAMES[1]}</b>
              {:else if mark === 'likes'}<span class="likes"><Mark mark="same" /><Mark mark="other" /><Mark mark="far" /></span>
              {:else if mark === 'halves'}<span class="halves"><i></i><i></i></span>
              {:else if mark === 'won'}<Tricks won={2} />
              {:else if mark === 'time'}<i class="runs"></i>
              {:else if mark === 'help'}<svg viewBox="0 3 24 18"><path d="M3 6H21M3 12H21M3 18H21" /></svg><span class="help">{HELP}</span>
              {:else}<Flag flag={FLAGS[mark]} />{/if}
            </span>
            <span class="visually-hidden">{name}</span>
          {:else}{name}{/if}
        </dt>
        <dd>{means}</dd>
      </div>
    {/each}
  </dl>
  {#snippet buttons()}<Button words={DONE} onpress={onclose} />{/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  /* The rings around some samples need a little room at the edge. Large words go under their sample. */
  .list { margin-inline: -4px; padding-inline: 4px; }
  .list > div { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; padding-block: 6px; line-height: 1.35; }
  dt { flex: none; width: 3.6em; font-weight: 700; }
  dd { flex: 1 1 9em; }
  .sample { display: grid; justify-items: start; }
  .small { --ring-wide: 2px; width: 28px; margin: 2px; }
  b { padding: 1px .4em; border: 1px solid var(--gold-words); border-radius: 6px; background: var(--felt-deep); font-size: .875em; line-height: 1.3; }
  .next { padding: 3px .5em; border: 0; border-radius: 8px; box-shadow: 0 0 0 1.5px var(--gold-words); }
  .runs { width: 36px; height: 3px; border-radius: 2px; background: var(--gold-words); }
  svg { width: 24px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  span.help { color: var(--gold-words); font-size: .75em; line-height: 1.15; }
  .likes { display: flex; gap: 3px; }
  .halves { display: grid; grid-template-columns: 20px 20px; }
  .halves i { height: 4px; background: var(--gold-words); }
  .halves i + i { background: var(--lost); transform: translateY(3px); }
  /* The longest of the names that are words. */
  [data-mark='opened'] dt { font-size: .8125em; width: 4.4em; line-height: 1.25; }
  .sample > :global(.flag) { width: 36px; margin: 1px; }
  .sample > :global(.tricks) { justify-self: start; }
  @media (hover: none), (pointer: coarse) { .list > [data-mark='keys'] { display: none; } }
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
