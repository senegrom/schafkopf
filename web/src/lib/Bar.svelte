<script lang="ts">
  import { HELP, LEAVE, MENU, SAID, STAKE } from './words.de.js';

  // What is played, in one sentence. A press on it tells all that was said, once something was (`opens`), and the menu has a dot while a new version of
  // the page waits, and a word under it while some help is on. On a phone on its side the bar holds the line too, which else stands over the hand. At the real
  // table the menu is another one and has a name of its own, and a cross beside it leads back to this one. At the side table there is that cross alone, which says what it ends (`leave`), and may have a word
  // under it as well (`word`). `long`: the line is one that needs smaller letters.
  let { text, stake = '', line = '', long = false, dot = false, help = false, opens = false, menu = MENU(dot, help), leave = LEAVE, word = '', onsaid, onmenu, onleave }:
    { text: string; stake?: string; line?: string; long?: boolean; dot?: boolean; help?: boolean; opens?: boolean; menu?: string; leave?: string; word?: string; onsaid: () => void; onmenu?: () => void; onleave?: () => void } = $props();
</script>

<header class:leaves={onmenu && onleave}>
  <button class="said" aria-haspopup={opens ? 'dialog' : undefined} onclick={onsaid}><span class="text">{text}</span>{#if stake}{' '}<strong aria-label={STAKE(stake)}>{stake}</strong>{/if}
    {#if opens}<span class="visually-hidden">, {SAID}</span><svg class="opens" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 4L6 8.5L10.5 4" /></svg>{/if}</button>
  <p class:long>{line}</p>
  {#if onmenu}<button class="menu" class:help aria-label={menu} onclick={onmenu}><svg viewBox={help ? '0 3 24 18' : '0 0 24 24'} aria-hidden="true"><path d="M3 6H21M3 12H21M3 18H21" /></svg>{#if help}<span>{HELP}</span>{/if}{#if dot}<i></i>{/if}</button>{/if}
  {#if onleave}<button class="menu" class:help={word} aria-label={leave} onclick={onleave}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" /></svg>{#if word}<span class="word" aria-hidden="true">{word}</span>{/if}</button>{/if}
</header>

<style>
  header { display: grid; grid-template-columns: minmax(0, 1fr) 44px; height: calc(max(44px, var(--size-bar) * 2.4) + env(safe-area-inset-top, 0px));
    padding: env(safe-area-inset-top, 0px) max(env(safe-area-inset-right, 0px), (100vw - var(--wide)) / 2) 0 max(env(safe-area-inset-left, 0px), (100vw - var(--wide)) / 2);
    background: var(--felt-deep); box-shadow: 0 1px 4px #0003; }
  .leaves { grid-template-columns: minmax(0, 1fr) 44px 44px; }
  .said { display: flex; align-items: center; gap: .3em; min-width: 0; padding-left: 8px; font-size: var(--size-bar); font-weight: 700; text-align: left; white-space: nowrap; }
  .text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  strong { color: var(--gold-words); font-weight: 700; }
  p { display: none; }
  .menu { container-type: inline-size; position: relative; display: grid; place-items: center; }
  svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  /* The word finds room under the strokes in the same button, and they move up for it with their dot. */
  .help { place-content: center; }
  .help svg { height: 18px; }
  .help span { color: var(--gold-words); font-size: min(.75rem, .86 * var(--size-bar), 40cqi); font-weight: 700; line-height: 1.15; }
  .help .word { font-size: min(.75rem, .86 * var(--size-bar), 28cqi); }
  /* On a small phone the longest sentence needs a little of the room around the menu. */
  .opens { flex: none; width: 10px; height: 10px; margin-right: -4px; stroke-linejoin: round; }
  i { position: absolute; top: 9px; right: 6px; width: 11px; height: 11px; border: 2px solid var(--felt-deep); border-radius: 50%; background: var(--gold-words); }
  .help i { top: 2px; }
  @media (max-width: 359.98px) { .leaves .said { font-size: min(1.0625rem, 4.1vw); } }
  @media (min-width: 360px) { .said { padding-left: 12px; } }
  @media (min-width: 761px) and (min-height: 501px) {
    header { height: calc(max(48px, var(--size-bar) * 2.4) + env(safe-area-inset-top, 0px)); }
  }
  @media (max-height: 500.98px) and (orientation: landscape) {
    header { grid-template-columns: minmax(0, 1fr) auto 44px; column-gap: 8px; }
    .leaves { grid-template-columns: minmax(0, 1fr) auto 44px 44px; }
    p { display: block; align-self: center; font-size: var(--size-bar); font-weight: 700; white-space: nowrap; }
    .long { font-size: min(var(--size-bar), 2vw); }
  }
</style>
