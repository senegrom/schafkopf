<script lang="ts">
  import { Token } from './faces.js';

  // A card no larger than a finger needs it, for the real table, where the cards themselves lie before everybody: sign and rank on the paper of a card, with the gold border of a trump
  // and the white ring of the one that takes the trick. It fills the box that it is in, and its words are as large as that box says.
  let { card, trump = false, takes = false }: { card: number; trump?: boolean; takes?: boolean } = $props();
</script>

<span class="chip" class:trump class:takes class:herz={card >> 3 === 2}><Token {card} /></span>

<style>
  .chip { display: grid; place-content: center; width: 100%; height: 100%; border: 1.5px solid var(--ink); border-radius: 6px; background: #fbf6e8; color: var(--ink); line-height: 1; box-shadow: 0 1px 2px #0006; }
  .trump { border: 2.5px solid var(--gold); }
  .takes { box-shadow: 0 0 0 2.5px var(--words); }
  /* As on the drawn cards. */
  .herz { color: #c8201c; }
  .chip :global(.token) { gap: .16em; }
  .chip :global(.token svg) { height: .98em; }
</style>
