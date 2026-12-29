<script lang="ts">
  import type { Fields, Slot } from './types';
  import { Sign } from './faces.js';
  import { RANKS } from './ranks.js';
  import { SUITS_OUT } from './words.de.js';

  // What you can keep count of, in the two lower corners of the table: left the trumps that the others still have and the Augen, right the plain suits and whose the called Sau can be. Each field
  // shows as much as its corner is high enough for, and a press on it opens all of it. On a phone on its side there is no free corner, and one `small` field stands in the column of the buttons.
  // `apart` is for the real table, where they stand beside each other in a room of their own.
  let { fields, small = false, apart = false, onopen }: { fields: Fields; small?: boolean; apart?: boolean; onopen: (event: MouseEvent) => void } = $props();
</script>

{#snippet rank(number: number)}<svg class="rank" viewBox="0 0 {RANKS[number].wide} 66"><use href="#rank-{number}" width={RANKS[number].wide} height="66" /></svg>{/snippet}
{#snippet slots(all: Slot[], by: 'suit' | 'rank')}{#each all as { card, isOut } (card)}<i>{#if !isOut}<u></u>{:else if by === 'suit'}<span class="sign"><Sign suit={card >> 3} /></span>{:else}{@render rank(card & 7)}{/if}</i>{/each}{/snippet}
{#snippet suits()}{#each fields.suits as { suit, out, slots: all } (suit)}<span class="row plain"><span class="sign"><Sign {suit} /></span><b>{out}</b>{@render slots(all, 'rank')}</span>{/each}{/snippet}
{#snippet augen()}{#each fields.augen as words, index (index)}<span class="words" style:--letters={words.length}>{words}</span>{/each}{/snippet}

{#if small}
  <button class="tally small" aria-haspopup="dialog" aria-label={fields.spoken.join(' ')} onclick={onopen}><span aria-hidden="true"><b>{fields.trumps}</b>{#if fields.brief}<span class="words" style:--letters={fields.brief.length}>{fields.brief}</span>{/if}</span></button>
{:else}
  <button class="tally" class:apart aria-haspopup="dialog" aria-label={fields.spoken[0]} onclick={onopen}>
    <span class="whole" aria-hidden="true">
      <b>{fields.trumps}</b>
      {#each fields.rows as { by, head, slots: all } (`${by}${head}`)}<span class="row" class:few={by === 'suit'}>{#if by === 'suit'}{@render rank(head)}{:else}<span class="sign"><Sign suit={head} /></span>{/if}{@render slots(all, by)}</span>{/each}
      {@render augen()}
    </span>
    <span class="short" aria-hidden="true"><b>{fields.trumps}</b>{@render augen()}</span>
    <span class="least" aria-hidden="true"><b>{fields.trumps}</b>{#if fields.brief}<span class="words" style:--letters={fields.brief.length}>{fields.brief}</span>{/if}</span>
  </button>
  <button class="tally right" class:apart aria-haspopup="dialog" aria-label={fields.spoken[1]} onclick={onopen}>
    <span class="whole" aria-hidden="true">
      <b>{SUITS_OUT}</b>
      {@render suits()}
      {#if fields.sau}{#each fields.sau as words (words)}<span class="words" style:--letters={words.length}>{words}</span>{/each}{/if}
    </span>
    <span class="short" aria-hidden="true">{@render suits()}</span>
    <span class="least numbers" aria-hidden="true">{#each fields.suits as { suit, out } (suit)}<span><span class="sign"><Sign {suit} /></span><b>{out}</b></span>{/each}</span>
  </button>
{/if}

<style>
  /* From the lower edge of the card above it to that of the table; the cards stand in the middle of what the seats leave (Table). */
  .tally { --high: calc((100cqh - var(--top) - var(--seat)) / 2 - var(--drop) - 8px); container: field / size; position: absolute; bottom: 5px; left: var(--between); width: var(--field, calc((100cqw - 4 * var(--between)) / 3)); height: min(var(--high), 178px);
    border: 1px solid var(--edge-quiet); border-radius: 10px; background: var(--felt-deep); color: var(--words); font-size: 13px; line-height: 1.2; text-align: left; animation: appear .16s ease-out; }
  .right { left: auto; right: var(--between); }
  .tally:active { filter: brightness(1.2); }
  /* Six rows, whatever the game: so each has its place from one deal to the next. */
  .whole, .short, .least { --row: calc((100cqh - 6px) / var(--rows)); display: none; flex-direction: column; justify-content: center; position: absolute; inset: 0; padding: 0 6px; font-size: min(var(--row) * .76, 17px, (100cqw - 12px) / 5.6); white-space: nowrap; }
  .whole { --rows: 6; justify-content: start; padding-top: 2px; }
  .short { --rows: 3; }
  .least { --rows: 2; }
  @container field (min-height: 102px) { .whole { display: flex; } }
  @container field (min-height: 60px) and (max-height: 101.98px) { .short { display: flex; } }
  @container field (max-height: 59.98px) { .least { display: flex; } }
  :is(.whole, .short, .least) > * { display: block; flex: none; height: var(--row); line-height: var(--row); }
  b { font-weight: 700; font-variant-numeric: tabular-nums; }
  /* The longest sentence is written a little smaller, so that it stands there in one row. */
  .words { font-size: min(1em, (100cqw - 12px) / max(1, var(--letters)) * 2.1); font-variant-numeric: tabular-nums; }
  :is(.whole, .short) > .row { display: grid; grid-template-columns: 1.35em repeat(6, minmax(0, 1fr)); align-items: center; }
  .whole > .few { grid-template-columns: 1.35em repeat(4, minmax(0, 1fr)); }
  :is(.whole, .short) > .plain { grid-template-columns: 1.35em 1fr repeat(3, minmax(0, 1fr)); }
  .plain b { text-align: center; }
  i { display: grid; place-items: center; height: 100%; }
  u { width: .24em; height: .24em; border-radius: 50%; background: var(--edge); }
  .sign { display: block; width: 1.12em; height: 1.12em; }
  .rank { display: block; height: .74em; fill: none; }
  .numbers { flex-flow: row wrap; align-content: center; column-gap: .5em; }
  .numbers > span { display: inline-flex; align-items: center; gap: .2em; }

  /* On a wide screen the corners beside the table are free, and higher. */
  @media (min-width: 761px) and (min-height: 501px) { .tally { --field: 200px; left: calc((100cqw - 752px) / 2 + 20px); } .right { left: auto; right: calc((100cqw - 752px) / 2 + 20px); } }
  @media (min-width: 1200px) and (min-height: 501px) { .tally { --high: calc(100cqh - 20px); bottom: 10px; left: calc((100cqw - 752px) / 2 - 212px); } .right { left: auto; right: calc((100cqw - 752px) / 2 - 212px); } }

  .apart { position: relative; inset: auto; width: 100%; max-width: 220px; height: min(100cqh - 8px, 178px); }

  .small { display: none; }
  @media (max-height: 500.98px) and (orientation: landscape) {
    .tally:not(.small, .apart) { display: none; }
    .small { display: grid; place-content: center start; position: static; container-type: inline-size; width: 100%; height: auto; min-height: var(--button-high); padding: 3px 8px; font-size: var(--size-small); }
    .small > span > * { display: block; }
    .small .words { font-size: min(1em, 100cqw / max(1, var(--letters)) * 2.1); }
  }
  @keyframes appear { from { opacity: 0; } }
</style>
