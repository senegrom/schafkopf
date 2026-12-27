<script lang="ts">
  import { FILES } from '../../network/files.js';
  import { SETS } from '../cards/sets.js';
  import type { NetworkStatus, Settings } from './types';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import Sheet from './Sheet.svelte';
  import { CANCEL, CARDS, DONE, LICENCE, LOAD_UPDATE, NOT_SAVED, OPPONENT, OPPONENTS, PACE, PACES, RESTART, RESTART_QUESTION, SETTINGS, STRONG, TWICE } from './words.de.js';

  // Which cards lie on the table, who plays against you, how fast the three play and how a card is played, and what else belongs to the page. Starting
  // anew asks first, in the same place. `saved` says whether the browser keeps the game, `waits` whether there is a new version, `note` why it could
  // not be loaded, and `network` how it stands with the opponents that are chosen.
  let { settings, network = { state: 'off', part: 0 }, saved = true, waits = false, note = '', onpace, ontwice, oncards, onopponent, onrestart, onupdate, onclose }:
    { settings: Omit<Settings, 'rules'>; network?: NetworkStatus; saved?: boolean; waits?: boolean; note?: string; onpace: (pace: Settings['pace']) => void; ontwice: (on: boolean) => void;
      oncards: (id: string) => void; onopponent: (id: Settings['opponent']) => void; onrestart: () => void; onupdate: () => void; onclose: () => void } = $props();
  let stands = $derived(network.state === 'loading' ? STRONG.loading(network.part) : network.state === 'failed' ? STRONG.failed() : settings.opponent === 'gross' ? '' : STRONG.costs(FILES.large.bytes));
  let asking = $state(false);

  // Each set shows its Eichel-Ober, its Gras-Unter and its Herz-Sau, in one small picture, as the others of a set come only when it is chosen.
  const EXAMPLES = [4, 11, 23];
</script>

<Sheet title={SETTINGS} {onclose}>
  <h2>{SETTINGS}</h2>
  <div class="halves">
    <section>
      <p id="cards">{CARDS}</p>
      <div class="sets" role="radiogroup" aria-labelledby="cards">
        {#each SETS as set (set.id)}
          <label class="set" class:chosen={set.id === settings.cards}>
            <input class="visually-hidden" type="radio" name="cards" value={set.id} checked={set.id === settings.cards} aria-describedby="by-{set.id}" onchange={() => oncards(set.id)} />
            <span class="examples" aria-hidden="true">
              {#if set.preview}<img src={set.preview} alt="" />{:else}{#each EXAMPLES as number (number)}<Card {number} {set} />{/each}{/if}
            </span>
            <span>{set.name}</span>
          </label>
        {/each}
      </div>
      <p class="by">{#each SETS as set (set.id)}<span id="by-{set.id}" class:hidden={set.id !== settings.cards}>{set.by}</span>{/each}</p>
      <div class="row" role="group" aria-labelledby="opponent">
        <p id="opponent">{OPPONENT}</p>
        <div class="choice">
          {#each Object.keys(OPPONENTS) as Settings['opponent'][] as id (id)}<Button words={OPPONENTS[id]} pressed={settings.opponent === id} onpress={() => onopponent(id)} />{/each}
        </div>
        <p class="stands" data-room={STRONG.failed()}><span>{stands}</span></p>
      </div>
    </section>
    <section>
      <div class="row" role="group" aria-labelledby="pace">
        <p id="pace">{PACE}</p>
        <div class="choice paces">
          {#each Object.keys(PACES) as Settings['pace'][] as pace (pace)}<Button words={PACES[pace]} pressed={settings.pace === pace} onpress={() => onpace(pace)} />{/each}
        </div>
      </div>
      <label class="twice"><input type="checkbox" checked={settings.twice} onchange={event => ontwice(event.currentTarget.checked)} /><span>{TWICE}</span></label>
      {#if asking}<p class="question" role="alert">{RESTART_QUESTION}</p>{:else if note}<p class="note" role="alert">{note}</p>{:else if !saved}<p class="note">{NOT_SAVED}</p>{/if}
      <div class="pair">
        {#if asking}
          <Button words={CANCEL} onpress={() => asking = false} />
          <Button words={RESTART} costs onpress={onrestart} />
        {:else}
          <Button words={RESTART} onpress={() => asking = true} />
          <a href="LICENSE.txt" target="_blank" rel="noopener">{LICENCE}</a>
        {/if}
      </div>
    </section>
  </div>
  {#snippet buttons()}
    {#if waits}<Button words={LOAD_UPDATE} main onpress={onupdate} />{/if}
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-bottom: 8px; font-size: 1.25em; font-weight: 700; }
  p { margin-bottom: 6px; }
  .halves { --tick: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%231d1a16' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5 8 15 16.5 5'/%3E%3C/svg%3E"); }

  /* The sets stand side by side, three in a row, with their cards at one height. The chosen one is light, like every button that is on. */
  .sets { --small: 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; margin-bottom: 6px; }
  .set { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 3px; min-width: 0; min-height: var(--button-high); padding: 7px 5px 5px; border: 1px solid var(--edge); border-radius: 11px; background: var(--button);
    font-size: min(.9375rem, 4.4vw); font-weight: 700; line-height: 1.2; text-align: center; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  .set:has(:focus-visible) { outline: 3px solid var(--gold-words); outline-offset: 2px; }
  .examples { display: grid; grid-template-columns: repeat(3, minmax(0, var(--small))); justify-content: center; gap: 3px; }
  .examples img { grid-column: 1 / -1; display: block; width: 100%; aspect-ratio: 310 / 173; }
  .chosen { padding: 6px 4px 4px; border: 2px solid var(--gold-words); background: var(--words); color: var(--ink); }
  /* All of these lines take the same place, so that nothing moves as another set is chosen. */
  .by { display: grid; margin-bottom: 10px; font-size: .9375em; }
  .by span { grid-area: 1 / 1; }
  .hidden { visibility: hidden; }

  /* What can be chosen stands beside its name, or under it where the words are large or the phone is narrow. Below is how it stands with the chosen
     opponents until they are there, or what the strong ones cost; it always has room for the longest of its sentences, so that nothing moves as they come. */
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-bottom: 8px; }
  .row p { margin: 0; }
  .row > p:first-child { min-width: 3.3em; }
  .choice { flex: 1 1 12em; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; }
  .stands { flex: 1 0 100%; display: grid; font-size: .9375em; line-height: 1.35; }
  .stands span, .stands::after { grid-area: 1 / 1; }
  .stands::after { content: attr(data-room); visibility: hidden; }
  .twice { display: flex; align-items: center; gap: 12px; min-height: 48px; margin-block: 8px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .twice input { flex: none; appearance: none; width: 28px; height: 28px; margin: 0; border: 2px solid var(--words); border-radius: 7px; background: none center / 20px no-repeat; cursor: pointer; }
  .twice input:checked { border-color: var(--gold-words); background-color: var(--gold-words); background-image: var(--tick); }
  .question { font-weight: 700; }
  .note { color: var(--gold-words); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (min-width: 360px) { .sets { --small: 30px; } }
  /* Six sets of cards and all the rest have room on a phone, and in the window of a laptop, only so close together. */
  @media (max-height: 680px) and (orientation: portrait), (min-width: 761px) and (max-height: 760px) {
    h2 { margin-bottom: 2px; }
    p { margin-bottom: 4px; }
    .sets { --small: 24px; }
    .by { margin-bottom: 6px; }
    .row { margin-bottom: 4px; }
    .twice { margin-block: 2px; }
  }
  @media (max-height: 600px) and (orientation: portrait) {
    .by { margin-bottom: 4px; font-size: .8125em; line-height: 1.25; }
    .row { row-gap: 2px; }
    .twice { min-height: 44px; margin-block: 0; }
    .sets { --small: 21px; gap: 6px; }
    .set { padding-block: 5px 4px; }
    .chosen { padding-block: 4px 3px; }
    /* What these are is seen, and a screen reader says it all the same. */
    #cards { display: none; }
  }
  /* On its side the cards stand beside the rest. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    h2 { margin-bottom: 2px; }
    p { margin-bottom: 4px; }
    .halves { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; }
    .sets { gap: 6px; }
    .set { padding-inline: 3px; font-size: min(.9375rem, 2vw); }
    .chosen { padding-inline: 2px; }
    .by { font-size: .8125em; line-height: 1.25; }
    .twice { margin-block: 4px; }
    .halves :global(.button) { --button-inner: 2px; }
    .row { gap: 2px 10px; margin-bottom: 2px; }
    .choice { order: 1; flex-basis: 100%; }
    .stands { flex: 1 1 9em; align-items: center; font-size: .8125em; line-height: 1.25; }
  }
  /* On a small phone on its side every line counts. A screen reader has the name of the sheet all the same. */
  @media (max-height: 300px) and (orientation: landscape) {
    h2 { display: none; }
    .sets { margin-bottom: 4px; }
    .by { margin-bottom: 0; }
  }
  a { display: grid; place-items: center; min-height: var(--button-high); border: 1px solid var(--edge); border-radius: 11px; background: var(--button); color: inherit; font-size: var(--size-button); font-weight: 700; text-decoration: none; }
</style>
