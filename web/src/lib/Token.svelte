<script lang="ts">
  import Sign from './Sign.svelte';
  import { RANKS } from './ranks.js';

  // A card in a line of words, as high as they are: the sign of its suit, and the letter or number that stands on it.
  let { card }: { card: number } = $props();
  let rank = $derived(card & 7);
</script>

<span class="token" aria-hidden="true"><i><Sign suit={card >> 3} /></i><svg viewBox="0 0 {RANKS[rank].wide} 66"><use href="#rank-{rank}" width={RANKS[rank].wide} height="66" /></svg></span>

<style>
  .token { display: inline-flex; align-items: center; gap: .3em; }
  i { width: 1.4em; height: 1.4em; }
  svg { height: 1em; }
</style>
