<script lang="ts">
  import type { Pictures } from './types';
  import { cut, fit, pictureAt } from './cut.js';
  import { RANKS } from './Signs.svelte';

  // A face from pictures, printed on the ground of the card. Where the card is wide enough it is the whole picture, with the letter on a tab in the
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

<!-- What reaches the edge of the card ends within its dark line, corners too, so that no other colour shows around the card. -->
{#snippet frame(half: number)}
  {#if trump}<path class="bar" d="M{half} 163H{100 - half}V169a{11 - half} {11 - half} 0 0 1 {half - 11} {11 - half}H11a{11 - half} {11 - half} 0 0 1 {half - 11} {half - 11}Z" /><rect x={half} y="161" width={100 - 2 * half} height="4" />{/if}
  <rect class="edge" x={half} y={half} width={100 - 2 * half} height={180 - 2 * half} rx={11 - half} stroke-width={2 * half} />
{/snippet}

<span class="printed" class:trump style:--letter={suit === HERZ ? pictures.red : null}>
  <span class="paper whole"><i style={wholeCard}></i></span>
  <svg class="whole" viewBox="0 0 100 180" aria-hidden="true">
    <path class:dark class:ground={!dark} d="M{corner} 1V{tab[1] - 7}a7 7 0 0 0 7 7H99V11a10 10 0 0 0 -10 -10Z" />
    <use href="#rank-{rank}" class:light={dark} x={(corner + 98) / 2 - 11} y={tab[1] / 2 - 11} width="22" height="24" />
    {@render frame(1)}
  </svg>
  <span class="paper small">
    {#if figure >= 0}<i style={upper}></i>{/if}
    <i style={sign}></i>
    {#if dark}<b style:top="{100 * top / 180}%" style:height="{100 * strip / 180}%"></b>{/if}
  </span>
  <svg class="small" viewBox="0 0 100 180" aria-hidden="true">
    {#if figure < 0}
      <use href="#rank-{rank}" x={50 - RANKS[rank].wide / 2} y="14" width={RANKS[rank].wide} height="66" />
    {:else}
      <use href="#rank-{rank}" class:light={dark} x="6.5" y={top + strip / 2 - 27} width="37" height="54" />
      <rect x="1.5" y={(rank === UNTER ? top : top + strip) - .7} width="97" height="1.4" />
    {/if}
    {@render frame(1.5)}
  </svg>
</span>

<style>
  .printed { --ground: #fbf6e8; position: relative; display: block; width: 100%; height: 100%; container-type: inline-size; color: var(--letter, #1d1a16); }
  .trump { --ground: #f3d58a; }
  .paper { position: absolute; inset: 0; clip-path: inset(.6% 1% round 10% / 5.6%); background: var(--ground); }
  i { position: absolute; background-color: var(--ground); background-repeat: no-repeat; background-blend-mode: multiply; }
  b { position: absolute; left: 0; width: 47%; background: #23303f; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: #1d1a16; }
  .ground { fill: var(--ground); }
  .dark { fill: #23303f; }
  .light { color: #fbf6e8; }
  .bar { fill: #e0a526; }
  .edge { fill: none; stroke: #1d1a16; }
  .whole { display: none; }
  @container (min-width: 60px) {
    .whole { display: block; }
    .small { display: none; }
  }
</style>
