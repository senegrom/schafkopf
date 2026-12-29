<script lang="ts">
  import type { Guess, NoGuess, Out } from './types';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { Token } from './faces.js';
  import { cardName, DONE, GUESS, GUESS_MEANS, GUESS_NOTHING, guessed, guessedSpoken, HAS, KI_ASKED, noGuess, OUT, SURELY } from './words.de.js';

  // All cards that are out, each with who has it where that is certain, the Augen, and who can have what. In the place of that last table the KI says who it thinks has which card, once it is
  // asked: `guess` is how it stands with that, `cards` what it says, and `part` how much of it is on the device. `canGuess` says whether there is a KI here at all, and `means` what its numbers are worth.
  let { out, guess = null, cards = [], part = 0, canGuess = false, means = GUESS_MEANS, onguess, onclose }:
    { out: Out; guess?: Guess | null; cards?: { card: number; parts: number[] }[]; part?: number; canGuess?: boolean; means?: string; onguess: (on: boolean) => void; onclose: () => void } = $props();

  let says = $derived(!guess ? '' : guess.missing ? noGuess({ missing: guess.missing, part } as NoGuess) : guess.state === 'asked' ? KI_ASKED : cards.length ? '' : GUESS_NOTHING);
  const likeliest = (parts: number[]) => parts.indexOf(Math.max(...parts));
</script>

<Sheet title={OUT} {onclose}>
  <h2>{OUT}</h2>
  <div class="all">
    <div>
      <ul class="rows">
        {#each out.rows as { suit, words, spoken, cards } (suit)}
          <li>
            <span class="visually-hidden">{spoken}{#each cards.filter(one => one.with) as one (one.card)}{` ${one.with}: ${cardName(one.card)}.`}{/each}</span>
            <strong aria-hidden="true">{words}</strong>
            <span class="cards" aria-hidden="true">{#each cards as one (one.card)}<span><i><Chip card={one.card} trump={suit === null} /></i>{#if one.with}<small>{one.with}</small>{/if}</span>{/each}</span>
          </li>
        {/each}
      </ul>
      {#if out.augen}<p>{out.augen}</p>{/if}
      {#if out.sau}<p><Words words={out.sau} /></p>{/if}
    </div>
    <div class="below">
      <div class:gone={guess !== null} inert={guess !== null}>
        {#if out.who.length}
          <table>
            <thead><tr><td></td>{#each out.names as name (name)}<th scope="col">{name}</th>{/each}</tr></thead>
            <tbody>{#each out.who as { suit, words, has } (suit)}<tr><th scope="row">{words}</th>{#each has as one, index (index)}<td class:free={one === 'free'} class:has={one === 'has'} class:may={one === 'may'}>{HAS[one]}</td>{/each}</tr>{/each}</tbody>
          </table>
          <p>{SURELY}</p>
        {/if}
      </div>
      <div class="guess" role="status">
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
  .rows { display: grid; gap: 5px; margin-bottom: 7px; }
  li { display: grid; grid-template-columns: 5.6em minmax(0, 1fr); align-items: start; }
  strong { font-weight: 700; line-height: 25px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .cards { display: flex; flex-wrap: wrap; gap: 4px; min-height: 25px; }
  .cards > span { display: grid; justify-items: center; align-content: start; }
  .cards i { width: 36px; height: 25px; font-size: 14px; font-style: normal; }
  small { font-size: .6875em; line-height: 1.15; }
  p { margin-bottom: 4px; line-height: 1.3; font-variant-numeric: tabular-nums; }
  /* What the KI says stands where the other table does, and takes no more room. */
  .below { display: grid; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--edge-quiet); }
  .below > div { grid-area: 1 / 1; min-width: 0; }
  .below p { margin-top: 3px; font-size: .875em; }
  .gone { visibility: hidden; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; }
  th, td { height: 1.45em; padding: 0; line-height: 1.3; text-align: left; font-weight: 400; }
  thead th, .likely, .free, .has { font-weight: 700; }
  .may { color: var(--faint); }
  .likely { color: var(--gold-words); }
  .guess .says { display: grid; place-content: center; height: 100%; margin: 0; font-size: 1em; text-align: center; }
  @media (min-width: 761px) and (min-height: 501px) { strong { line-height: 30px; } .cards { min-height: 30px; } .cards i { width: 44px; height: 30px; font-size: 17px; } }
  /* On its side both stand beside each other. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .all { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 14px; }
    .below { margin-top: 0; padding: 0 0 0 12px; border-top: 0; border-left: 1px solid var(--edge-quiet); font-size: min(1em, 2.5vw); }
    li { grid-template-columns: minmax(0, 1fr); }
    strong { line-height: 1.3; }
  }
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
