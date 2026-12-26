<script lang="ts">
  // The sign of a suit by itself: Eichel, Gras, Herz, Schellen from 0.
  let { suit }: { suit: number } = $props();
</script>

<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#sign-{suit}" /></svg>

<style>
  svg { display: block; width: 100%; height: 100%; }
</style>
