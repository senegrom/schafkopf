<script>
  import Screen from '../src/lib/Screen.svelte';
  import Notice from '../src/lib/Notice.svelte';
  import Cards from './Cards.svelte';
  import { pictures } from './pictures.js';

  // Every picture of the game without a game behind it, for looking at and for scripts/pictures.mjs: gallery.html lists them, and
  // gallery.html?picture=... shows one as the game would. It is no part of the site.
  const name = new URLSearchParams(location.search).get('picture');
  const shown = pictures[name];
  const nothing = () => {};
  const on = Object.fromEntries(['press', 'sheet', 'hurry', 'lift', 'play', 'closed', 'pick', 'tout', 'pace', 'twice', 'restart', 'update', 'next'].map(what => [what, nothing]));
</script>

{#if name === 'cards'}
  <Cards />
{:else if shown}
  <Screen state={shown.state} held={shown.held} picture={shown.picture} hand={shown.hand} settings={shown.settings} saved={shown.saved} note={shown.note} {on} />
  {#if shown.notice}<Notice {...shown.notice} onpress={nothing} />{/if}
{:else}
  <ul>
    <li><a href="?picture=cards">cards</a></li>
    {#each Object.keys(pictures) as listed (listed)}<li><a href="?picture={listed}">{listed}</a></li>{/each}
  </ul>
{/if}

<style>
  ul { height: 100vh; padding: 16px; overflow: auto; columns: 14em; }
  a { display: block; padding: 10px 0; color: inherit; }
</style>
