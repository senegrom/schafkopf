<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { cycleDialogFocus } from './dialog-focus.js';
  import { onePress } from './press.js';

  // What comes over the table: from below on a phone, in the middle of a wide screen, over everything on a phone on its side. The game waits
  // meanwhile. The buttons stay in sight whatever the rest needs. A sheet without `onclose`, such as the bill, is only left by its buttons.
  // `tall` is for one that needs all the room under the bar, and `lists` for one with a list that gives way and scrolls, while all else stays in sight.
  // `whole` is for one that takes the place of the table, the bar's too. Its `aside` has the room that the rest leaves: below that, and in a low window that is
  // wider than high at its side.
  let { title, tall = false, lists = false, whole = false, onclose = null, children, aside = undefined, buttons }:
    { title: string; tall?: boolean; lists?: boolean; whole?: boolean; onclose?: (() => void) | null; children: Snippet; aside?: Snippet; buttons: Snippet } = $props();

  let sheet: HTMLDialogElement;
  // The sheet itself takes the focus, so its title is read and no button looks chosen.
  onMount(() => {
    sheet.showModal();
    sheet.focus({ preventScroll: true });
    return () => sheet.close();
  });
  // A browser may close a dialog although the page said no to it, as Chrome does at a second Escape. The word that it is closed comes late: a
  // sheet that the page has taken away by then says nothing.
  const closed = () => { if (!sheet?.isConnected) return; if (onclose) onclose(); else sheet.showModal(); };
  // The second half of a double tap on what opened the sheet lands beside it, and does not close it again.
  const beside = onePress((event: MouseEvent) => { if (event.target === sheet) onclose?.(); });
</script>

<!-- A press beside the sheet closes it; for the keyboard Escape does. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog class:tall class:whole tabindex="-1" aria-label={title} bind:this={sheet} onkeydown={cycleDialogFocus} oncancel={event => { event.preventDefault(); onclose?.(); }} onclose={closed} onclick={beside}>
  <div class="sheet">
    <div class="content" class:lists>{@render children()}</div>
    {#if aside}<div class="aside">{@render aside()}</div>{/if}
    <div class="buttons">{@render buttons()}</div>
  </div>
</dialog>

<style>
  dialog { inset: auto 0 0; width: min(100vw, 460px); max-width: none; font-size: min(1rem, 9vw); max-height: calc(var(--high) - env(safe-area-inset-top, 0px) - 8px); margin: 0 auto; padding: 0; overflow: visible; border: 0; background: none; color: inherit;
    animation: rise .22s cubic-bezier(.2, .8, .2, 1); }
  dialog::backdrop { background: #0a1a1299; animation: dim .22s ease-out; }
  .sheet { display: flex; flex-direction: column; max-height: inherit; padding-bottom: env(safe-area-inset-bottom, 0px); border: 1px solid var(--gold); border-bottom: 0; border-radius: 18px 18px 0 0; background: var(--sheet); box-shadow: 0 -8px 40px #0006; }
  /* What scrolls as a whole has the shadow only below: covers above would lie over the round corners of the sheet. */
  .content { flex: 1 1 auto; min-height: 0; padding: 14px 16px 4px; overflow: auto; overscroll-behavior: contain;
    background: linear-gradient(transparent, var(--sheet) 60%) bottom / 100% 28px no-repeat local, linear-gradient(transparent, #000b) 50% calc(100% - 1px) / calc(100% - 4px) 12px no-repeat; }
  .lists { display: flex; flex-direction: column; }
  .lists > :global(*) { flex: none; }
  .lists > :global(.list) { flex: 0 1 auto; }
  /* Where the list goes on beyond its edge a shadow lies there: under covers that move with the list, so that they are over it at either end. It keeps a
     point away from the edge, as a list may be a part of one longer than its box. */
  .lists > :global(.list), .aside { overflow: auto; overscroll-behavior: contain; background: linear-gradient(var(--sheet) 40%, transparent) top / 100% 28px, linear-gradient(transparent, var(--sheet) 60%) bottom / 100% 28px,
    linear-gradient(#000b, transparent) 0 1px / 100% 12px, linear-gradient(transparent, #000b) 0 calc(100% - 1px) / 100% 12px; background-repeat: no-repeat; background-attachment: local, local, scroll, scroll; }
  .buttons { flex: none; display: flex; gap: 10px; padding: 8px 16px 14px; }
  .buttons > :global(*) { flex: 1; }
  .tall { width: min(100vw, 560px); }
  .tall .sheet { height: calc(var(--high) - max(44px, var(--size-bar) * 2.4) - env(safe-area-inset-top, 0px)); border: 0; border-radius: 0; }
  .tall .content { padding: 0 8px; }
  @media (min-width: 360px) { dialog { font-size: min(1.0625rem, 9vw); } }
  @media (min-width: 761px) and (min-height: 501px) {
    dialog:not(.tall, .whole) { inset: 0; width: min(100vw, 520px); height: fit-content; margin: auto; font-size: 1.125rem; }
    dialog:not(.tall, .whole) .sheet { border-bottom: 1px solid var(--gold); border-radius: 18px; }
    .tall .sheet { height: calc(var(--high) - max(48px, var(--size-bar) * 2.4)); }
  }
  @media (max-height: 500.98px) and (orientation: landscape) {
    dialog, .tall { width: 100vw; max-height: none; font-size: 1rem; }
    .sheet, .tall .sheet { flex-direction: row; height: var(--high); max-height: none; padding: 0 env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px); border: 0; border-radius: 0; }
    .content, .tall .content { flex: 1; min-width: 0; padding: 8px 14px; }
    .buttons { flex-direction: column; justify-content: end; width: calc(var(--buttons) + 16px); padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); gap: 6px; }
    .buttons > :global(*) { flex: none; }
  }
  /* In a low window the whole sheet scrolls. */
  @media (max-height: 500.98px) { .lists > :global(.list) { flex: none; overflow: visible; background: none; } }

  .whole { --across: min(var(--wide), .82 * var(--high)); inset: 0; width: 100vw; max-height: none; }
  .whole .sheet { height: var(--high); max-height: none; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); border: 0; border-radius: 0; box-shadow: none; }
  .whole .sheet > * { width: min(100%, var(--across)); margin-inline: auto; }
  .whole .content { flex: 0 1 auto; padding: 0 8px; }
  /* Its edge may lie on a broken point, where the covers would not reach all of a shadow as wide as they are. */
  .aside { flex: 1 0 4.4em; min-height: 0; padding: 3px 8px 0; background-size: 100% 28px, 100% 28px, calc(100% - 4px) 12px, calc(100% - 4px) 12px; background-position-x: 0, 0, 50%, 50%; }
  .whole .buttons { flex-wrap: wrap; gap: 8px; padding: 6px 8px 8px; }
  @media (min-width: 761px) and (min-height: 501px) { .whole { font-size: 1.125rem; } }
  @media (max-height: 600px) and (orientation: landscape) {
    .whole { --aside: min(38.5vw, 320px); --across: calc(min(var(--wide), 1000px) - var(--aside)); font-size: min(1rem, 4vw, max(.875rem, 5.2vh)); }
    .whole .sheet { display: grid; grid-template: minmax(0, 1fr) auto / var(--across) var(--aside); justify-content: center; padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); }
    .whole .sheet > * { width: auto; margin-inline: 0; }
    .whole .content { grid-area: 1 / 1 / 3 / 2; padding: 0 8px; }
    .aside { padding-top: 8px; }
    .whole .buttons { flex-direction: row; width: auto; }
  }

  @keyframes rise { from { transform: translateY(48px); opacity: 0; } }
  @keyframes dim { from { opacity: 0; } }
</style>
