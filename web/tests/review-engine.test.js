/** The built engine's review of a deal that is over: what is refused, that a step is told what it was told then, and what a card comes to with open hands. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import * as gallery from '../gallery/reviews.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal, Review } from '../src/wasm/schafkopf.js';
import { chance } from './fixtures/evening.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const NO = 32, KONTRA = 57, MOST = 20_000_000, PLACES = [0, 1, 2, 3];

/** Whole deals, in which you sit at another seat by turns. The engine's own player makes every move, but now and then somebody says Kontra or Re. `look` is
 * shown each deal before every move, with that move and your seat. */
function playedThrough(count, look = () => {}) {
  const random = chance(count), word = () => Math.floor(random() * 2 ** 32);
  return Array.from({ length: count }, (_, n) => {
    const seat = n % 4, deal = Deal.fresh(RULES, seat, word(), word());
    while (deal.turn() >= 0) {
      const move = deal.question().mask[KONTRA] && random() < .3 ? KONTRA : deal.plain(random());
      look(deal, move, seat);
      deal.play(move);
    }
    const { cards, moves } = deal.record();
    deal.free();
    return { seat, cards, moves };
  });
}
/** What is asked of a deal that is thrown away after that. */
const once = (deal, ask) => { try { return ask(deal); } finally { deal.free(); } };

/** All that a deal tells while it goes on. */
const told = deal => ({ view: deal.view(), choices: deal.choices(), question: deal.question(), yes: deal.ifYes(), before: deal.beforeYes(), lead: deal.beforeLead(), turn: deal.turn(),
  facts: Array.from({ length: 32 }, (_, card) => deal.facts(card)), strength: Array.from({ length: 23 }, (_, game) => deal.strength(game)),
  // Whatever a network likes best of what is open.
  counted: deal.choices().map((_, at, all) => deal.counted([...all.slice(at), ...all.slice(0, at)])), position: deal.position() });

test('there is a review of a deal that is over, and none of any beginning of it', () => {
  let beginnings = 0;
  for (const { seat, cards, moves } of playedThrough(200)) {
    for (let many = 0; many < moves.length; many++, beginnings++) assert.throws(() => Review.of(RULES, seat, cards, moves.slice(0, many)), { message: 'the deal is not over' }, `${many} of ${moves}`);
    Review.of(RULES, seat, cards, moves).free();
  }
  assert.ok(beginnings > 5000, `${beginnings} beginnings`);
});

test('every choice you had is a step, and there the deal says what it said when it was played', () => {
  const then = [], kinds = {};
  const deals = playedThrough(200, (deal, move, seat) => {
    const { phase, won } = deal.view(), isPlay = phase === 'play';
    if (deal.turn() || deal.question().mask.reduce((sum, can) => sum + can) < 2) return;
    const { cards, moves } = deal.record();
    then.push({ cards, told: told(deal), step: { at: moves.length, kind: isPlay ? 'card' : phase, trick: isPlay ? won.reduce((sum, one) => sum + one) : null, move },
      hands: PLACES.map(place => once(Deal.restore(RULES, (seat + place) % 4, cards, moves), other => other.view().hand)) });
  });
  for (const { seat, cards, moves } of deals) {
    const review = Review.of(RULES, seat, cards, moves), before = then.filter(one => String(one.cards) === String(cards)), all = once(Deal.restore(RULES, seat, cards, moves), deal => deal.bill()?.all ?? []);
    assert.deepEqual(review.steps(), before.map(({ step }) => step));
    for (const [step, { told: toldThen, hands, step: { kind, trick } }] of before.entries()) {
      assert.deepEqual(once(review.at(step), told), toldThen);
      assert.deepEqual(review.hands(step), hands);
      assert.deepEqual(review.points(step), PLACES.map(place => all.slice(0, trick ?? 0).reduce((sum, { best, points }) => sum + (best === place ? points : 0), 0)));
      assert.deepEqual(review.after(step), trick === null ? null : all[trick]);
      if (kind !== 'card') assert.equal(review.reached(step, MOST), null, 'a word comes to nothing');
      kinds[kind] = (kinds[kind] ?? 0) + 1;
    }
    review.free();
  }
  for (const kind of ['say', 'name', 'kontra', 're', 'card']) assert.ok(kinds[kind] > 10, `${kind}: ${JSON.stringify(kinds)}`);
});

test('what the cards of the gallery\'s deals come to is what the engine counts', () => {
  const byCard = (a, b) => a.card - b.card;
  let counted = 0;
  // Beside the deals it hands out what makes them.
  for (const [name, { kept, steps }] of Object.entries(gallery).filter(([, { kept }]) => kept)) {
    const review = Review.of(RULES, kept.seat, kept.cards, kept.moves);
    for (const [step, { reached }] of steps.entries()) {
      assert.deepEqual(review.reached(step, MOST)?.toSorted(byCard) ?? null, reached?.toSorted(byCard) ?? null, `${name}, step ${step}`);
      counted += reached?.length ?? 0;
    }
    review.free();
  }
  assert.ok(counted > 150, `${counted} cards`);
  // The best card in each trick of the twelfth deal, as another program has counted it.
  assert.deepEqual(gallery.TWELVE.steps.flatMap(({ reached }) => (reached ? [Math.max(...reached.map(({ points }) => points))] : [])), [67, 67, 69, 69, 71, 71, 71]);
});

test('where it takes too many positions nothing is said, and what is no step is an Error', () => {
  const { kept: { seat, cards, moves }, steps } = gallery.TWELVE, review = Review.of(RULES, seat, cards, moves), first = steps.findIndex(({ kind }) => kind === 'card');
  assert.equal(review.reached(first, 1000), null);
  for (const attempt of [
    () => review.at(steps.length), () => review.at(-1), () => review.at(undefined), () => review.hands(.5), () => review.points(NaN), () => review.after(steps.length), () => review.reached(steps.length, 1), () => review.reached(first, undefined),
    () => Review.of(RULES, 4, cards, moves), () => Review.of(RULES, seat, cards.slice(1), moves), () => Review.of(RULES, seat, cards, [...moves, NO]), () => Review.of(RULES, seat, cards, null), () => Review.of(undefined, seat, cards, moves),
  ]) assert.throws(attempt, error => error instanceof Error && !(error instanceof WebAssembly.RuntimeError), String(attempt));
  assert.equal(review.steps().length, steps.length, 'and the review goes on');
  review.free();
});

test('nothing in the page has all four hands from the engine but the review and the reckoner', () => {
  const src = new URL('../src/', import.meta.url), modules = readdirSync(src, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => /\.(js|ts|svelte)$/.test(name) && !name.startsWith('wasm/'));
  const naming = modules.filter(name => /\bReview\b/.test(readFileSync(new URL(name, src), 'utf8')));
  assert.deepEqual(naming.filter(name => !['lib/reckoner.worker.js', 'lib/review.js', 'lib/types.ts'].includes(name)), []);
  assert.ok(modules.length > 50 && naming.includes('lib/reckoner.worker.js'), `${modules.length} modules`);
});
