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
  import { ASK, BACK, cardName, FROM_HERE, GUIDE, LAY, NAMES, STEPS, YOUR_CARDS } from './words.de.js';

  // A deal that is over, once more, with all hands open: what was played, and what your cards have cost; the strip of your decisions; and
  // of the one on show the other three, your cards as they lay then, and what there is to be said of it. Every row has its place at every step. A card of yours
  // that might have gone can be asked about in place of the one you played, which stays lifted, as does your own lead at a word that came after it. Among the sentences
  // stands the button that brings the KI, and at the foot the one for what the marks mean, which then lie over all this (`covered`).
  // At the real table the four have other names (`four`). Where there is an `onagain`, the button for that plays on from this step.
  let { past, covered = false, four = NAMES, onlook, ongo, onask, onbring, onstop, onexplain, onagain, onclose }:
    { past: Past; covered?: boolean; four?: string[]; onlook: (step: number) => void; ongo: (by: -1 | 1) => void; onask: (card: number | null) => void; onbring: () => void; onstop: () => void; onexplain: () => void; onagain?: () => void; onclose: () => void } = $props();

  const spoken = ({ card, played, lies, flag }: Own) => [cardName(card, past.trumps.includes(card)), lies ? LAY.led : played ? LAY.yours : '', flag?.spoken].filter(Boolean).join(', ');
  /** Another press on the same card asks about the one that was played again, but not the second half of a double tap. */
  const ask = ({ card, open, played, asked }: Own) => onePress(() => { if (open) onask(played || asked ? null : card); });

  // Whoever taps twice on what opens the review has not gone a step yet.
  const since = performance.now();
  const go = (by: -1 | 1, isOpen: boolean) => (event: MouseEvent) => { if (isOpen && !cameTooSoon(event, since)) ongo(by); };
  /** What costs a download, or lays something over all this, waits longer for a press that is meant for it: somebody may tap there once more until he sees the review. */
  const RESTING = 1600, rested = (act: () => void) => (event: MouseEvent) => { if (event.timeStamp - since >= RESTING) act(); };
  /** That button goes as soon as it has done its work, and would take the focus with it. */
  const press = (does: 'bring' | 'stop') => (event: MouseEvent) => rested(() => { (event.currentTarget as HTMLElement).closest('dialog')?.focus({ preventScroll: true }); (does === 'stop' ? onstop : onbring)(); })(event);
  const BY: Record<string, -1 | 1> = { ArrowLeft: -1, ArrowRight: 1 };
  function key(event: KeyboardEvent) {
    const by = BY[event.key];
    if (!by || covered || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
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
  <div class="past" class:there={four !== NAMES}>
    <p class="visually-hidden" role="status">{told}</p>
    <h2>{past.played}{#if past.stake}{' '}<strong>{past.stake}</strong>{/if}</h2>
    <p class="count">{past.count}</p>
    <div class="steps">{#if past.columns.length}<Strip columns={past.columns} at={past.at} spoken={past.spoken} {onlook} />{/if}</div>
    <p class="had"><span>{past.had}</span> <span>{past.took}</span></p>
    <div class="others"><Others others={past.others} trumps={past.trumps} {four} /></div>
    <div class="yours" role="group" aria-label={YOUR_CARDS}>
      {#each past.hand as own, nth (own.card)}
        {@const { card, open, closed, played, lies, asked, flag } = own}
        <button class:split={nth === past.gap && nth > 0} class:played={played || lies} tabindex={open ? 0 : -1} aria-disabled={!open || undefined} aria-pressed={open ? asked : undefined} aria-label={spoken(own)} onclick={ask(own)}>
          <span class="own"><Card number={card} trump={past.trumps.includes(card)} veiled={closed} ring={asked ? 'lifted' : null} />{#if flag}<Flag {flag} place="card" />{/if}{#if lies}<b aria-hidden="true">1.</b>{/if}</span>
        </button>
      {/each}
    </div>
  </div>
  {#snippet aside()}
    <p class="ended" class:there={four !== NAMES}>{past.ended}</p>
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
    {#each past.says as { about, words, known, more, room, press: button }, nth (nth)}
      {#if button}
        <div class="offer" bind:this={sentences[nth]}>{#if words}<p class="says" class:waits={!known}><Words {words} /></p>{/if}<div class="press"><Button words={button.words} onpress={press(button.does)} /></div></div>
      {:else}<p class="says" class:waits={!known} class:roomy={room} bind:this={sentences[nth]}><span>{#if about}<strong>{about}</strong>{' '}{/if}<Words {words} />{#if more}{' '}<span class="more"><Words words={more.words} /></span>{/if}</span>{#if room}<span class="room" aria-hidden="true"><Words words={room} /></span>{/if}</p>{/if}
    {/each}
  {/snippet}
  {#snippet buttons()}
    <div class="back"><Button words={BACK} onpress={onclose} /></div>
    {#if onagain}{@const again = onagain}<div class="again"><Button words={FROM_HERE} faint={past.at < 0} onpress={rested(() => { if (past.at >= 0) again(); })} /></div>{/if}
    <div class="marks"><Button words={GUIDE} sign={ASK} opens onpress={rested(onexplain)} /></div>
    <div class="step first"><Button words={STEPS.back} way="back" faint={!past.earlier} onpress={go(-1, past.earlier)} /></div>
    <div class="step"><Button words={STEPS.on} way="on" faint={!past.later} onpress={go(1, past.later)} /></div>
  {/snippet}
</Sheet>

<style>
  /* The cards of the others are as large as the height lets them be with all that can be said still under them (`--row`), and no wider than eight of them have
     room beside a name. Where the browser can round, everything down to them has whole points: on a broken one a veil lies beside its card, not over it. */
  .past { --inner: calc(min(100vw, var(--across)) - 16px); --size-names: min(1rem, 5.2vw); --longest: 4.1; --names: calc(var(--longest) * var(--size-names)); --row: clamp(50px, (var(--high) - 415px) / 3, 66px);
    --fits: min((var(--row) - 4px) / 1.8, (var(--inner) - var(--names) - 24px) / 8); --small: var(--fits); --line: calc(var(--small) * 1.8 + 4px); --mine: min(var(--card), (var(--inner) - 7 * var(--gap) - var(--group)) / 8);
    --size-flag: min(.6875rem, .36 * var(--mine)); --lift: 10px; }
  /* "Drüben" with the mark of the first card beside it is longer than any name at the page's own table. */
  .there { --longest: 5.2; }
  h2 { padding-top: 3px; overflow: hidden; font-size: var(--size-head, var(--size-bar)); font-weight: 700; line-height: 1.35; white-space: nowrap; text-overflow: ellipsis; }
  h2 strong { color: var(--gold-words); }
  /* The longest that can stand there, "Spiel 1.128 · gewonnen mit 120 · 1.128 Punkte verschenkt", is some 26 times as wide as its letters are high. */
  .count { font-size: min(var(--size-count, var(--size-small)), var(--inner) / 26.5); line-height: 1.3; white-space: nowrap; }
  .ended { display: none; }
  .steps { min-height: 44px; }
  .had { display: flex; justify-content: space-between; gap: 8px; min-height: 1.4em; font-size: var(--size-had, min(.9375em, 4.3vw)); line-height: 1.4; white-space: nowrap; }
  .others { display: grid; grid-template-columns: minmax(var(--names), max-content) minmax(0, 1fr); min-height: calc(3 * var(--line)); font-size: var(--size-names); }
  /* Yours are as large as at the table, with room above them for a flag over the lifted one. */
  .yours { display: flex; justify-content: center; height: calc(var(--flag) + var(--lift) + 3px + var(--mine) * 1.8 + 3px); margin-inline: calc(var(--side) - var(--gap) / 2 - 8px); padding-top: calc(var(--flag) + var(--lift) + 3px); }
  button { flex: 0 1 calc(var(--mine) * 1.4); min-width: 0; height: calc(var(--mine) * 1.8); cursor: default; }
  button[aria-pressed] { cursor: pointer; }
  button:focus-visible { outline: none; }
  button:focus-visible .own { outline: 3px solid var(--blue); outline-offset: 2px; border-radius: calc(var(--mine) * .11); }
  .own { position: relative; display: block; width: var(--mine); margin-inline: auto; transition: transform .12s ease-out; }
  .played .own { transform: translateY(calc(-1 * var(--lift))); }
  .own > :global(.over) { bottom: calc(100% + 3px); }
  /* Your lead lies on the table already. Its mark is that of the others' rows, as high as a flag, and the line around it takes nothing from it either. */
  b { position: absolute; inset: auto 0 calc(100% + 3px); display: grid; place-content: center; overflow: hidden; width: max-content; height: var(--flag); margin-inline: auto; padding: 0 .4em; border-radius: 4px; box-shadow: 0 0 0 1px var(--gold-words); font-size: var(--size-flag); line-height: 1; }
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
  /* The sentence and the most that may come to stand there lie one over the other, so that it is as high as the higher of them from the start. */
  .roomy { display: grid; }
  .roomy > span { grid-area: 1 / 1; }
  .room { visibility: hidden; }
  .offer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 2px 0 5px; }
  .offer .says { padding: 0; }
  div.press { --button-high: 44px; --size-button: min(.9375rem, 4.6vw, 20px); --button-inner: 14px; max-width: 100%; }

  div.back { flex: 0 1 80px; }
  div.marks { flex: 0 0 44px; }
  div.step { flex: 0 1 52px; min-width: 44px; }
  div.first { margin-left: auto; }
  div.again { flex: 1 1 76px; }
  @media (min-width: 360px) {
    div.back { flex-basis: 96px; }
    div.marks { flex-basis: 52px; }
    div.step { flex-basis: 64px; }
  }
  /* Five buttons in one row: the words have what the three signs leave. */
  :is(div.back, div.again, div.marks, div.step):is(:has(~ .again), .again, .again ~ *) { --button-inner: 1px; --size-button: min(.9375rem, 4.5vw, 17px); }
  div.back:has(~ .again) { flex-basis: 64px; min-width: 44px; }
  .again ~ div.marks { flex-basis: 44px; }
  .again ~ div.step { flex-basis: 44px; }
  @media (min-width: 360px) {
    div.back:has(~ .again) { flex-basis: 76px; }
    .again ~ div.step { flex-basis: 52px; }
  }
  @media (max-width: 359.98px) { :global(.whole .buttons):has(.again) { gap: 5px; } }
  @media (min-width: 360px) { .past { --size-flag: min(.75rem, .36 * var(--mine)); } }
  @media (min-width: 360px) and (min-height: 600px) {
    .past { --size-names: min(1.0625rem, 4.9vw); --row: clamp(50px, (var(--high) - 480px) / 3, 66px); }
    .says { font-size: min(1rem, 1em); }
  }
  /* In a low window everything is as on the smallest phone, however wide it is. */
  @media (max-height: 599.98px) and (orientation: portrait) {
    .past { --mine: min(var(--card), 36.6px); }
    .says { padding-bottom: 1px; line-height: 1.28; }
    div { --button-high: 48px; }
    div.press { --button-high: 44px; }
  }
  @media (min-width: 761px) and (min-height: 501px) {
    .past { --size-strip: min(1rem, var(--inner) / 21); --size-names: 1.125rem; --row: clamp(50px, (var(--high) - 530px) / 3, 100px); --size-flag: min(.875rem, max(13px, 2vh), .36 * var(--mine)); --lift: 12px; }
    button { flex-basis: calc(var(--mine) + var(--gap)); }
    .says { font-size: 1em; }
  }
  /* On its side, where the sentences stand beside the cards, the height alone is scarce. All four rows are as high as each other and begin at one line, and the
     flags, which need more than such a card is wide, go a little beyond it. "99 %" is up to 2.7 times as wide as its letters are high. What stands over them is held by
     the height, whatever size of words is chosen, and the cards have what it leaves (`--over`). */
  @media (max-height: 600px) and (orientation: landscape) {
    .past { --size-flag: min(.75rem, 2.2vw, .366 * (var(--mine) + 7px)); --flag: calc(1.2 * var(--size-flag)); --inner: calc(var(--across) - 16px); --size-names: min(1rem, 2.8vw, max(.875rem, 5.2vh)); --lift: 8px; --mine: var(--small);
      --size-head: min(var(--size-bar), 5.3vh); --size-count: min(var(--size-small), 4.3vh); --size-strip: min(.875rem, 2.4vw, 4.7vh); --size-had: min(.9375rem, 5vh);
      --over: calc(1.35 * var(--size-head) + 1.3 * var(--size-count) + max(44px, 3.1 * var(--size-strip)) + 1.4 * var(--size-had) + 1.2 * min(.75rem, 2.2vw, 5vh) + 35px);
      --fits: min((var(--high) - var(--over)) / 7.2, (var(--inner) - var(--names) - 24px) / 8); }
    .yours { justify-content: start; margin-inline: 0; padding-left: calc(var(--names) - .2 * var(--mine)); }
    button { flex-basis: max(44px, 1.4 * var(--mine)); }
    .own > :global(.over) { inset-inline: -3.5px; }
    /* Beside the cards there is no room for every answer in one row. */
    ul { flex-wrap: wrap; row-gap: calc(var(--flag) / 2 + 8px); }
    .says { font-size: 1em; }
    div.back { flex: 1 1 auto; }
    div.marks, div.step { flex: 0 1 60px; min-width: 44px; }
    /* There two rows of them have room, the words above the signs. */
    :global(.whole .buttons):has(.again) { flex-wrap: wrap; gap: 6px 8px; }
    div.back:has(~ .again) { flex: 1 1 60px; }
    div.again { flex: 1 1 calc(100% - 100px); }
    .again ~ :is(div.marks, div.step) { flex: 1 1 44px; margin-left: 0; }
  }
  @media (max-height: 300px) and (orientation: landscape) {
    .past { --lift: 6px; --size-head: var(--size-bar); --size-strip: min(.875rem, 2.4vw); --fits: min((var(--high) - 99px) / 7.2, (var(--inner) - var(--names) - 24px) / 8); }
    h2 { padding-top: 2px; }
    .steps { min-height: 40px; }
    .count, .had { display: none; }
    /* There is no room for that line, but whoever pages through an evening with real cards still sees which deal it is and how it ended, over the sentences. */
    .ended.there { display: block; padding-bottom: 3px; color: var(--faint); font-size: min(var(--size-small), 1em); line-height: 1.3; }
    /* Eight cards have room for a finger each only over the whole width. */
    .yours { padding-left: 0; }
    :global(dialog):has(.past) :global(.buttons) { gap: 4px; }
    div.back { --button-inner: 2px; }
  }
  @supports (width: round(1px, 1px)) {
    .past { --small: round(down, var(--fits), 1px); --names: round(up, var(--longest) * var(--size-names), 1px); --line: round(up, var(--small) * 1.8 + 4px, 1px); }
    h2 { line-height: round(1.35em, 1px); }
    .count { line-height: round(1.3em, 1px); }
    .had { min-height: round(1.4em, 1px); line-height: round(1.4em, 1px); }
  }
</style>
