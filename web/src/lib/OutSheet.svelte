<script lang="ts">
  import type { Guess, NoGuess, Out } from './types';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { Token } from './faces.js';
  import { cardName, DONE, GUESS, GUESS_MEANS, GUESS_NOTHING, guessed, guessedSpoken, HAS, KI_ASKED, noGuess, OUT, POINTS, SURELY } from './words.de.js';

  // All cards that are out, each with who has it where that is certain, the Augen, and who can have what. In the place of that last table the KI says who it thinks has which card, once it is
  // asked: `guess` is how it stands with that, `cards` what it says, and `part` how much of it is on the device. `canGuess` says whether there is a KI here at all, and `means` what its numbers are worth.
  let { out, guess = null, cards = [], part = 0, canGuess = false, means = GUESS_MEANS, onguess, onclose }:
    { out: Out; guess?: Guess | null; cards?: { card: number; parts: number[] }[]; part?: number; canGuess?: boolean; means?: string; onguess: (on: boolean) => void; onclose: () => void } = $props();

  let says = $derived(!guess ? '' : guess.missing ? noGuess({ missing: guess.missing, part } as NoGuess) : guess.state === 'asked' ? KI_ASKED : cards.length ? '' : GUESS_NOTHING);
  // What it says stands where the other table was, and takes no less room.
  let high = $state(0);
  const likeliest = (parts: number[]) => parts.indexOf(Math.max(...parts));
</script>

<Sheet title={OUT} {onclose}>
  <h2>{OUT}</h2>
  <div class="all">
    <ul class="rows">
      {#each out.rows as { suit, words, spoken, cards } (suit)}
        <li>
          <span class="visually-hidden">{spoken}{#each cards.filter(one => one.with) as one (one.card)}{` ${one.with}: ${cardName(one.card)}.`}{/each}</span>
          <strong aria-hidden="true">{words}</strong>
          <span class="cards" aria-hidden="true">{#each cards as one (one.card)}<span><i><Chip card={one.card} trump={suit === null} /></i>{#if one.with}<small>{one.with}</small>{/if}</span>{/each}</span>
        </li>
      {/each}
    </ul>
    <div class="sums">
      {#if out.augen.length}<div class="row"><strong>{POINTS}</strong><span class="augen">{#each out.augen as words, index (index)}<span>{words}</span>{' '}{/each}</span></div>{/if}
      {#if out.sau}<p><Words words={out.sau} /></p>{/if}
    </div>
    <div class="below">
      {#if !guess}<div bind:offsetHeight={high}>
        {#if out.who.length}
          <table>
            <thead><tr><td></td>{#each out.names as name (name)}<th scope="col">{name}</th>{/each}</tr></thead>
            <tbody>{#each out.who as { suit, words, has } (suit)}<tr><th scope="row">{words}</th>{#each has as one, index (index)}<td class:free={one === 'free'} class:has={one === 'has'} class:may={one === 'may'}>{HAS[one]}</td>{/each}</tr>{/each}</tbody>
          </table>
          <p>{SURELY}</p>
        {/if}
      </div>{/if}
      <div class="guess" role="status" style:--least={guess ? `${high}px` : null}>
        {#if guess}
          {#if says}<p class="says">{says}</p>
          {:else}
            <table>
              <thead><tr><td></td>{#each out.names as name (name)}<th scope="col">{name}</th>{/each}</tr></thead>
              <tbody>{#each cards as { card, parts } (card)}<tr><th scope="row"><span class="visually-hidden">{cardName(card)}</span><Token {card} /></th>{#each parts as one, index (index)}<td class:likely={index === likeliest(parts)}><span aria-hidden="true">{guessed(one)}</span><span class="visually-hidden">{guessedSpoken(one)}</span></td>{/each}</tr>{/each}</tbody>
            </table>
            <p>{means}</p>
          {/if}
        {/if}
      </div>
    </div>
  </div>
  {#snippet buttons()}
    {#if canGuess}<Button words={GUESS} pressed={guess !== null} onpress={() => onguess(guess === null)} />{/if}
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  .rows { display: grid; gap: 5px; margin-bottom: 5px; }
  .rows, .row { font-size: min(1em, 5vw); }
  .row { margin-bottom: 7px; }
  li, .row { display: grid; grid-template-columns: 5em minmax(0, 1fr); align-items: start; }
  strong { font-size: .94em; font-weight: 700; line-height: 25px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .cards { display: flex; flex-wrap: wrap; gap: 4px; min-height: 25px; }
  .cards > span { display: grid; justify-items: center; align-content: start; gap: 2px; }
  .cards i { container-type: size; width: 38px; height: 25px; }
  .cards i > :global(.chip) { font-size: min(32cqw, 52cqh); }
  small { font-size: min(.75rem, 3.4vw); line-height: 1.2; }
  .augen > span { display: block; line-height: 1.35; }
  p { margin-bottom: 4px; line-height: 1.3; font-variant-numeric: tabular-nums; }
  .below { container-type: inline-size; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--edge-quiet); }
  .guess { min-height: var(--least, 0); }
  .below p { margin-top: 3px; font-size: .875em; }
  /* The longest of these words fits three times beside the longest name of a suit. */
  table { width: 100%; font-size: min(1em, 5.5cqw); border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; }
  th, td { height: 1.45em; padding: 0; line-height: 1.3; text-align: left; font-weight: 400; }
  thead th, .likely, .free, .has { font-weight: 700; }
  .may { color: var(--faint); }
  .likely { color: var(--gold-words); }
  .guess .says { display: grid; place-content: center; min-height: var(--least, 3em); margin: 0; font-size: 1em; text-align: center; }
  @media (min-width: 761px) and (min-height: 501px) { strong { line-height: 30px; } .cards { min-height: 30px; } .cards i { width: 46px; height: 30px; } }
  /* On its side the cards stand beside all the rest, and what one asks for most often is at the top there. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .all { display: grid; grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 1.35fr); column-gap: 14px; }
    .rows { grid-area: 1 / 1 / 3 / 2; align-content: start; }
    .sums, .below { margin-top: 0; padding: 0 0 0 12px; border-top: 0; border-left: 1px solid var(--edge-quiet); }
    li { grid-template-columns: minmax(0, 1fr); }
    .rows, .row { font-size: min(1em, 2.9vw); }
    .row { grid-template-columns: auto minmax(0, 1fr); column-gap: .8em; margin-bottom: 4px; }
    strong { line-height: 1.35; }
  }
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
