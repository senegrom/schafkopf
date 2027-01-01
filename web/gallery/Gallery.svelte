<script>
  import { SETS, setOf } from '../src/cards/sets.js';
  import RealScreen from '../src/lib/RealScreen.svelte';
  import Screen from '../src/lib/Screen.svelte';
  import Notice from '../src/lib/Notice.svelte';
  import Cards from './Cards.svelte';
  import { COUNTED, counts } from './counts.js';
  import { endsAt, pictures, SIZES } from './pictures.js';
  import { laid, THERE } from './real-table.js';
  import { SIDE, sideOf, SIDES } from './side.js';
  import SideScreen from '../src/lib/SideScreen.svelte';

  // Every picture of the game without a game behind it, for looking at and for scripts/pictures.mjs: gallery.html lists them, and
  // gallery.html?picture=...&cards=... shows one as the game would, with this set of cards; with &size=... all cards of the set. It is no part of the site.
  const asked = new URLSearchParams(location.search), name = asked.get('picture');
  let cards = $state(setOf(asked.get('cards')).id);
  const shown = pictures[name];
  const nothing = () => {};
  const on = Object.fromEntries(['press', 'sheet', 'hurry', 'lift', 'play', 'closed', 'pick', 'tout', 'pace', 'twice', 'opponent', 'tips', 'shares', 'tally', 'guess', 'there', 'restart', 'update', 'next', 'bring', 'leave', 'again', 'watch'].map(what => [what, nothing]));
  on.cards = id => { cards = id; };
  on.earlier = Object.fromEntries(['look', 'only', 'recount', 'scrolled'].map(what => [what, nothing]));
  // What needs no game behind it answers here too, for scripts/look-back-check.mjs: the lines of the bill, a review whose steps are all known, and the way to another sheet.
  let held = $state.raw(shown?.held);
  const change = part => { held = { ...held, ...part }; }, look = on => change({ asked: null, review: { ...held.review, on, ...endsAt(held.review.steps, on) } });
  function go(by) {
    const { on, steps } = held.review, nth = by < 0 ? steps.findLastIndex(({ counts }, nth) => counts && nth < on) : steps.findIndex(({ counts }, nth) => counts && nth > on);
    if (nth >= 0) look(nth);
  }
  Object.assign(on, { look, go, sheet: sheet => change({ sheet }), part: part => change({ part }), ask: asked => change({ asked }), explain: explains => change({ explains }) });
  /** The real table is told tap by tap, and what one can keep count of comes from a deal that is played, for which the built engine has to be there (npm run wasm). */
  const engine = async () => {
    const [built, { Reviewer }] = await Promise.all([import('../src/wasm/schafkopf.js'), import('../src/lib/review.js')]);
    await built.default();
    return { ...built, Reviewer };
  };
  const there = Object.fromEntries(['tap', 'tell', 'nobody', 'back', 'deals', 'change', 'own', 'next', 'early', 'finish', 'lift', 'aside', 'sheet', 'want', 'tips', 'tally', 'guess', 'update', 'leave'].map(what => [what, nothing]));
  const aside = Object.fromEntries(['press', 'sheet', 'lift', 'play', 'closed', 'pick', 'tout', 'part', 'hurry', 'nextDeal', 'nextMove', 'auto', 'retry'].map(what => [what, nothing]));
  there.past = Object.fromEntries(['look', 'go', 'ask', 'bring', 'leave', 'explain'].map(what => [what, nothing]));
  there.earlier = on.earlier;
  on.real = there.real = Object.fromEntries(['tell', 'type', 'step', 'write', 'back', 'ask', 'restart'].map(what => [what, nothing]));
</script>

{#snippet screen(shown, held)}
  <Screen state={shown.state} {held} picture={shown.picture} hand={shown.hand} settings={{ ...shown.settings, cards }} network={shown.network} ki={shown.ki} costs={shown.costs} canGuess={shown.canGuess} part={shown.part} saved={shown.saved} note={shown.note} {on} />
{/snippet}

{#if name === 'cards'}
  <Cards set={setOf(cards)} size={Number(asked.get('size'))} />
{:else if shown}
  {@render screen(shown, held)}
  {#if shown.notice}<Notice {...shown.notice} onpress={nothing} />{/if}
{:else if name in THERE}
  {#await engine().then(built => laid(name, built)) then { settings, ...table }}<RealScreen {...table} settings={{ ...settings, cards }} on={there} />{/await}
{:else if name in SIDE}
  <SideScreen {...SIDE[name]} settings={{ ...SIDE[name].settings, cards }} on={aside} ondone={nothing} />
{:else if SIDES.includes(name)}
  {#await engine().then(built => sideOf(name, built)) then shown}<SideScreen {...shown} settings={{ ...shown.settings, cards }} on={aside} ondone={nothing} />{/await}
{:else if name in COUNTED}
  {#await engine().then(built => counts(name, built)) then shown}{@render screen(shown, shown.held)}{/await}
{:else}
  <ul>
    {#each SETS as set (set.id)}
      {#each SIZES as size (size)}<li><a href="?picture=cards&cards={set.id}&size={size}">all cards {size} wide, {set.name}</a></li>{/each}
      {#each [...Object.keys(pictures), ...Object.keys(COUNTED), ...Object.keys(THERE), ...SIDES] as listed (listed)}<li><a href="?picture={listed}&cards={set.id}">{listed}, {set.name}</a></li>{/each}
    {/each}
  </ul>
{/if}

<style>
  ul { height: 100vh; padding: 16px; overflow: auto; columns: 14em; }
  a { display: block; padding: 10px 0; color: inherit; }
</style>
