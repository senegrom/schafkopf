<script lang="ts">
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import type { Flag as Mark } from './types';
  import Flag from './Flag.svelte';
  import { Sign } from './faces.js';
  import { onePress } from './press.js';
  import { RUFSPIEL, SAUEN, SOLO, SUITS, TOUT, WENZ } from './words.de.js';

  // The games you may name, the cheapest nearest the thumb. The numbers are the engine's: 0 to 2 a Rufspiel, 3 the Wenz, 9 to 12 a Solo, and ten
  // more for its Tout. `open` holds those your hand and your promise allow; one that they do not says why when it is pressed, and so does the
  // Tout while no game is picked that can be one (`onclosed` without a number). `flags` are what the KI thinks of them, by game, and that of a Tout is for
  // its switch. With `direct` a press names the game at once, as at the real table: so there the Tout is switched on before it.
  const WENZ_GAME = 3, SOLO_GAMES = [9, 10, 11, 12], SUIT_OF_SAU = [0, 1, 3];
  let { open, picked = null, tout = false, flags = {}, direct = false, onpick, ontout, onclosed }:
    { open: number[]; picked?: number | null; tout?: boolean; flags?: Record<number, Mark>; direct?: boolean; onpick: (game: number) => void; ontout: (on: boolean) => void; onclosed: (game: number | null) => void } = $props();

  const asTout = (game: number | null) => (game !== null && game >= WENZ_GAME ? game + 10 : null);
  const isOpen = (game: number | null) => game !== null && open.includes(game);
  const may = (game: number) => isOpen(asTout(game)) || !(direct && tout) && isOpen(game);
  // A Tout is said with a Wenz or a Solo. Whoever promised one has it on already, and cannot take it back.
  let mayTout = $derived(direct ? open.some(game => game > SOLO_GAMES[3]) : isOpen(asTout(picked)));
  let mustTout = $derived(mayTout && (direct ? open.every(game => game > SOLO_GAMES[3]) : !isOpen(picked)));
  const named = (game: number) => (direct && (tout || !isOpen(game)) ? asTout(game) ?? game : game);
  const pick = (game: number) => onePress(() => (may(game) ? onpick(named(game)) : onclosed(game)));
  const switchTout = onePress(() => { if (!mayTout) onclosed(asTout(picked)); else if (!mustTout) ontout(!tout); });
  let forTout = $derived([WENZ_GAME, ...SOLO_GAMES].map(game => flags[game + 10]).find(Boolean));
</script>

{#snippet mark(flag: Mark | undefined)}{#if flag}<Flag {flag} place="button" />{/if}{/snippet}
{#snippet choice(game: number, words: string, suit: number)}
  <button class:faint={!may(game)} aria-disabled={!may(game) || undefined} aria-pressed={picked === game} onclick={pick(game)}><i><Sign {suit} /></i><span>{words}</span>{@render mark(flags[game])}</button>
{/snippet}

<div class="naming" in:fly={{ y: 24, duration: prefersReducedMotion.current ? 0 : 200 }}>
  <h2>{SOLO}</h2>
  <div class="solo" role="group" aria-label={SOLO}>{#each SOLO_GAMES as game, suit (game)}{@render choice(game, SUITS[suit], suit)}{/each}</div>
  <div class="wenz">
    <button class:faint={!may(WENZ_GAME)} aria-disabled={!may(WENZ_GAME) || undefined} aria-pressed={picked === WENZ_GAME} onclick={pick(WENZ_GAME)}>{WENZ}{@render mark(flags[WENZ_GAME])}</button>
    <button class:faint={!mayTout} role="switch" aria-checked={(tout || direct && mustTout) && mayTout} aria-disabled={!mayTout || mustTout || undefined} onclick={switchTout}>{TOUT}{@render mark(forTout)}</button>
  </div>
  <h2>{RUFSPIEL}</h2>
  <div class="sauen" role="group" aria-label={RUFSPIEL}>{#each SAUEN as words, game (game)}{@render choice(game, words, SUIT_OF_SAU[game])}{/each}</div>
</div>

<style>
  .naming { --row: 56px; --middle: 48px; --sau: 64px; --sign: calc(30px - var(--flags) * .2); --under-flag: calc(2px + var(--flags) * .3); --size-name: min(.9375rem, 4.1vw); --size-game: var(--size-button); position: absolute; z-index: 2; bottom: 2px; left: 50%; display: grid; gap: 8px; width: min(100cqw - 2 * var(--side), 520px); max-height: calc(100cqh - 2px);
    margin-left: calc(min(100cqw - 2 * var(--side), 520px) / -2); padding: 8px; overflow: auto; border: 1px solid var(--gold); border-radius: 14px; background: var(--felt-deep); box-shadow: 0 4px 18px #0005; }
  @media (min-width: 360px) {
    .naming { --row: 60px; --middle: 52px; --sau: 72px; --sign: calc(32px - var(--flags) * .2); }
  }
  @media (min-width: 761px) and (min-height: 501px) {
    .naming { --size-name: min(1rem, max(14px, 2.4vh)); }
  }
  /* Half of a flag stands above its button and half lies on it: headings, signs and words keep clear of it. */
  h2 { margin: 0 2px calc(min(var(--flags) * .4, 5px) - 6px); color: var(--gold-words); font-size: var(--size-small); font-weight: 700; line-height: 16px; }
  .solo, .wenz, .sauen { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
  button { position: relative; display: grid; align-content: center; justify-items: center; gap: 1px; min-width: 0; min-height: var(--row); padding: var(--under-flag) 2px 2px; border: 1px solid var(--edge); border-radius: 11px; background: var(--button);
    font-size: var(--size-name); font-weight: 700; line-height: 1.2; white-space: nowrap; }
  /* The row above is only 8 away. */
  .wenz { --above: 7px; }
  /* No wider than its button, in large text and on a narrow phone too. */
  .naming :global(.flag) { padding-inline: 3px; font-size: min(var(--size-flag), 3.9vw); }
  .wenz button { min-height: var(--middle); font-size: var(--size-game); }
  .sauen button { min-height: var(--sau); }
  i { width: var(--sign); height: var(--sign); }
  .sauen i { width: calc(var(--sign) + 4px); height: calc(var(--sign) + 4px); }
  button:is([aria-pressed='true'], [aria-checked='true']) { border: 2px solid var(--gold-words); background: var(--words); color: var(--ink); }
  .faint { border-color: var(--edge-quiet); color: var(--faint); cursor: default; }
  .faint i { opacity: .4; }

  /* Where the page is enlarged as well, the hand has taken so much for the flags that the rows come closer together. */
  @media (min-height: 501px) {
    @container table (max-height: 268px) { .naming { --row: 54px; --middle: 46px; --sau: 62px; --sign: calc(26px - var(--flags) * .2); } }
  }
  @media (orientation: portrait) {
    @container table (max-height: 240px) { .naming { --row: 48px; --middle: 44px; --sau: 52px; --sign: 25px; padding: 6px; } }
    @container table (max-height: 236px) { .naming { --sign: 19px; } }
  }

  /* On its side there are two rows, the Wenz at the end of the first and the Tout at the end of the second. A flag lies within its button there, in place of
     the sign, for which there is no room beside it. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .naming { --row: 46px; --middle: 46px; --sau: 46px; --sign: 22px; --under-flag: 2px; --size-name: min(var(--size-small), 3.7cqw); --size-game: var(--size-small); grid-template-columns: repeat(20, 1fr); gap: 6px; }
    button:has(:global(.flag)) { padding-top: calc(var(--flags) + 2px); }
    button:has(:global(.flag)) i { display: none; }
    h2 { display: none; }
    .solo, .wenz, .sauen { display: contents; }
    .solo button { grid-row: 1; grid-column: span 4; }
    .wenz button { grid-row: 1; grid-column: span 4; }
    .wenz button + button { grid-row: 2; grid-column: 16 / -1; }
    .sauen button { grid-row: 2; grid-column: span 5; }
    .sauen i { width: var(--sign); height: var(--sign); }
    /* Beside the four at the real table there is less width: the Tout has as much as a finger needs, and the longest name the rest. */
    @container table (max-width: 340px) {
      .naming { display: flex; flex-wrap: wrap; width: 100cqw; margin-left: -50cqw; padding: 7px; }
      .solo button, .wenz button { flex: 1 1 calc(20% - 4.8px); order: 1; }
      .wenz button { order: 2; }
      .sauen button { flex: 1 1 calc((100% - 63px) / 3); order: 3; }
      .wenz button + button { flex: 0 0 44px; order: 4; }
    }
    @container table (max-height: 116px) { .naming { --row: 44px; --middle: 44px; --sau: 44px; --sign: 18px; padding: 7px; } }
  }
</style>
