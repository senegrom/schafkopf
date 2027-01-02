/** Your tips through 200 deals, from the first word to the last card, as the page's own adviser has them from the large network itself, and the reasons for them. It
 * answers some 1,400 questions here, for which it needs two or three minutes: with DEALS=20 it is a shorter look. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { Adviser } from '../src/lib/adviser.js';
import { strong } from '../src/lib/players.js';
import { moreOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { because } from '../src/lib/words.de.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { assertSo } from './fixtures/so.js';

const DEALS = Number(process.env.DEALS ?? 200), PASS = 32, PLAY = 33, KONTRA = 57;
const openIn = mask => [...mask.keys()].filter(move => mask[move]), best = (numbers, open) => open.reduce((best, move) => (numbers[move] > numbers[best] ? move : best));
/** How much it was for a yes as it was asked for that. */
const forYes = ({ ratings }) => 1 / (1 + Math.exp(ratings[PASS] - ratings[PLAY]));

test(`in ${DEALS} deals a tip is the open move that the large network rates highest, from the second trick on what counting makes of it by what the network says of the other hands, and the strong opponent does the same in your place; the reason for it is so, and changes nothing`, async t => {
  const { answer: asks } = await networkInNode('large'), said = new Map(), random = chance(21), { signal } = new AbortController();
  /** The network's answer, which is the same whenever the question is. */
  const answer = asked => {
    const key = createHash('sha256').update(asked.planes).update(asked.mask).digest('hex');
    if (!said.has(key)) said.set(key, asks(asked));
    return said.get(key);
  };
  const advise = adviceFrom({ network: { answer, status: { state: 'ready', part: 1 } }, reckoner: reckonerInNode }), opponent = strong(advise);
  let at = 0;
  /** What help may ask of a deal (`Seen` in types.ts): the engine has rules of thumb and players of its own, and none of them is asked for a tip. */
  const SEEN = ['question', 'ifYes', 'ifNo', 'beforeYes', 'beforeLead', 'position', 'counted', 'facts', 'strength', 'tally'];
  const asHelpSeesIt = deal => Object.fromEntries(SEEN.map(name => [name, (...given) => deal[name](...given)]));
  /** What the page's adviser tells of the position in which you are. */
  function tipFor(deal) {
    return new Promise(resolve => {
      const adviser = new Adviser({ advise, status: () => ({ state: 'ready', part: 1 }), when: () => 'immer', onChange: tip => { if (tip?.state === 'there' || tip?.missing) resolve(tip); } });
      adviser.look({ at: ++at, choices: deal.choices(), view: deal.view(), window: null }, { peek: read => read(asHelpSeesIt(deal)), hold() {}, tipped() {} });
    });
  }
  const seen = { say: 0, name: 0, kontra: 0, early: 0, late: 0, counted: 0, passed: 0, against: 0, earlier: 0, otherwise: 0 }, reasons = {};
  for (let number = 0; number < DEALS; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 85), isBold = number % 10 === 0;
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const { phase, won } = deal.view(), asked = deal.question(), open = openIn(asked.mask);
      if (turn > 0 || open.length < 2) { deal.play(turn > 0 ? deal.plain(random()) : open[0]); continue; }
      const { ratings: numbers, hands } = await answer(asked), first = best(numbers, open), before = deal.beforeYes(), where = `deal ${number}, ${phase} after ${won}`;
      const tip = await tipFor(deal), tricks = won.reduce((sum, tricks) => sum + tricks, 0);
      // Whoever has said yes where it all but surely says "Weiter" is told so, and has nothing from the strong opponent either.
      const yes = before ? forYes(await answer(before)) : 1;
      seen.against += Number(yes < .5 && yes >= .01);
      if (yes < .01) {
        assert.deepEqual([tip.state, tip.missing, tip.advice], ['none', 'passed', null], where);
        await assert.rejects(opponent(deal, signal), { missing: 'passed' });
        seen.passed += 1;
        deal.play(open[0]);
        continue;
      }
      // Asked for a Kontra or a Re once more it says what it would have said before the lead. The strong opponent goes by the second question alone, as nobody asks him that who has not said no to the first.
      const lead = deal.beforeLead(), its = lead && await answer(lead);
      if (lead && best(its.ratings, openIn(lead.mask)) === KONTRA) {
        const part = 1 / (1 + Math.exp(its.ratings[PASS] - its.ratings[KONTRA]));
        assert.deepEqual([tip.state, tip.advice.move, tip.advice.by, Math.abs(tip.advice.shares[0].part - part) < 1e-9, await opponent(deal, signal)], ['there', KONTRA, 'ki', true, first], where);
        seen.earlier += 1;
        seen.otherwise += Number(first === PASS);
        deal.play(PASS);
        continue;
      }
      const isCounted = phase === 'play' && tricks > 0, wanted = isCounted ? deal.best(open.toSorted((a, b) => numbers[b] - numbers[a]), hands).card : first;
      assert.deepEqual([tip.state, tip.advice?.move, tip.advice?.alone, await opponent(deal, signal)], ['there', wanted, first, wanted], where);
      if (first === PLAY) { const after = deal.ifYes(); assert.equal(tip.game.move, best((await answer(after)).ratings, openIn(after.mask)), where); }
      const { reason } = tip, state = { view: deal.view(), choices: deal.choices() }, sheet = moreOf(state, tip), without = moreOf(state, { ...tip, reason: null });
      if (reason) {
        assertSo(reason, wanted, deal, tip.game?.move);
        reasons[reason.rule] = (reasons[reason.rule] ?? 0) + 1;
        sheet.says.splice(sheet.says.indexOf(because(reason)), 1);
      }
      assert.deepEqual([sheet, Boolean(reason) && wanted !== first], [without, false], `${where}: all other lines, and none where counting has decided`);
      seen[phase === 'play' ? (isCounted ? 'late' : 'early') : phase === 're' || phase === 'tout' ? 'kontra' : phase] += 1;
      seen.counted += Number(wanted !== first);
      // In every tenth deal you say yes to whatever you are asked, and in two of three no to a Kontra and a Re.
      deal.play(isBold && phase === 'say' ? PLAY : wanted === KONTRA && number % 3 ? PASS : wanted);
    }
    deal.free();
  }
  const all = Object.values(reasons).reduce((sum, count) => sum + count, 0);
  t.diagnostic(`${said.size} questions: ${JSON.stringify(seen)}; ${all} reasons: ${JSON.stringify(reasons)}`);
  if (DEALS < 200) return;
  assert.ok(seen.say > 150 && seen.name > 15 && seen.kontra > 50 && seen.early > 100 && seen.late > 700 && seen.counted > 40 && seen.passed > 3 && seen.against > 0 && seen.earlier > 1 && seen.otherwise > 0, JSON.stringify(seen));
  assert.ok(all > 300 && Object.keys(reasons).length > 12, JSON.stringify(reasons));
});
