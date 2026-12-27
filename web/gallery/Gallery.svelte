<script>
  import { SETS, setOf } from '../src/cards/sets.js';
  import Screen from '../src/lib/Screen.svelte';
  import Notice from '../src/lib/Notice.svelte';
  import SettingsSheet from '../src/lib/SettingsSheet.svelte';
  import Cards from './Cards.svelte';
  import { PAGE } from '../src/lib/words.de.js';
  import { pictures, SIZES } from './pictures.js';

  // Every picture of the game without a game behind it, for looking at and for scripts/pictures.mjs: gallery.html lists them, and
  // gallery.html?picture=...&cards=... shows one as the game would, with this set of cards; with &size=... all cards of the set. It is no part of the site.
  const asked = new URLSearchParams(location.search), name = asked.get('picture');
  let cards = $state(setOf(asked.get('cards')).id);
  const shown = pictures[name];
  const nothing = () => {};
  const on = Object.fromEntries(['press', 'sheet', 'hurry', 'lift', 'play', 'closed', 'pick', 'tout', 'pace', 'twice', 'opponent', 'restart', 'update', 'next'].map(what => [what, nothing]));
  on.cards = id => { cards = id; };
</script>

{#if name === 'cards'}
  <Cards set={setOf(cards)} size={Number(asked.get('size'))} />
{:else if shown}
  <Screen state={shown.state} held={shown.held} picture={shown.picture} hand={shown.hand} settings={{ ...shown.settings, cards }} network={shown.network} saved={shown.saved} note={shown.note} {on} />
  {#if shown.sets}<SettingsSheet settings={{ ...shown.settings, cards }} sets={shown.sets} waits note={PAGE.otherWindows} onpace={nothing} ontwice={nothing} oncards={on.cards} onopponent={nothing} network={shown.network} onrestart={nothing} onupdate={nothing} onclose={nothing} />{/if}
  {#if shown.notice}<Notice {...shown.notice} onpress={nothing} />{/if}
{:else}
  <ul>
    {#each SETS as set (set.id)}
      {#each SIZES as size (size)}<li><a href="?picture=cards&cards={set.id}&size={size}">all cards {size} wide, {set.name}</a></li>{/each}
      {#each Object.keys(pictures) as listed (listed)}<li><a href="?picture={listed}&cards={set.id}">{listed}, {set.name}</a></li>{/each}
    {/each}
  </ul>
{/if}

<style>
  ul { height: 100vh; padding: 16px; overflow: auto; columns: 14em; }
  a { display: block; padding: 10px 0; color: inherit; }
</style>
