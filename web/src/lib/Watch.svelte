<script lang="ts">
  import type { Controls } from './types';
  import Button from './Button.svelte';
  import { cameTooSoon } from './press.js';
  import { BY_ITSELF, HALT, MORE, NEXT_MOVE, TRY_AGAIN } from './words.de.js';

  // Under the foot while the KI plays for you: that it goes on by itself, or stops again; what stands behind its move; and the next one. Those that can do nothing are faint, all of them until the KI is there, and
  // where it has failed the last one has it tried again. `shown` is another word with every move that comes to be seen, which the press before was not meant for.
  let { controls, shown, onauto, onmore, onnext, onretry }:
    { controls: Controls; shown: string; onauto: (isAuto: boolean) => void; onmore: () => void; onnext: () => void; onretry: () => void } = $props();

  let since = 0, latest = $derived(shown);
  $effect.pre(() => { void latest; since = performance.now(); });
  const next = (event: MouseEvent) => { if (controls.isLost) onretry(); else if (controls.canStep && !cameTooSoon(event, since)) onnext(); };
</script>

<div class="controls">
  <Button words={controls.isAuto ? HALT : BY_ITSELF} faint={!controls.canRun} onpress={() => { if (controls.canRun) onauto(!controls.isAuto); }} />
  <Button words={MORE} faint={!controls.hasMore} opens onpress={() => { if (controls.hasMore) onmore(); }} />
  <Button words={controls.isLost ? TRY_AGAIN : NEXT_MOVE} main={controls.canStep && !controls.isLost} faint={!controls.canStep && !controls.isLost} onpress={next} />
</div>

<style>
  .controls { --size-button: min(.9375rem, 4.6vw, 17px); --button-inner: 2px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 0 max(8px, (100% - 560px) / 2) calc(6px + env(safe-area-inset-bottom, 0px)); background: var(--felt-deep); }
  /* On its side they stand under the other buttons, in the height of the hand. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .controls { --button-high: 44px; --size-button: min(.8125rem, 2.3vw, 15px); --button-inner: 1px; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; width: calc(var(--buttons) + 16px); padding: 0 8px calc(6px + env(safe-area-inset-bottom, 0px)); background: none; }
    .controls > :global(:last-child) { grid-column: 1 / 3; }
  }
</style>
