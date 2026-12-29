/** The side table with the large network itself: watching, and then the same deals once more from every step. It loads that network, so it runs alone. DEALS=3 is what the checks have time for. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { strong } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Deal, Review } from './fixtures/engine.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { atSide, READY, until } from './fixtures/side-table.js';

const DEALS = Number(process.env.DEALS ?? 3);

test(`in ${DEALS} deals the KI plays at your seat what the strong opponent plays there, and each of them ends in the same way once more, from any step on, against the strong ones, if you do what the KI did`, async t => {
  const { answer: asks } = await networkInNode('large'), said = new Map(), clock = clockFor(t), { signal } = new AbortController();
  const network = { status: READY, answer(asked) {
    const key = createHash('sha256').update(asked.planes).update(asked.mask).digest('hex');
    if (!said.has(key)) said.set(key, asks(asked));
    return said.get(key);
  } };
  const waits = ({ now, held: { tip } }) => now.choices.length > 0 && tip?.at === now.at && (tip.state === 'there' || tip.missing === 'single');
  const page = atSide({ network, seed: 11, settings: { pace: 'flott' } }), bills = [];
  for (let deal = 0; deal < DEALS; deal++) {
    await until(clock, page, state => { if (waits(state)) page.side.nextMove(); return state.held.sheet === 'bill'; });
    bills.push(page.state.now.bill);
    const { over } = page.deals.at(-1), seat = (4 * page.deals.length + 1 - page.deals.length) % 4, played = Deal.restore(RULES, seat, over.cards, []);
    let yours = 0;
    for (const move of over.moves) {
      if (played.turn() === 0) { assert.equal(move, await strong(page.advise)(played, signal), `deal ${deal}`); yours++; }
      played.play(move);
    }
    played.free();
    assert.ok(yours > 8);
    const kept = { deal: deal + 1, seat, ...over, paid: bills[deal].paid[0] }, review = Review.of(RULES, seat, over.cards, over.moves), steps = review.steps();
    review.free();
    for (const { at } of steps) {
      const again = atSide({ from: { kept, at, isThrown: false, points: null }, network, settings: { pace: 'flott' } });
      await until(clock, again, state => { if (state.now.choices.length) again.side.play(over.moves[again.record.moves.length]); return again.state.held.sheet === 'bill'; });
      assert.deepEqual([again.deals.at(-1).over, again.state.now.bill], [over, bills[deal]], `deal ${deal}, from move ${at}`);
      again.side.dispose();
    }
    page.side.nextDeal();
    await settled();
  }
  page.side.dispose();
  t.diagnostic(`${said.size} questions`);
});
