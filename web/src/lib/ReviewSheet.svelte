<script lang="ts">
  import type { Own, Past } from './types';
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import Flag from './Flag.svelte';
  import Others from './Others.svelte';
  import Sheet from './Sheet.svelte';
  import Strip from './Strip.svelte';
  import Words from './Words.svelte';
  import { Sign } from './faces.js';
  import { heardBack } from './heard.js';
  import { cameTooSoon } from './press.js';
  import { BACK, cardName, LAY, STEPS, YOUR_CARDS } from './words.de.js';

  // A deal that is over, once more, with all hands open: what was played, and how often you did what the KI would have done; the strip of your decisions; and
  // of the one on show the other three, your cards as they lay then, and what there is to be said of it. Every row has its place at every step. A card of yours
  // that might have gone can be asked about in place of the one you played, which stays lifted.
  let { past, onlook, ongo, onask, onload, onclose }:
    { past: Past; onlook: (step: number) => void; ongo: (by: -1 | 1) => void; onask: (card: number | null) => void; onload: () => void; onclose: () => void } = $props();

  const spoken = ({ card, played, flag }: Own) => [cardName(card, past.trumps.includes(card)), played ? LAY.yours : '', flag?.spoken].filter(Boolean).join(', ');
  /** A second press on a card asks about the one that was played again. */
  const ask = ({ card, open, played, asked }: Own) => { if (open) onask(played || asked ? null : card); };

  // Whoever taps twice on what opens the review has not gone a step yet.
  const since = performance.now();
  const go = (by: -1 | 1, isOpen: boolean) => (event: MouseEvent) => { if (isOpen && !cameTooSoon(event, since)) ongo(by); };
  const BY: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1 };
  function key(event: KeyboardEvent) {
    const by = BY[event.key];
    if (!by || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (by < 0 ? past.earlier : past.later) ongo(by);
  }

  // The step that is looked at is told, and what comes to be known of it. A line has to be there before its words are heard.
  let told = $state(''), before: Past | null = null;
  $effect(() => {
    const words = heardBack(before, past, document.activeElement?.getAttribute('role') === 'slider');
    before = past;
    if (words) told = words;
  });
</script>

<svelte:window onkeydown={key} />

<Sheet title={past.title} whole {onclose}>
  <div class="past">
    <h2>{past.played}{#if past.stake}{' '}<strong>{past.stake}</strong>{/if}</h2>
    <p class="count">{past.count}</p>
    <div class="steps">{#if past.columns.length}<Strip columns={past.columns} at={past.at} spoken={past.spoken} {onlook} />{/if}</div>
    <p class="had"><span>{past.had}</span> <span>{past.took}</span></p>
    <div class="others"><Others others={past.others} trumps={past.trumps} /></div>
    <div class="yours" role="group" aria-label={YOUR_CARDS}>
      {#each past.hand as own, nth (own.card)}
        {@const { card, open, closed, played, asked, flag } = own}
        <button class:split={nth === past.gap && nth > 0} class:played tabindex={open ? 0 : -1} aria-disabled={!open || undefined} aria-pressed={open ? asked : undefined} aria-label={spoken(own)} onclick={() => ask(own)}>
          <span class="own"><Card number={card} trump={past.trumps.includes(card)} veiled={closed} ring={asked ? 'lifted' : null} />{#if flag}<Flag {flag} place="card" />{/if}</span>
        </button>
      {/each}
    </div>
  </div>
  {#snippet aside()}
    {#if past.answers.length}
      <ul>
        {#each past.answers as { move, words, short, suit, said, flag } (move)}
          <li class:chosen={said}>
            <span class="visually-hidden">{words}{said ? `, ${LAY.said}` : ''}</span>
            <span class="answer" aria-hidden="true">{#if suit !== null}<i><Sign {suit} /></i>{/if}<span><Words words={short} /></span></span>
            {#if flag}<Flag {flag} place="button" />{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#each past.says as { about, words, known }, nth (nth)}<p class="says" class:waits={!known}>{#if about}<strong>{about}</strong>{' '}{/if}<Words {words} /></p>{/each}
    <p class="visually-hidden" role="status">{told}</p>
  {/snippet}
  {#snippet buttons()}
    <div class="back"><Button words={BACK} onpress={onclose} /></div>
    {#if past.loads}<div class="loads"><Button words={past.loads} onpress={onload} /></div>{/if}
    <div class="step first"><Button words={STEPS.back} way="back" faint={!past.earlier} onpress={go(-1, past.earlier)} /></div>
    <div class="step"><Button words={STEPS.on} way="on" faint={!past.later} onpress={go(1, past.later)} /></div>
  {/snippet}
</Sheet>

<style>
  /* The rows of the others are as high as the window lets them be, with all that can be said still under them, and their cards as wide as eight have room for. */
  .past { --inner: calc(min(100vw, var(--across)) - 16px); --row: clamp(50px, (var(--high) - 452px) / 3, 66px); --names: 3.9em; --small: min((var(--row) - 4px) / 1.8, (var(--inner) - var(--names) - 24px) / 8);
    --mine: min(var(--card), (var(--inner) - 7 * var(--gap) - var(--group)) / 8); }
  h2 { padding-top: 4px; overflow: hidden; font-size: var(--size-bar); font-weight: 700; line-height: 1.4; white-space: nowrap; text-overflow: ellipsis; }
  h2 strong { color: var(--gold-words); }
  .count { font-size: var(--size-small); line-height: 1.35; }
  .steps { min-height: 44px; margin-block: 2px; }
  .had { display: flex; justify-content: space-between; gap: 8px; min-height: 1.5em; font-size: min(.9375em, 4.3vw); line-height: 1.5; white-space: nowrap; }
  .others { min-height: calc(3 * (var(--small) * 1.8 + 4px)); }
  /* Yours are as large as at the table, with room above them for a flag over the lifted one. */
  .yours { display: flex; justify-content: center; height: calc(var(--flag) + var(--lift) + 3px + var(--mine) * 1.8 + 4px); margin-inline: calc(var(--side) - var(--gap) / 2 - 8px); padding-top: calc(var(--flag) + var(--lift) + 3px); }
  button { flex: 0 1 calc(var(--mine) * 1.4); min-width: 0; height: calc(var(--mine) * 1.8); cursor: default; }
  button[aria-pressed] { cursor: pointer; }
  button:focus-visible { outline: none; }
  button:focus-visible .own { outline: 3px solid var(--blue); outline-offset: 2px; border-radius: calc(var(--mine) * .11); }
  .own { position: relative; display: block; width: var(--mine); margin-inline: auto; transition: transform .12s ease-out; }
  .played .own { transform: translateY(calc(-1 * var(--lift))); }
  .own > :global(.over) { bottom: calc(100% + 3px); }
  .split { margin-left: var(--group); }

  /* An answer is no button, for nothing comes of a press on it. Yours has the ring of the card that you played. */
  ul { --under-flag: calc(var(--flag) / 2 + 2px); display: flex; justify-content: center; gap: 8px; margin: var(--under-flag) 3px 8px; font-size: min(.9375em, 4.4vw); }
  li { position: relative; flex: 0 1 auto; min-width: 4.5em; padding: var(--under-flag) 10px 6px; border-radius: 9px; background: var(--felt-deep); font-weight: 700; line-height: 1.2; text-align: center; }
  .chosen { box-shadow: 0 0 0 3px var(--blue); }
  .answer { display: flex; align-items: center; justify-content: center; gap: .35em; }
  i { flex: none; width: 1.4em; height: 1.4em; }
  .says { padding-bottom: 2px; line-height: 1.3; }
  .waits { color: var(--faint); }

  div.back { flex: 0 0 96px; }
  div.loads { --size-button: min(.9375rem, 4.6vw); --button-inner: 3px; flex: 1 1 0; min-width: 0; }
  div.step { flex: 0 0 64px; }
  div.first { margin-left: auto; }
  @media (max-width: 359.98px) {
    div.back { flex-basis: 80px; }
    div.step { flex-basis: 52px; }
  }
  /* In a low window the cards are those of the smallest phone. */
  @media (max-height: 599.98px) and (orientation: portrait) { .past { --mine: min(var(--card), 36.6px); } }
  @media (min-width: 761px) and (min-height: 501px) {
    .past { --row: clamp(50px, (var(--high) - 500px) / 3, 100px); }
    button { flex-basis: calc(var(--mine) + var(--gap)); }
  }
  /* On its side, where the sentences stand beside the cards, the height alone is scarce: all four rows are as high as each other. */
  @media (max-height: 600px) and (orientation: landscape) {
    .past { --inner: calc(var(--across) - 16px); --small: min((var(--high) - 156px) / 7.2, (var(--inner) - var(--names) - 24px) / 8); --mine: var(--small); }
    .steps { margin-block: 0; }
    div.back, div.step { flex: 1 1 0; }
    div.loads { flex: 1 0 100%; order: -1; }
  }
  @media (max-height: 300px) and (orientation: landscape) {
    .past { --lift: 6px; --small: min((var(--high) - 98px) / 7.2, (var(--inner) - var(--names) - 24px) / 8); }
    h2 { padding-top: 2px; }
    .steps { min-height: 40px; }
    .yours { height: calc(var(--flag) + var(--lift) + 2px + var(--mine) * 1.8 + 2px); padding-top: calc(var(--flag) + var(--lift) + 2px); }
    .count, .had { display: none; }
  }
</style>
