/** The list of earlier deals with the large network itself and the engine's own counting: what it says of a deal, and keeps of it, is what the look back at that deal finds by itself. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AGREED, LOST, SAVED, THROWN, TOUT, TWELVE } from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { adviceFrom, kiName } from '../src/lib/advise.js';
import { Auditor } from '../src/lib/auditor.js';
import { Deals } from '../src/lib/deals.js';
import { earlierOf } from '../src/lib/earlier.js';
import { pastOf } from '../src/lib/past.js';
import { settled } from './fixtures/clock.js';
import { Review } from './fixtures/engine.js';
import { lookedBack } from './fixtures/looked-back.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { browser } from './fixtures/storage.js';

const { answer } = await networkInNode('large'), READY = { state: 'ready', part: 1 }, KEPT = [AGREED, LOST, SAVED, THROWN, TOUT, TWELVE].map(({ kept }) => ({ ...kept, found: null }));

test('the large network goes through deals that nobody has looked at, asks for no open hands, and finds what a look back finds', { timeout: 280_000 }, async () => {
  const deals = new Deals(browser().window()), asked = [], ask = adviceFrom({ network: { answer, status: READY }, reckoner: reckonerInNode });
  for (const kept of KEPT) deals.add(kept);
  const auditor = new Auditor({ advise(seen, how) { if (seen.record) { const { cards, moves } = seen.record(); asked.push(`${cards} ${moves}`); } return ask(seen, how); }, status: () => READY, net: kiName(FILES.large), deals, onChange() {} }, Review);
  const rows = () => earlierOf({ all: auditor.all(), only: false, round: null, isLost: false, top: 0 }, 0).rows.toReversed();
  assert.deepEqual(rows().map(({ cost }) => cost), KEPT.map(() => '–'));
  auditor.start();
  while (auditor.isOn) await settled();
  assert.equal(new Set(asked).size, asked.length, 'each step once');
  for (const [nth, { kept, cost, says }] of rows().entries()) {
    const review = await lookedBack(KEPT[nth], answer), { count, ended } = pastOf(review, null, READY), own = count.slice(ended.length).replaceAll('\u00a0', ' ');
    assert.equal(cost === '0' ? ' · nichts verschenkt' : cost ? ` · ${cost.slice(1)} Punkte verschenkt` : ` · ${says}`, own, `deal ${kept.deal}`);
    const { found } = deals.all()[nth];
    assert.deepEqual([found.steps.map(({ like }) => like), found.steps.map(({ move }) => move)], [review.steps.map(({ like }) => like), review.steps.map(({ advice }) => advice?.move ?? null)]);
    assert.ok(found.steps.every(({ reached }) => reached === null), 'nobody has counted anything with open cards');
    // Where you played as the KI what the others cost is not asked for, and left open for whoever looks at the deal.
    for (const [at, { trick, like, costs }] of review.steps.entries()) if (trick && like !== 'same') assert.deepEqual(Object.fromEntries(found.steps[at].costs), costs ?? {}, `deal ${kept.deal}, step ${at}`);
    assert.ok(review.steps.every(({ trick, like }, at) => !trick || like !== 'same' || found.steps[at].costs === null), `deal ${kept.deal}: counted without need`);
    const again = await lookedBack(deals.all()[nth], answer, undefined, { deals });
    assert.deepEqual(again.steps.map(({ like, costs, reached }) => [like, costs, reached]), review.steps.map(({ like, costs, reached }) => [like, costs, reached]), 'and the look back at it goes on from there to the same end');
  }
});
