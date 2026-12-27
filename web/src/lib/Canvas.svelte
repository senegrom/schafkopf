<script lang="ts">
  // A canvas over all of the box it is in, with exactly the points that the screen has there: one with a point more or less would be stretched, and
  // what is on it blurred. `paint` draws on it, told how wide it is on the page, and draws anew as soon as something that it reads is another.
  let { paint }: { paint: (context: CanvasRenderingContext2D, points: number) => void } = $props();
  let canvas: HTMLCanvasElement;
  let size = $state.raw<{ wide: number; high: number; points: number } | null>(null);

  $effect(() => {
    const context = size && canvas.getContext('2d');
    if (!size || !context) return;
    // This empties it too.
    canvas.width = size.wide;
    canvas.height = size.high;
    paint(context, size.points);
  });

  $effect(() => {
    const sized = new ResizeObserver(([{ contentRect, devicePixelContentBoxSize }]) => {
      // Safari does not say how many they are, and gives a canvas whole points of the page.
      const [exact] = devicePixelContentBoxSize ?? [], [wide, high] = exact ? [exact.inlineSize, exact.blockSize] : [canvas.offsetWidth, canvas.offsetHeight].map(points => Math.round(points * devicePixelRatio));
      size = wide && high ? { wide, high, points: contentRect.width } : null;
    });
    try { sized.observe(canvas, { box: 'device-pixel-content-box' }); } catch { sized.observe(canvas); }
    // A phone may let go of what was drawn while the page was away.
    const again = () => { if (size) size = { ...size }; };
    document.addEventListener('visibilitychange', again);
    canvas.addEventListener('contextrestored', again);
    return () => {
      sized.disconnect();
      document.removeEventListener('visibilitychange', again);
    };
  });
</script>

<canvas aria-hidden="true" bind:this={canvas}></canvas>

<style>
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
</style>
