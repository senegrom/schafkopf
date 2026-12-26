<script lang="ts">
  import { cut, fit } from './cut.js';
  import { ready, shownSet } from './card-pictures.js';

  // The sign of a suit by itself, Eichel, Gras, Herz, Schellen from 0: that of the set on the screen, cut out with a rim of its paper, which keeps
  // clear of the words below it.
  let { suit }: { suit: number } = $props();
  const shown = shownSet(), FIELD: [number, number] = [100, 100];
  let signs = $derived($ready.includes(shown().pictures) ? shown().pictures?.signs : null);
  let style = $derived.by(() => {
    if (!signs) return '';
    const [x, y, wide, high] = signs.boxes[suit], { rim } = signs, all: [number, number, number, number] = [x - rim, y - rim, wide + 2 * rim, high + 2 * rim];
    return cut(signs, all, fit([4, 0, 92, 92], all[2], all[3]), FIELD);
  });
</script>

{#if signs}<span><i {style}></i></span>{:else}<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#sign-{suit}" /></svg>{/if}

<style>
  svg, span { position: relative; display: block; width: 100%; height: 100%; }
  i { position: absolute; background-repeat: no-repeat; }
</style>
