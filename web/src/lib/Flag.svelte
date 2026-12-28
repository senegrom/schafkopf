<script lang="ts">
  import type { Flag } from './types';

  // What the KI would do, light like all that is said; the share of another move is dark. It stands on the card or on the upper edge of the button that it
  // belongs to, on a phone on its side just inside of that, and without a `place` where it is put. It takes no touch.
  let { flag, place = null }: { flag: Flag; place?: 'card' | 'button' | null } = $props();
</script>

<span class="flag" class:share={flag.kind === 'share'} class:over={place === 'card'} class:edge={place === 'button'}><span aria-hidden="true">{flag.words}</span><span class="visually-hidden">, {flag.spoken}</span></span>

<style>
  /* The line around it is outside, so that it takes nothing from the words. */
  .flag { display: grid; place-content: center; height: var(--flag); overflow: hidden; border-radius: 3px; background: var(--words); color: var(--ink); font-size: var(--size-flag); font-weight: 700; line-height: var(--flag);
    white-space: nowrap; font-variant-numeric: tabular-nums; box-shadow: 0 0 0 1px #1d1a16b3; pointer-events: none; animation: appear .16s ease-out; }
  .share { background: var(--felt-deep); color: var(--words); box-shadow: 0 0 0 1px var(--edge-quiet); }
  .over, .edge { position: absolute; z-index: 1; }
  /* As wide as the card, and beyond its ring as soon as it has one. */
  .over { inset: auto 0 100%; }
  :global(:is([data-lifted], :focus-visible)) > .over { bottom: calc(100% + 3px); }
  /* Half above the edge, unless there is less room (`--above`). */
  .edge { top: max(var(--flag) / -2 - 1.5px, -1 * var(--above, 99px)); left: 0; right: 0; width: max-content; margin-inline: auto; padding-inline: 5px; }
  /* On its side one button stands so close under the other that a flag over its edge would lie on both. */
  @media (max-height: 500.98px) and (orientation: landscape) { .edge { top: 1px; } }
  @keyframes appear { from { opacity: 0; } }
</style>
