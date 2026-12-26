<script lang="ts">
  import type { Pictures } from './types';
  import { cut, fit, pictureAt } from './cut.js';
  import { RANKS } from './Signs.svelte';

  // A face from pictures, printed on the ground of the card. Where the card is wide enough it is the whole old card, with its letter on a tab in the
  // corner. Where it is small, as in the hand on a phone, there is a strip with letter and sign over the upper part of the figure, on an Unter below
  // it, and from the 7 to the 10 a large number over the sign. The card's own width decides, and a browser that cannot ask for it shows the small
  // one. As on the drawn cards an O or U stands on dark ground, and a trump has gold ground and a bar along its foot.
  const UNTER = 3, OBER = 4, TEN = 6, HERZ = 2, FIGURES = [UNTER, OBER, 5, 7], CARD: [number, number] = [100, 180];
  let { card, trump = false, pictures }: { card: number; trump?: boolean; pictures: Pictures } = $props();
  let suit = $derived(card >> 3), rank = $derived(card & 7), dark = $derived(rank === UNTER || rank === OBER), figure = $derived(FIGURES.indexOf(rank));
  let { whole, figures, signs, tab, strip } = $derived(pictures);

  // The whole card: its picture ends above the bar. A letter alone needs less of the corner than one on dark ground or two figures.
  let wholeCard = $derived(cut(whole, pictureAt(whole, rank, suit), fit([2, 2, 96, trump ? 159 : 176], whole.wide, whole.high, true), CARD));
  let corner = $derived(100 - tab[0] + (dark || rank === TEN ? 0 : 3));

  // The small one: how low it reaches, where its strip begins, and as much of the figure as there is room for.
  let foot = $derived(trump ? 161 : 178), top = $derived(rank === UNTER ? foot - strip : 3);
  let seen = $derived(Math.min(94 * figures.high / figures.wide, foot - strip - 3));
  let upper = $derived.by(() => {
    const [x, y, wide] = pictureAt(figures, figure, suit);
    return cut(figures, [x, y, wide, seen * wide / 94], [3, rank === UNTER ? 3 : 3 + strip, 94, seen], CARD);
  });
  let [, , wide, high] = $derived(signs.boxes[suit]);
  let sign = $derived(cut(signs, signs.boxes[suit], fit(figure < 0 ? [14, 89, 72, foot - 92] : [49, top + 4, 46, strip - 8], wide, high), CARD));
</script>

{#snippet frame(line: number)}
  {#if trump}<rect class="bar" y="163" width="100" height="17" /><rect y="161" width="100" height="4" />{/if}
  <rect class="edge" x={line / 2} y={line / 2} width={100 - line} height={180 - line} rx={11 - line / 2} stroke-width={line} />
{/snippet}

<span class="printed" class:trump style:--letter={suit === HERZ ? pictures.red : null}>
  <span class="whole">
    <i style={wholeCard}></i>
    <svg viewBox="0 0 100 180" aria-hidden="true">
      <path class:dark class:ground={!dark} d="M{corner} 0V{tab[1] - 7}a7 7 0 0 0 7 7H100V0Z" />
      <use href="#rank-{rank}" class:light={dark} x={(corner + 98) / 2 - 11} y={tab[1] / 2 - 11} width="22" height="24" />
      {@render frame(2)}
    </svg>
  </span>
  <span class="small">
    {#if figure >= 0}<i style={upper}></i>{/if}
    <i style={sign}></i>
    <svg viewBox="0 0 100 180" aria-hidden="true">
      {#if figure < 0}
        <use href="#rank-{rank}" x={50 - RANKS[rank].wide / 2} y="14" width={RANKS[rank].wide} height="66" />
      {:else}
        {#if dark}<rect class="dark" y={top} width="47" height={strip} />{/if}
        <use href="#rank-{rank}" class:light={dark} x="6.5" y={top + strip / 2 - 27} width="37" height="54" />
        <rect y={(rank === UNTER ? top : top + strip) - .7} width="100" height="1.4" />
      {/if}
      {@render frame(3)}
    </svg>
  </span>
</span>

<style>
  .printed { --ground: #fbf6e8; position: relative; display: block; width: 100%; height: 100%; container-type: inline-size; overflow: hidden; border-radius: inherit; background: #1d1a16; color: var(--letter, #1d1a16); }
  .trump { --ground: #f3d58a; }
  /* The paper lies a little inside the dark edge, which is drawn over it, so that nothing light shows around the card. */
  .printed::before { content: ''; position: absolute; inset: .8% 1.4%; border-radius: 10% / 5.6%; background: var(--ground); }
  i { position: absolute; background-color: var(--ground); background-repeat: no-repeat; background-blend-mode: multiply; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: #1d1a16; }
  .ground { fill: var(--ground); }
  .dark { fill: #23303f; }
  .light { color: #fbf6e8; }
  .bar { fill: #e0a526; }
  .edge { fill: none; stroke: #1d1a16; }
  .whole { display: none; }
  @container (min-width: 60px) {
    .whole { display: contents; }
    .small { display: none; }
  }
</style>
