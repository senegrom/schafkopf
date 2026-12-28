<script lang="ts">
  import type { Pictures } from './types';
  import Canvas from './Canvas.svelte';
  import { draw, faceOf } from './print.js';

  // A face from pictures (print.js). Its own width decides whether it is the whole picture or, as in the hand on a phone, what can be told apart there.
  let { card, trump = false, pictures }: { card: number; trump?: boolean; pictures: Pictures } = $props();
</script>

<Canvas paint={(context, points) => draw(context, faceOf(card, trump, pictures, points), [100, 180])} />
