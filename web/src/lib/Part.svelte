<script lang="ts">
  import { held } from './card-pictures.js';
  import { at, type Box } from './cut.js';

  // One part of a sheet of pictures, in its place in a field so wide and high, printed on a ground or, without one, by itself. It is drawn here from the
  // picture that is held, together with all else on the card: an <img> or a background Safari now and then left empty for a while, though it was loaded.
  let { url, part, place, field, ground = null }: { url: string; part: Box; place: Box; field: [number, number]; ground?: string | null } = $props();
  let canvas: HTMLCanvasElement;

  /** As many points as the screen has there, none while this form of the card is not shown. */
  const size = () => [canvas.offsetWidth, canvas.offsetHeight].map(points => Math.round(points * devicePixelRatio));
  function draw() {
    const [wide, high] = size(), picture = held.get(url), context = canvas.getContext('2d');
    if (!wide || !high || !picture || !context) return;
    canvas.width = wide;
    canvas.height = high;
    context.imageSmoothingQuality = 'high';
    if (ground) {
      context.fillStyle = ground;
      context.fillRect(0, 0, wide, high);
      context.globalCompositeOperation = 'multiply';
    }
    context.drawImage(picture, ...part, 0, 0, wide, high);
  }

  $effect(() => {
    draw();
    const sized = new ResizeObserver(() => { const [wide, high] = size(); if (wide !== canvas.width || high !== canvas.height) draw(); });
    sized.observe(canvas);
    // A phone may let go of what was drawn while the page was away.
    document.addEventListener('visibilitychange', draw);
    return () => {
      sized.disconnect();
      document.removeEventListener('visibilitychange', draw);
    };
  });
</script>

<canvas style={at(place, field)} bind:this={canvas}></canvas>

<style>
  canvas { position: absolute; }
</style>
