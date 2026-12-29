<script lang="ts">
  import { Sign } from './faces.js';

  // What somebody surely has none of any more, at his name: the sign of each such suit crossed out, and for trump a small card with its gold border.
  let { suits, spoken }: { suits: (number | null)[]; spoken: string } = $props();
</script>

<span class="free" class:many={suits.length > 3} role="img" aria-label={spoken}>
  {#each suits as suit (suit)}<i>{#if suit === null}<b></b>{:else}<Sign {suit} />{/if}<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 9L9 1" /><path d="M1 9L9 1" /></svg></i>{/each}
</span>

<style>
  .free { display: inline-flex; align-items: center; gap: .1em; }
  i { position: relative; display: grid; place-items: center; width: 1.12em; height: 1.12em; }
  .many i { width: .86em; height: .86em; }
  b { width: 62%; height: 100%; border: .13em solid var(--gold); border-radius: .16em; background: #fbf6e8; }
  svg { position: absolute; inset: -.08em; width: calc(100% + .16em); height: calc(100% + .16em); fill: none; stroke: var(--felt-deep); stroke-width: 2.2; stroke-linecap: round; }
  path + path { stroke: var(--words); stroke-width: .95; }
</style>
