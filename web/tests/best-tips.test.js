/** Your tips through 200 deals, from the first word to the last card, as the page's own adviser has them from the large network itself and from the engine that
 * counts. It answers some 1,800 questions here, for which it needs about three minutes: with DEALS=20 it is a shorter look. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { Adviser } from '../src/lib/adviser.js';
import { strong } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';

const DEALS = Number(process.env.DEALS ?? 200), PASS = 32, PLAY = 33, KONTRA = 57;
const openIn = mask => [...mask.keys()].filter(move => mask[move]), best = (numbers, open) => open.reduce((best, move) => (numbers[move] > numbers[best] ? move : best));

test(`in ${DEALS} deals a tip is the open move that the large network rates highest, from the third trick on what counting makes of it, and the strong opponent does the same in your place`, async t => {
  const { answer: asks } = await networkInNode('large'), said = new Map(), random = chance(21), { signal } = new AbortController();
  /** The network's answer, which is the same whenever the question is. */
  const answer = asked => {
    const key = createHash('sha256').update(asked.planes).update(asked.mask).digest('hex');
    if (!said.has(key)) said.set(key, asks(asked));
    return said.get(key);
  };
  const advise = adviceFrom({ network: { answer, status: { state: 'ready', part: 1 } }, reckoner: reckonerInNode }), opponent = strong(advise), ratings = async asked => (await answer(asked)).ratings;
  let at = 0;
  /** What help may ask of a deal (`Seen` in types.ts): the engine has rules of thumb and players of its own, and none of them is asked for a tip. */
  const SEEN = ['question', 'ifYes', 'beforeYes', 'position', 'counted', 'facts', 'strength'];
  const asHelpSeesIt = deal => Object.fromEntries(SEEN.map(name => [name, (...given) => deal[name](...given)]));
  /** What the page's adviser tells of the position in which you are. */
  function tipFor(deal) {
    return new Promise(resolve => {
      const adviser = new Adviser({ advise, status: () => ({ state: 'ready', part: 1 }), when: () => 'immer', onChange: tip => { if (tip?.state === 'there' || tip?.missing) resolve(tip); } });
      adviser.look({ at: ++at, choices: deal.choices(), view: deal.view(), window: null }, { peek: read => read(asHelpSeesIt(deal)), hold() {}, tipped() {} });
    });
  }
  const seen = { say: 0, name: 0, kontra: 0, early: 0, late: 0, counted: 0, passed: 0 };
  for (let number = 0; number < DEALS; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 78), isBold = number % 10 === 0;
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const { phase, won } = deal.view(), asked = deal.question(), open = openIn(asked.mask);
      if (turn > 0 || open.length < 2) { deal.play(turn > 0 ? deal.plain(random()) : open[0]); continue; }
      const numbers = await ratings(asked), first = best(numbers, open), before = deal.beforeYes(), where = `deal ${number}, ${phase} after ${won}`;
      const tip = await tipFor(deal), tricks = won.reduce((sum, tricks) => sum + tricks, 0);
      // Whoever has said yes against it is told that it would have passed, and has nothing from the strong opponent either.
      if (before && best(await ratings(before), openIn(before.mask)) === PASS) {
        assert.deepEqual([tip.state, tip.missing, tip.advice], ['none', 'passed', null], where);
        await assert.rejects(opponent(deal, signal), { missing: 'passed' });
        seen.passed += 1;
        deal.play(open[0]);
        continue;
      }
      const isCounted = phase === 'play' && tricks > 1, wanted = isCounted ? deal.best(open.toSorted((a, b) => numbers[b] - numbers[a]), (await answer(asked)).hands).card : first;
      assert.deepEqual([tip.state, tip.advice?.move, tip.advice?.alone, await opponent(deal, signal)], ['there', wanted, first, wanted], where);
      if (first === PLAY) { const after = deal.ifYes(); assert.equal(tip.game.move, best(await ratings(after), openIn(after.mask)), where); }
      seen[phase === 'play' ? (isCounted ? 'late' : 'early') : phase === 're' || phase === 'tout' ? 'kontra' : phase] += 1;
      seen.counted += Number(wanted !== first);
      // In every tenth deal you say yes to whatever you are asked.
      deal.play(isBold && phase === 'say' ? PLAY : wanted === KONTRA && isBold ? PASS : wanted);
    }
    deal.free();
  }
  t.diagnostic(`${said.size} questions: ${JSON.stringify(seen)}`);
  if (DEALS < 200) return;
  assert.ok(seen.say > 150 && seen.name > 15 && seen.kontra > 50 && seen.early > 200 && seen.late > 500 && seen.counted > 20 && seen.passed > 3, JSON.stringify(seen));
});
