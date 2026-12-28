<script lang="ts">
  import { devicePixelRatio } from 'svelte/reactivity/window';

  // A canvas over the box it is in. `paint` draws on it, told how wide the box is, and draws anew as soon as something that it reads is another. What is
  // drawn once and then only shown is better kept in memory: on the graphics card it would be a layer of its own, and not come out the same every time.
  let { paint }: { paint: (context: CanvasRenderingContext2D, points: number) => void } = $props();
  let canvas: HTMLCanvasElement;
  /** How large the box is on the page, null while it is not shown. */
  let box = $state.raw<{ width: number; height: number } | null>(null);

  $effect(() => {
    const context = box && canvas.getContext('2d', { willReadFrequently: true }), ratio = devicePixelRatio.current ?? 1;
    if (!box || !context) return;
    // Browsers put a canvas on whole points, and one that has to be stretched for that is blurred. So its size is a whole number of the page's points, or
    // of the screen's where one of the page has no whole number of them.
    const unit = Number.isInteger(ratio) ? 1 : ratio;
    for (const side of ['width', 'height'] as const) {
      const points = Math.round(box[side] * unit) / unit;
      canvas.style[side] = `${points}px`;
      // This empties it too.
      canvas[side] = Math.round(points * ratio);
    }
    paint(context, box.width);
  });

  $effect(() => {
    const sized = new ResizeObserver(([{ contentRect: { width, height } }]) => { box = width && height ? { width, height } : null; });
    sized.observe(canvas.parentElement!);
    // A phone may let go of what was drawn while the page was away.
    const again = () => { if (box) box = { ...box }; };
    document.addEventListener('visibilitychange', again);
    canvas.addEventListener('contextrestored', again);
    return () => {
      sized.disconnect();
      document.removeEventListener('visibilitychange', again);
    };
  });
</script>

<!-- Until it is measured it has no size: a canvas of its own size would reach out of the box, and in Safari a sheet that held it could be scrolled ever after. -->
<canvas width="0" height="0" aria-hidden="true" bind:this={canvas}></canvas>

<style>
  canvas { position: absolute; inset: 0; margin: auto; }
</style>
