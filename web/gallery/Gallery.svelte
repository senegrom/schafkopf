<script>
  import { SETS, setOf } from '../src/cards/sets.js';
  import Screen from '../src/lib/Screen.svelte';
  import Notice from '../src/lib/Notice.svelte';
  import Cards from './Cards.svelte';
  import { endsAt, pictures, SIZES } from './pictures.js';

  // Every picture of the game without a game behind it, for looking at and for scripts/pictures.mjs: gallery.html lists them, and
  // gallery.html?picture=...&cards=... shows one as the game would, with this set of cards; with &size=... all cards of the set. It is no part of the site.
  const asked = new URLSearchParams(location.search), name = asked.get('picture');
  let cards = $state(setOf(asked.get('cards')).id);
  const shown = pictures[name];
  const nothing = () => {};
  const on = Object.fromEntries(['press', 'sheet', 'hurry', 'lift', 'play', 'closed', 'pick', 'tout', 'pace', 'twice', 'opponent', 'tips', 'shares', 'restart', 'update', 'next', 'bring', 'leave'].map(what => [what, nothing]));
  on.cards = id => { cards = id; };
  // What needs no game behind it answers here too, for scripts/look-back-check.mjs: the lines of the bill, a review whose steps are all known, and the way to another sheet.
  let held = $state.raw(shown?.held);
  const change = part => { held = { ...held, ...part }; }, look = on => change({ asked: null, review: { ...held.review, on, ...endsAt(held.review.steps, on) } });
  function go(by) {
    const { on, steps } = held.review, nth = by < 0 ? steps.findLastIndex(({ counts }, nth) => counts && nth < on) : steps.findIndex(({ counts }, nth) => counts && nth > on);
    if (nth >= 0) look(nth);
  }
  Object.assign(on, { look, go, sheet: sheet => change({ sheet }), part: part => change({ part }), ask: asked => change({ asked }), explain: explains => change({ explains }) });
  on.real = Object.fromEntries(['tell', 'type', 'step', 'write', 'back', 'ask', 'restart'].map(what => [what, nothing]));
</script>

{#if name === 'cards'}
  <Cards set={setOf(cards)} size={Number(asked.get('size'))} />
{:else if shown}
  <Screen state={shown.state} {held} picture={shown.picture} hand={shown.hand} settings={{ ...shown.settings, cards }} network={shown.network} ki={shown.ki} costs={shown.costs} saved={shown.saved} note={shown.note} {on} />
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
