<script>
  import { SETS, setOf } from '../src/cards/sets.js';
  import RealScreen from '../src/lib/RealScreen.svelte';
  import Screen from '../src/lib/Screen.svelte';
  import Notice from '../src/lib/Notice.svelte';
  import Cards from './Cards.svelte';
  import { pictures, SIZES } from './pictures.js';
  import { laid, THERE } from './real-table.js';

  // Every picture of the game without a game behind it, for looking at and for scripts/pictures.mjs: gallery.html lists them, and
  // gallery.html?picture=...&cards=... shows one as the game would, with this set of cards; with &size=... all cards of the set. It is no part of the site.
  const asked = new URLSearchParams(location.search), name = asked.get('picture');
  let cards = $state(setOf(asked.get('cards')).id);
  const shown = pictures[name];
  const nothing = () => {};
  const on = Object.fromEntries(['press', 'sheet', 'hurry', 'lift', 'play', 'closed', 'pick', 'tout', 'pace', 'twice', 'opponent', 'tips', 'shares', 'there', 'restart', 'update', 'next'].map(what => [what, nothing]));
  on.cards = id => { cards = id; };
  /** The real table is told tap by tap, for which the built engine has to be there (npm run wasm). */
  const atRealTable = async () => {
    const { default: init, price, Real } = await import('../src/wasm/schafkopf.js');
    await init();
    return laid(name, { Real, price });
  };
  const there = Object.fromEntries(['tap', 'tell', 'nobody', 'back', 'deals', 'change', 'own', 'next', 'early', 'finish', 'lift', 'aside', 'sheet', 'want', 'tips', 'update', 'leave'].map(what => [what, nothing]));
  on.real = there.real = Object.fromEntries(['tell', 'type', 'step', 'write', 'back', 'ask', 'restart'].map(what => [what, nothing]));
</script>

{#if name === 'cards'}
  <Cards set={setOf(cards)} size={Number(asked.get('size'))} />
{:else if shown}
  <Screen state={shown.state} held={shown.held} picture={shown.picture} hand={shown.hand} settings={{ ...shown.settings, cards }} network={shown.network} ki={shown.ki} saved={shown.saved} note={shown.note} {on} />
  {#if shown.notice}<Notice {...shown.notice} onpress={nothing} />{/if}
{:else if name in THERE}
  {#await atRealTable() then { settings, ...table }}<RealScreen {...table} settings={{ ...settings, cards }} on={there} />{/await}
{:else}
  <ul>
    {#each SETS as set (set.id)}
      {#each SIZES as size (size)}<li><a href="?picture=cards&cards={set.id}&size={size}">all cards {size} wide, {set.name}</a></li>{/each}
      {#each [...Object.keys(pictures), ...Object.keys(THERE)] as listed (listed)}<li><a href="?picture={listed}&cards={set.id}">{listed}, {set.name}</a></li>{/each}
    {/each}
  </ul>
{/if}

<style>
  ul { height: 100vh; padding: 16px; overflow: auto; columns: 14em; }
  a { display: block; padding: 10px 0; color: inherit; }
</style>
