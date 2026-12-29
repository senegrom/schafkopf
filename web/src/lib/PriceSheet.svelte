<script lang="ts">
  import { untrack } from 'svelte';
  import type { Ledger, Place, RealEvening, Told } from './types';
  import Button from './Button.svelte';
  import Sheet from './Sheet.svelte';
  import Stepper from './Stepper.svelte';
  import { heardReal } from './heard.js';
  import { onePress } from './press.js';
  import { AND_ON, ASKED, augenSoFar, BACK, BEFORE, CANCEL, CLEAR, CLOSE, KINDS, lastWritten, NO, NOT_SAVED, pointsOf, PRICE, realLine, RESTART, runsSoFar, SEATS, signed, STANDING, sumOf, SWITCHES, WRITE, YES } from './words.de.js';

  // What a game with real cards costs, tapped in from the top down, and how the four stand. What it comes to is there as soon as all is told, over the buttons, where it stays
  // in sight. What does not belong to the game that was played leaves its place empty, so that nothing moves, and a faint button says why it cannot be. The totals are
  // those without this game, and are called so, until "Aufschreiben" adds it. "Zurück" clears what is told, and takes back a game that was written only from an empty
  // sheet. Starting anew asks first, and is answered with the same two buttons.
  // A deal of the real table that has ended early comes with what the table knows of it. Its Augen so far stand where one could begin anew, "Zurück" leads from there to its
  // cards again, and `onwrite` writes it down as the bill of that deal.
  let { real, on, onclose, onwrite = () => on.write() }: { real: Ledger; on: Pick<RealEvening, 'tell' | 'type' | 'step' | 'write' | 'back' | 'ask' | 'restart'>; onclose: () => void; onwrite?: () => void } = $props();

  const PLACES: Place[] = [0, 1, 2, 3], GAMES = Object.keys(KINDS) as (keyof typeof KINDS)[], PARTS = Object.keys(SWITCHES) as (keyof typeof SWITCHES)[];
  let { told, begun, priced, open, totals, last, asks, early } = $derived(real);
  let isSie = $derived(told.kind === 'sie'), isAlone = $derived(told.kind !== null && told.kind !== 'ruf');
  let line = $derived(realLine(real)), price = $derived(asks ? null : priced.price), standing = $derived(price ? BEFORE : STANDING);
  let isNew = $derived(!begun && !last && totals.every(total => total === 0));

  let heard = $state(''), before = untrack(() => real);
  $effect.pre(() => {
    const words = heardReal(before, real);
    before = real;
    if (words !== null) heard = words;
  });

  // The next game is told from the top down again.
  let sheet: HTMLElement;
  $effect(() => { if (!begun) sheet.parentElement?.scrollTo({ top: 0 }); });
</script>

{#snippet choice<Part extends 'declarer' | 'kind' | 'partner' | 'all'>(part: Part, value: Told[Part], words: string)}
  <Button {words} pressed={told[part] === value} onpress={() => on.tell(part, value)} />
{/snippet}

<Sheet title={PRICE} {onclose}>
  <div class="price" bind:this={sheet}>
    <div class="head">
      <h2>{PRICE}</h2>
      <div class="anew">
        {#if early}<p role="status">{#each augenSoFar(real) as words (words)}<span>{words}</span> {/each}</p>
        {:else}<Button words={RESTART} faint={isNew || Boolean(asks)} onpress={() => { if (!isNew) on.ask(true); }} />{/if}
      </div>
    </div>
    <div class="question" role="group" aria-labelledby="told-declarer">
      <p id="told-declarer">{ASKED.declarer}</p>
      <div class="four">{#each PLACES as place (place)}{@render choice('declarer', place, SEATS[place])}{/each}</div>
    </div>
    <div class="four" role="group" aria-label={ASKED.kind}>{#each GAMES as kind (kind)}{@render choice('kind', kind, KINDS[kind])}{/each}</div>
    <div class="question" class:gone={isAlone} role="group" aria-labelledby="told-partner">
      <p id="told-partner">{ASKED.partner}</p>
      <!-- Nobody plays with himself: his place stays empty. -->
      <div class="four">{#each PLACES as place (place)}{#if place !== told.declarer}<div style:grid-column={place + 1}>{@render choice('partner', place, SEATS[place])}</div>{/if}{/each}</div>
    </div>
    <div class="numbers" class:gone={isSie}>
      {#if told.tout}
        <div class="all" role="group" aria-labelledby="told-all">
          <p id="told-all">{ASKED.all}</p>
          {@render choice('all', true, YES)}{@render choice('all', false, NO)}
        </div>
      {:else}
        <Stepper part="points" label={pointsOf(isAlone)} value={told.points} open={open.points} ontype={(points, goesOn) => on.type(points, goesOn)} onstep={up => on.step('points', up)} />
      {/if}
      <Stepper part="runs" label={runsSoFar(real)} value={told.runs} open={open.runs} onstep={up => on.step('runs', up)} />
    </div>
    <div class="four" class:gone={isSie}>{#each PARTS as part (part)}<Button words={SWITCHES[part]} pressed={told[part]} faint={!open[part]} onpress={() => on.tell(part, !told[part])} />{/each}</div>
    <p class="visually-hidden" role="status">{heard}</p>
  </div>
  {#snippet buttons()}
    <div class="result">
      <p class="says" class:note={line === NOT_SAVED}>{line}</p>
      <p class="sum">{price ? sumOf(price) : ''}</p>
      <ul>
        <!-- Both words lie on one place, which is as wide whichever of them is seen. -->
        <li class="heading" aria-hidden="true">{#each [STANDING, BEFORE] as word (word)}<span class:gone={word !== standing}>{word}</span>{/each}</li>
        {#each SEATS as name, place (place)}<li><span>{name}</span> <strong class:plus={price && price.paid[place] > 0}>{price ? signed(price.paid[place]) : ''}</strong> <span><span class="visually-hidden">{standing}</span> {signed(totals[place])}</span></li>{/each}
      </ul>
    </div>
    <div class="pair">
      <button class="close" aria-label={CLOSE} onclick={onePress(onclose)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" /></svg></button>
      <Button words={asks ? CANCEL : BACK} small={asks ? '' : begun ? CLEAR : early ? '' : lastWritten(last)} faint={!asks && !begun && !last && !early} onpress={() => (asks ? on.ask(false) : early && !begun ? onclose() : on.back())} />
    </div>
    <Button words={asks === true ? RESTART : WRITE} small={early && !asks ? AND_ON : ''} main={asks !== true} costs={asks === true} faint={!asks && !price} onpress={() => (asks === true ? on.restart() : onwrite())} />
  {/snippet}
</Sheet>

<style>
  :global(dialog):has(.price) { --over: 4px; --between: 10px; }
  :global(.content):has(> .price) { padding-bottom: var(--between); }
  /* Four buttons beside each other fill the sheet, which does not get wider than 520. */
  .price { --size-button: min(.9375rem, 4.4vw, 22px); --button-inner: 2px; display: grid; gap: var(--between); }
  .head { --size-button: min(.9375rem, 4.6vw, 22px); --button-high: 44px; --button-inner: 9px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { font-size: min(1.25em, 6.2vw); font-weight: 700; }
  .anew p { font-size: min(.875em, 4.1vw); line-height: 1.3; text-align: right; font-variant-numeric: tabular-nums; }
  .anew span { display: block; }
  .question, .all { display: grid; gap: var(--over) 6px; }
  p { line-height: 1.2; }
  .four { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  /* Beside each other as long as their words have room for it. */
  .numbers { display: flex; flex-wrap: wrap; gap: var(--between) 10px; }
  .numbers > :global(*) { flex: 1 1 8.5em; }
  .all { grid-template-columns: 1fr 1fr; }
  .all p { grid-column: 1 / -1; }
  .gone { visibility: hidden; }

  /* What it comes to stands with the buttons, which stay in sight whatever the rest needs. */
  :global(.buttons):has(> .result) { --button-inner: 2px; flex-wrap: wrap; gap: 8px 6px; padding-top: 0; }
  div.result { flex: 1 0 100%; container-type: inline-size; padding-top: 6px; border-top: 1px solid var(--edge); }
  .says { min-height: 1.3em; font-size: min(1.0625em, 5.9cqw); font-weight: 700; line-height: 1.3; }
  .note { color: var(--gold-words); }
  .sum { min-height: 1.2em; font-size: min(.875em, 5cqw); font-variant-numeric: tabular-nums; }
  /* Five columns of the longest numbers fill the sheet, as in the bill of the game. */
  ul { display: grid; grid-template-columns: auto repeat(4, 1fr); column-gap: .3em; text-align: center; font-size: min(1em, 4.8cqw); font-variant-numeric: tabular-nums; }
  li { display: grid; line-height: 1.35; }
  .heading { align-content: end; }
  .heading > span { grid-area: 1 / 1; text-align: left; }
  strong { min-height: 1.2em; font-size: 1.125em; line-height: 1.2; }
  .plus { color: var(--gold-words); }
  /* The way out takes what a finger needs, and the other two share the rest. They are high enough for two lines of words, so that nothing moves as the second one comes and goes. */
  div.pair { flex: 1 1 44px; display: flex; gap: 6px; min-width: 0; min-height: calc(2.1 * var(--size-button) + 11px); }
  .pair > :global(.button) { flex: 1; min-width: 0; }
  .close { flex: none; display: grid; place-items: center; width: 44px; min-height: var(--button-high); border: 1px solid var(--edge); border-radius: 11px; background: var(--button); box-shadow: 0 1px 2px #0003; }
  .close:active { filter: brightness(.88); }
  svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }

  /* With an iPhone's letters "Augen des Spielers" has no room for more beside the Laufende. */
  @media (max-width: 359.98px) and (orientation: portrait) { .price { font-size: .9375em; } }
  /* Nor has a phone that is held upright for much larger words. Two rows would go out of sight, and with them what else counts: so in large text too all of it
     grows only as far as it can be seen at once. */
  @media (max-width: 760.98px) and (orientation: portrait) { :global(dialog):has(.price) { --size-price: min(1rem, max(16px, 4.5vw)); font-size: var(--size-price); } }
  @media (min-width: 360px) and (max-width: 760.98px) and (orientation: portrait) { :global(dialog):has(.price) { --size-price: min(1.0625rem, max(17px, min(4.5vw, 2.7vh, 20px))); } }

  /* Seven rows of targets and four of words have room on a small phone, and in the window of a laptop, only so close together. */
  @media (max-height: 655px) and (orientation: portrait), (min-width: 761px) and (max-height: 760px) { :global(dialog):has(.price) { --button-high: 48px; --between: 8px; } }
  @media (max-height: 615px) and (orientation: portrait), (min-width: 761px) and (min-height: 501px) and (max-height: 640px) {
    :global(dialog):has(.price) { --button-high: 44px; }
    :global(.content):has(> .price) { padding-top: 8px; }
    :global(.buttons):has(> .result) { padding-bottom: 8px; }
    .says { min-height: 1.2em; line-height: 1.2; }
    .sum { font-size: min(.8125em, 5cqw); }
    ul { font-size: min(.875em, 4.8cqw); }
  }
  /* The words are smaller on a narrow phone, and leave a little more. */
  @media (max-height: 571px) and (min-width: 360px) and (orientation: portrait), (max-height: 562px) and (orientation: portrait) { :global(dialog):has(.price) { --over: 2px; --between: 5px; } }

  /* On its side a question stands before its answers, and what comes of them at the right over the buttons, under the one that starts anew. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    :global(dialog):has(.price) { --buttons: min(max(150px, 9.4rem, 23vw), 27vw); --button-high: 46px; --over: 2px; --between: 6px; }
    .price, .anew { --size-button: min(.9375rem, 2.5vw); }
    .price { font-size: min(1em, 2.7vw); }
    .anew { position: absolute; z-index: 1; top: 8px; right: calc(8px + env(safe-area-inset-right, 0px)); width: var(--buttons); }
    .question { grid-template-columns: 5.4em minmax(0, 1fr); align-items: center; }
    :global(.buttons):has(> .result) { flex-wrap: nowrap; gap: 6px; padding-top: calc(8px + var(--button-high) + var(--between)); }
    /* The edge between the two sides may lie on a broken point, where the covers would not reach all of a shadow as wide as they are. */
    :global(.content):has(> .price) { background-size: 100% 28px, 100% 28px, calc(100% - 4px) 12px, calc(100% - 4px) 12px; background-position-x: 0, 0, 50%, 50%; }
    div.result { flex: none; margin-bottom: auto; padding-top: 0; border: 0; }
    div.pair { flex: none; }
    .close { order: 1; }
    /* The longest sentences take two lines here. A short one stands on the second, and the numbers under it stay where they are. */
    .says { display: grid; align-content: end; min-height: 2.3em; font-size: min(1rem, 9cqw, 4.9vh); line-height: 1.15; text-wrap: balance; }
    .sum { font-size: min(.875rem, 8.5cqw, 4.2vh); }
    ul { grid-template-columns: none; font-size: min(.9375rem, 8.4cqw, 4.7vh); }
    li { grid-template-columns: 1fr 1.1fr 1.1fr; column-gap: 4px; align-items: baseline; text-align: right; line-height: 1.15; }
    li:not(.heading) > span:first-child { text-align: left; }
    .heading > span { grid-area: 1 / 3; text-align: right; }
    strong { min-height: 0; font-size: 1em; line-height: inherit; }
  }
  /* On a low phone every line counts. A screen reader has the name of the sheet all the same. */
  @media (max-height: 330px) and (orientation: landscape) {
    :global(dialog):has(.price) { --button-high: 44px; --between: 4px; }
    :global(.content):has(> .price) { padding-block: 4px; }
    .head { display: contents; }
    h2, .sum { display: none; }
  }
</style>
