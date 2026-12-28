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
  import { cameTooSoon, onePress } from './press.js';
  import { BACK, cardName, LAY, STEPS, YOUR_CARDS } from './words.de.js';

  // A deal that is over, once more, with all hands open: what was played, and how often you did what the KI would have done; the strip of your decisions; and
  // of the one on show the other three, your cards as they lay then, and what there is to be said of it. Every row has its place at every step. A card of yours
  // that might have gone can be asked about in place of the one you played, which stays lifted.
  let { past, onlook, ongo, onask, onload, onclose }:
    { past: Past; onlook: (step: number) => void; ongo: (by: -1 | 1) => void; onask: (card: number | null) => void; onload: () => void; onclose: () => void } = $props();

  const spoken = ({ card, played, flag }: Own) => [cardName(card, past.trumps.includes(card)), played ? LAY.yours : '', flag?.spoken].filter(Boolean).join(', ');
  /** Another press on the same card asks about the one that was played again, but not the second half of a double tap. */
  const ask = ({ card, open, played, asked }: Own) => onePress(() => { if (open) onask(played || asked ? null : card); });

  // Whoever taps twice on what opens the review has not gone a step yet.
  const since = performance.now();
  const go = (by: -1 | 1, isOpen: boolean) => (event: MouseEvent) => { if (isOpen && !cameTooSoon(event, since)) ongo(by); };
  /** That button goes as soon as it has done its work, and would take the focus with it. */
  const load = (event: MouseEvent) => { if (cameTooSoon(event, since)) return; (event.currentTarget as HTMLElement).closest('dialog')?.focus({ preventScroll: true }); onload(); };
  const BY: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1 };
  function key(event: KeyboardEvent) {
    const by = BY[event.key];
    if (!by || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (by < 0 ? past.earlier : past.later) ongo(by);
  }

  // At another step, or with another card, its sentences are read from the first one, however far the last ones were scrolled.
  const sentences: HTMLElement[] = $state([]);
  let shown = $derived(`${past.at} ${past.hand.findIndex(({ asked }) => asked)}`);
  $effect(() => { if (shown) sentences[0]?.parentElement?.scrollTo(0, 0); });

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
    <p class="visually-hidden" role="status">{told}</p>
    <h2>{past.played}{#if past.stake}{' '}<strong>{past.stake}</strong>{/if}</h2>
    <p class="count">{past.count}</p>
    <div class="steps">{#if past.columns.length}<Strip columns={past.columns} at={past.at} spoken={past.spoken} {onlook} />{/if}</div>
    <p class="had"><span>{past.had}</span> <span>{past.took}</span></p>
    <div class="others"><Others others={past.others} trumps={past.trumps} /></div>
    <div class="yours" role="group" aria-label={YOUR_CARDS}>
      {#each past.hand as own, nth (own.card)}
        {@const { card, open, closed, played, asked, flag } = own}
        <button class:split={nth === past.gap && nth > 0} class:played tabindex={open ? 0 : -1} aria-disabled={!open || undefined} aria-pressed={open ? asked : undefined} aria-label={spoken(own)} onclick={ask(own)}>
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
    {#each past.says as { about, words, known }, nth (nth)}<p class="says" class:waits={!known} bind:this={sentences[nth]}>{#if about}<strong>{about}</strong>{' '}{/if}<Words {words} /></p>{/each}
  {/snippet}
  {#snippet buttons()}
    <div class="back"><Button words={BACK} onpress={onclose} /></div>
    {#if past.loads}<div class="loads"><Button words={past.loads} onpress={load} /></div>{/if}
    <div class="step first"><Button words={STEPS.back} way="back" faint={!past.earlier} onpress={go(-1, past.earlier)} /></div>
    <div class="step"><Button words={STEPS.on} way="on" faint={!past.later} onpress={go(1, past.later)} /></div>
  {/snippet}
</Sheet>

<style>
  /* The cards of the others are as large as the height lets them be with all that can be said still under them (`--row`), and no wider than eight of them have
     room beside a name. Where the browser can round, everything down to them has whole points: on a broken one a veil lies beside its card, not over it. */
  .past { --inner: calc(min(100vw, var(--across)) - 16px); --size-names: min(1rem, 5.2vw); --names: calc(4.1 * var(--size-names)); --row: clamp(50px, (var(--high) - 415px) / 3, 66px);
    --fits: min((var(--row) - 4px) / 1.8, (var(--inner) - var(--names) - 24px) / 8); --small: var(--fits); --line: calc(var(--small) * 1.8 + 4px); --mine: min(var(--card), (var(--inner) - 7 * var(--gap) - var(--group)) / 8);
    --size-flag: min(.6875rem, .36 * var(--mine)); --lift: 10px; }
  h2 { padding-top: 3px; overflow: hidden; font-size: var(--size-bar); font-weight: 700; line-height: 1.35; white-space: nowrap; text-overflow: ellipsis; }
  h2 strong { color: var(--gold-words); }
  .count { font-size: var(--size-small); line-height: 1.3; }
  .steps { min-height: 44px; }
  .had { display: flex; justify-content: space-between; gap: 8px; min-height: 1.4em; font-size: min(.9375em, 4.3vw); line-height: 1.4; white-space: nowrap; }
  .others { min-height: calc(3 * var(--line)); font-size: var(--size-names); }
  /* Yours are as large as at the table, with room above them for a flag over the lifted one. */
  .yours { display: flex; justify-content: center; height: calc(var(--flag) + var(--lift) + 3px + var(--mine) * 1.8 + 3px); margin-inline: calc(var(--side) - var(--gap) / 2 - 8px); padding-top: calc(var(--flag) + var(--lift) + 3px); }
  button { flex: 0 1 calc(var(--mine) * 1.4); min-width: 0; height: calc(var(--mine) * 1.8); cursor: default; }
  button[aria-pressed] { cursor: pointer; }
  button:focus-visible { outline: none; }
  button:focus-visible .own { outline: 3px solid var(--blue); outline-offset: 2px; border-radius: calc(var(--mine) * .11); }
  .own { position: relative; display: block; width: var(--mine); margin-inline: auto; transition: transform .12s ease-out; }
  .played .own { transform: translateY(calc(-1 * var(--lift))); }
  .own > :global(.over) { bottom: calc(100% + 3px); }
  .split { margin-left: var(--group); }

  /* An answer is no button, for nothing comes of a press on it. Yours has the ring of the card that you played. */
  ul { --flag: calc(1.35 * var(--size-flag)); display: flex; justify-content: center; gap: 8px; margin: calc(var(--flag) / 2 + 2px) 3px 8px; font-size: min(.9375em, 4.4vw); }
  li { position: relative; flex: 0 1 auto; align-content: center; min-width: 4.5em; padding: calc(var(--flag) / 2 + 2px) 10px 6px; border-radius: 9px; background: var(--felt-deep); font-weight: 700; line-height: 1.2; text-align: center; }
  .chosen { box-shadow: 0 0 0 3px var(--blue); }
  /* There is room for a flag over the edge on a phone on its side too, as nothing stands above. */
  li > :global(.edge) { top: calc(var(--flag) / -2 - 1.5px); }
  .answer { display: flex; align-items: center; justify-content: center; gap: .35em; }
  i { flex: none; width: 1.4em; height: 1.4em; }
  .says { padding-bottom: 3px; font-size: min(.9375rem, 1em); line-height: 1.3; }
  .waits { color: var(--faint); }

  /* These three stay where they are, whether the KI has to be brought or not. */
  div.back { flex: 0 0 80px; }
  div.loads { --size-button: min(.9375rem, 4.6vw); --button-inner: 3px; flex: 1 1 0; min-width: 0; }
  div.step { flex: 0 0 52px; }
  div.first { margin-left: auto; }
  @media (min-width: 360px) {
    div.back { flex-basis: 96px; }
    div.step { flex-basis: 64px; }
  }
  @media (max-width: 319.98px) { div.loads { flex: 1 0 100%; order: -1; } }
  @media (min-width: 360px) { .past { --size-flag: min(.75rem, .36 * var(--mine)); } }
  @media (min-width: 360px) and (min-height: 600px) {
    .past { --size-names: min(1.0625rem, 4.9vw); --row: clamp(50px, (var(--high) - 454px) / 3, 66px); }
    .says { font-size: 1em; }
  }
  /* In a low window everything is as on the smallest phone, however wide it is. */
  @media (max-height: 599.98px) and (orientation: portrait) {
    .past { --mine: min(var(--card), 36.6px); }
    .says { padding-bottom: 1px; line-height: 1.28; }
    div { --button-high: 48px; }
  }
  @media (min-width: 761px) and (min-height: 501px) {
    .past { --size-names: 1.125rem; --row: clamp(50px, (var(--high) - 500px) / 3, 100px); --size-flag: min(.875rem, max(13px, 2vh), .36 * var(--mine)); --lift: 12px; }
    button { flex-basis: calc(var(--mine) + var(--gap)); }
    .says { font-size: 1em; }
    div.loads { --size-button: min(1.125rem, max(16px, 2.6vh)); }
  }
  /* On its side, where the sentences stand beside the cards, the height alone is scarce. All four rows are as high as each other and begin at one line, and the
     flags, which need more than such a card is wide, go a little beyond it. "99 %" is up to 2.7 times as wide as its letters are high. */
  @media (max-height: 600px) and (orientation: landscape) {
    .past { --size-flag: min(.75rem, 2.2vw, .366 * (var(--mine) + 7px)); --flag: calc(1.2 * var(--size-flag)); --inner: calc(var(--across) - 16px); --size-names: min(1rem, 2.8vw, max(.875rem, 5.2vh)); --fits: min((var(--high) - 148px) / 7.2, (var(--inner) - var(--names) - 24px) / 8); --mine: var(--small); --lift: 8px; }
    .yours { justify-content: start; margin-inline: 0; padding-left: calc(var(--names) - .2 * var(--mine)); }
    button { flex-basis: calc(var(--mine) * 1.4); }
    .own > :global(.over) { inset-inline: -3.5px; }
    .says { font-size: 1em; }
    div.back, div.step { flex: 1 1 0; }
    div.loads { flex: 1 0 100%; order: -1; }
  }
  @media (max-height: 300px) and (orientation: landscape) {
    .past { --lift: 6px; --fits: min((var(--high) - 99px) / 7.2, (var(--inner) - var(--names) - 24px) / 8); }
    h2 { padding-top: 2px; }
    .steps { min-height: 40px; }
    .count, .had { display: none; }
  }
  @supports (width: round(1px, 1px)) {
    .past { --small: round(down, var(--fits), 1px); --names: round(up, 4.1 * var(--size-names), 1px); --line: round(up, var(--small) * 1.8 + 4px, 1px); }
    h2 { line-height: round(1.35em, 1px); }
    .count { line-height: round(1.3em, 1px); }
    .had { min-height: round(1.4em, 1px); line-height: round(1.4em, 1px); }
  }
</style>
