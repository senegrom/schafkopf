<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { cycleDialogFocus } from './dialog-focus.js';
  import { onePress } from './press.js';

  // What comes over the table: from below on a phone, in the middle of a wide screen, over everything on a phone on its side. The game waits
  // meanwhile. The buttons stay in sight whatever the rest needs. A sheet without `onclose`, such as the bill, is only left by its buttons.
  // `tall` is for one that needs all the room under the bar, and `lists` for one with a list that gives way and scrolls, while all else stays in sight.
  let { title, tall = false, lists = false, onclose = null, children, buttons }:
    { title: string; tall?: boolean; lists?: boolean; onclose?: (() => void) | null; children: Snippet; buttons: Snippet } = $props();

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
<dialog class:tall tabindex="-1" aria-label={title} bind:this={sheet} onkeydown={cycleDialogFocus} oncancel={event => { event.preventDefault(); onclose?.(); }} onclose={closed} onclick={beside}>
  <div class="sheet">
    <div class="content" class:lists>{@render children()}</div>
    <div class="buttons">{@render buttons()}</div>
  </div>
</dialog>

<style>
  dialog { inset: auto 0 0; width: min(100vw, 460px); max-width: none; font-size: min(1rem, 9vw); max-height: calc(var(--high) - env(safe-area-inset-top, 0px) - 8px); margin: 0 auto; padding: 0; overflow: visible; border: 0; background: none; color: inherit;
    animation: rise .22s cubic-bezier(.2, .8, .2, 1); }
  dialog::backdrop { background: #0a1a1299; animation: dim .22s ease-out; }
  .sheet { display: flex; flex-direction: column; max-height: inherit; padding-bottom: env(safe-area-inset-bottom, 0px); border: 1px solid var(--gold); border-bottom: 0; border-radius: 18px 18px 0 0; background: var(--sheet); box-shadow: 0 -8px 40px #0006; }
  .content { flex: 1 1 auto; min-height: 0; padding: 14px 16px 4px; border-radius: 17px 17px 0 0; }
  .lists { display: flex; flex-direction: column; }
  .lists > :global(*) { flex: none; }
  .lists > :global(.list) { flex: 0 1 auto; }
  /* Where a list, or the whole sheet, goes on beyond its edge a shadow lies there: under covers that move with it, so that they are over it at either end. It
     keeps a point away from the edge, as a list may be a part of one longer than its box. */
  .content, .lists > :global(.list) { overflow: auto; overscroll-behavior: contain; background: linear-gradient(var(--sheet) 40%, transparent) top / 100% 28px, linear-gradient(transparent, var(--sheet) 60%) bottom / 100% 28px,
    linear-gradient(#000b, transparent) 0 1px / 100% 12px, linear-gradient(transparent, #000b) 0 calc(100% - 1px) / 100% 12px; background-repeat: no-repeat; background-attachment: local, local, scroll, scroll; }
  .buttons { flex: none; display: flex; gap: 10px; padding: 8px 16px 14px; }
  .buttons > :global(*) { flex: 1; }
  .tall { width: min(100vw, 560px); }
  .tall .sheet { height: calc(var(--high) - max(44px, var(--size-bar) * 2.4) - env(safe-area-inset-top, 0px)); border: 0; border-radius: 0; }
  .tall .content { padding: 0 8px; border-radius: 0; }
  @media (min-width: 360px) { dialog { font-size: min(1.0625rem, 9vw); } }
  @media (min-width: 761px) and (min-height: 501px) {
    dialog:not(.tall) { inset: 0; width: min(100vw, 520px); height: fit-content; margin: auto; font-size: 1.125rem; }
    dialog:not(.tall) .sheet { border-bottom: 1px solid var(--gold); border-radius: 18px; }
    .tall .sheet { height: calc(var(--high) - max(48px, var(--size-bar) * 2.4)); }
  }
  @media (max-height: 500.98px) and (orientation: landscape) {
    dialog, .tall { width: 100vw; max-height: none; font-size: 1rem; }
    .sheet, .tall .sheet { flex-direction: row; height: var(--high); max-height: none; padding: 0 env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px); border: 0; border-radius: 0; }
    .content, .tall .content { flex: 1; min-width: 0; padding: 8px 14px; border-radius: 0; }
    .buttons { flex-direction: column; justify-content: end; width: calc(var(--buttons) + 16px); padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); gap: 6px; }
    .buttons > :global(*) { flex: none; }
  }
  /* In a low window the whole sheet scrolls. */
  @media (max-height: 500.98px) { .lists > :global(.list) { flex: none; overflow: visible; background: none; } }
  @keyframes rise { from { transform: translateY(48px); opacity: 0; } }
  @keyframes dim { from { opacity: 0; } }
</style>
