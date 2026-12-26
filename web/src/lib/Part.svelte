<script lang="ts">
  import { at, type Box } from './cut.js';

  // One part of a sheet of pictures, in its place in a field so wide and high. It is an <img>, because only that can be told to be there with the first
  // stroke of everything else: the ground of an element Safari leaves empty until it has decoded a large picture again.
  let { sheet, part, place, field }: { sheet: { url: string; size: [number, number] }; part: Box; place: Box; field: [number, number] } = $props();
  let [x, y, wide, high] = $derived(part);
</script>

<span style={at(place, field)}><img src={sheet.url} alt="" decoding="sync" draggable="false" style={at([-x, -y, ...sheet.size], [wide, high])} /></span>

<style>
  span { position: absolute; overflow: hidden; }
  img { position: absolute; max-width: none; pointer-events: none; }
</style>
