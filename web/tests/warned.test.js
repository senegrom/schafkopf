/** "nur warnen" and what each card costs beside a tip, with the large network itself over whole deals: at each of your cards every open one is lifted, and once the deal is over it is looked back at.
 * It loads that network, so it runs alone. DEALS=6 is what the checks have time for. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { Adviser } from '../src/lib/adviser.js';
import { pastOf } from '../src/lib/past.js';
import { strong } from '../src/lib/players.js';
import { moreOf, show } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { canPick } from '../src/lib/warn.js';
import { Deal } from './fixtures/engine.js';
import { chance, HELD } from './fixtures/evening.js';
import { lookedBack, reckoner } from './fixtures/looked-back.js';
import { networkInNode } from './fixtures/network-in-node.js';

const DEALS = Number(process.env.DEALS ?? 6), READY = { state: 'ready', part: 1 }, loose = words => words.replaceAll('\u00a0', ' ');
const sum = numbers => numbers.reduce((sum, number) => sum + number, 0), key = (...parts) => parts.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex');
/** The answer to the same question is the same, so nobody is asked it twice. */
function once(ask, nameOf) {
  const said = new Map();
  return (...asked) => { const name = nameOf(...asked); if (!said.has(name)) said.set(name, ask(...asked)); return said.get(name); };
}
/** What help may ask of a deal (`Seen` in types.ts). */
const SEEN = ['question', 'ifYes', 'ifNo', 'beforeYes', 'beforeLead', 'position', 'counted', 'facts', 'strength', 'tally'];

test(`in ${DEALS} deals you are warned of a card just where the look back tells later what it has cost, by the same number; behind the tip stands what the engine says of that very position; and the tip and the strong opponent are what they are without`, async t => {
  const { answer: asks } = await networkInNode('large'), answer = once(asks, ({ planes, mask }) => key(planes, mask)), random = chance(5), { signal } = new AbortController();
  const counted = what => once((...asked) => reckoner[what](...asked), ({ cards, moves }, order, hands) => key(JSON.stringify([cards, moves, order]), new Uint8Array(hands.buffer, hands.byteOffset, hands.byteLength)));
  const counter = { ...reckoner, best: counted('best'), apart: counted('apart') }, network = { answer, status: READY };
  const seen = { deals: 0, cards: 0, warned: 0, far: 0, played: 0, counted: 0, alike: 0, early: 0, earlyFar: 0 };
  /** What the adviser tells of this position, until nothing more is to come: with `tips` as they are set. Gives back a way to lift a card, and all that was told. */
  async function helpedAt(deal, tips) {
    const state = { stage: 'play', at: 1, deal: 1, totals: [0, 0, 0, 0], window: null, bill: null, stands: false, anew: false, choices: deal.choices(), view: deal.view() }, asked = [], told = [], answers = [];
    let tipped = 0, tip = null;
    const says = adviceFrom({ network, reckoner: { ...counter, apart: (...given) => { const answer = counter.apart(...given); asked.push(answer); return answer; } } }), advise = (...given) => { const answer = says(...given); answers.push(answer); return answer; };
    const session = { peek: read => read(Object.fromEntries(SEEN.map(name => [name, (...given) => deal[name](...given)]))), hold(_, on) { assert.ok(!on || tips !== 'warnen', 'nothing waits for a warning'); }, tipped() { tipped += 1; } };
    await new Promise(done => {
      const adviser = new Adviser({ advise, status: () => READY, when: () => tips, onChange(now) { tip = now; told.push(now.state); if (now.advice && (!now.weighing || tips !== 'warnen')) setTimeout(done, 0); } });
      session.adviser = adviser;
      adviser.look(state, session);
      // Where you could play a card before you have answered for Kontra there is no tip that comes by itself.
      if (canPick(state)) Promise.all(answers).then(() => { setTimeout(done, 0); });
    });
    await Promise.all(asked);
    await new Promise(done => { setTimeout(done, 0); });
    const settings = { tips, shares: false, tally: false, offered: 3, offeredIn: null };
    return { state, told, get tip() { return tip; }, get tipped() { return tipped; }, lift(card) { session.adviser.look(state, session, card); return show(state, { ...HELD, lifted: card, tip }, settings); }, adviser: session.adviser };
  }

  for (let number = 0; number < DEALS; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 29), opponent = strong(adviceFrom({ network, reckoner: counter })), warnings = new Map();
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const { phase, won, trick, hand } = deal.view(), choices = deal.choices();
      if (turn > 0 || phase !== 'play' || choices.length < 2) { deal.play(turn > 0 || choices.length > 1 ? await opponent(deal, signal) : choices[0]); continue; }
      const where = `deal ${number}, card ${deal.record().moves.length}`, tricks = sum(won), its = await opponent(deal, signal);
      const help = await helpedAt(deal, 'warnen');
      assert.ok(help.told.every(state => state !== 'there'), `${where}: ${help.told}`);
      const { advice, costs } = help.tip;
      assert.equal(advice.move, its, `${where}: the strong opponent plays there what he always plays`);
      seen.counted += Number(advice.by === 'counted');
      // It is what the engine says of this very deal, for the order and the hands of the network, by the scale of this trick.
      const { ratings, hands } = await answer(deal.question()), order = choices.toSorted((a, b) => ratings[b] - ratings[a] || a - b);
      if (tricks) {
        const PAID = [0, 70, 70, 70, 85, 85, 100][tricks], less = deal.apart([its, ...order.filter(card => card !== its)], hands), told = Object.fromEntries(less.map(({ card, less, error }) => { const points = Math.round(less * PAID / 100); return [card, points >= 2 && 2 * less >= 3 * error ? points : 0]; }));
        for (const { card, less: points } of less) if (Math.abs(points) < 1e-9 && hand.includes(card)) seen.alike += 1;
        assert.deepEqual(costs, told, where);
      } else assert.equal(costs, null, where);
      // Every card that may go is lifted, one after another. The line says what it costs, or what it always says.
      const said = new Map();
      for (const card of choices) {
        const { line, ask, flags, tip } = help.lift(card), [, points] = /^Kostet im Schnitt ([\d.]+) Punkte$/.exec(loose(line)) ?? [], isFar = line === 'Die KI rät ab';
        said.set(card, points ? Number(points.replace('.', '')) : isFar ? 'far' : null);
        assert.ok(points || isFar || line.startsWith('Nochmal tippen: '), `${where}: ${line}`);
        const isWarned = [...said.values()].some(Boolean);
        assert.deepEqual([ask?.words ?? null, flags, tip, help.tipped, help.tip.state], [isWarned ? 'Tipp' : null, {}, '', Number(isWarned), 'quiet'], `${where}: the card of the KI is shown nowhere`);
      }
      // The same position with a tip: word for word what it was, and behind it stands for each card what whoever lifts it is told.
      const always = await helpedAt(deal, 'immer');
      assert.deepEqual([always.told.at(-1), always.tip.costs, always.tip.weighing], ['there', null, false], `${where}: nobody has asked for more`);
      const { costs: _costs, state: _state, isWarned: _isWarned, ...bare } = help.tip, { costs: _none, state: _there, isWarned: _never, ...tip } = always.tip;
      assert.deepEqual(bare, tip, where);
      const { rows, costs: stands } = moreOf(help.state, help.tip);
      assert.equal(stands, tricks ? 'there' : null);
      if (tricks) assert.deepEqual(rows.map(({ card, less }) => [card, less]).toSorted(([a], [b]) => a - b), choices.map(card => [card, card === its ? null : said.get(card) ?? 0]).toSorted(([a], [b]) => a - b), where);
      seen.cards += choices.length;
      for (const warning of said.values()) { seen.warned += Number(typeof warning === 'number'); seen.far += Number(warning === 'far'); }
      // You play something else than the KI more often than not, for the look back to have something to say.
      const others = choices.filter(card => said.get(card)), card = random() < .5 && others.length ? others[Math.floor(random() * others.length)] : random() < .5 ? its : choices[Math.floor(random() * choices.length)];
      warnings.set(deal.record().moves.length, said);
      assert.ok(trick === null || trick.cards[0] === null);
      deal.play(card);
    }
    const { cards, moves } = deal.record(), bill = deal.bill(), kept = { deal: number + 1, seat: number % 4, cards, moves, paid: bill?.paid[0] ?? 0, tipped: false, found: null };
    deal.free();
    if (!bill || !warnings.size) continue;
    seen.deals += 1;
    const review = await lookedBack(kept, answer, counter), steps = review.steps.filter(({ kind }) => kind === 'card');
    assert.deepEqual(steps.map(({ at }) => at), [...warnings.keys()], `deal ${number}: every card for which there was a choice`);
    for (const step of steps) {
      const said = warnings.get(step.at), where = `deal ${number}, card ${step.at}`, nth = review.steps.indexOf(step);
      assert.deepEqual(new Set(step.open), new Set(said.keys()));
      assert.equal(step.like === 'far', Boolean(said.get(step.move)), `${where}: the card that was played is marked just where there was a warning of it`);
      seen.played += Number(step.like === 'far');
      if (!step.trick) continue;
      // Each card that one asks about there has the same number as the one that was lifted.
      for (const card of step.open) {
        const words = loose(pastOf({ ...review, on: nth }, card, READY).says.map(({ words }) => words).join(' ')), [, points] = /Im Schnitt ([\d.]+) Punkte mehr\./.exec(words) ?? [];
        assert.equal(points ? Number(points.replace('.', '')) : null, said.get(card), `${where}: ${card}, ${words}`);
      }
    }
  }
  // Whoever could play a card already as he is asked for Kontra is warned of just those there of which he is warned after his "Nein", if nobody doubles.
  for (let number = 0; number < 5 * DEALS; number += 1) {
    const deal = Deal.fresh(RULES, number % 2, number, 31), opponent = strong(adviceFrom({ network, reckoner: counter })), warnedOf = help => help.state.choices.filter(move => move < 32 && help.lift(move).line === 'Die KI rät ab');
    let early = null;
    for (let turn = deal.turn(); turn >= 0 && !(turn === 0 && deal.view().phase === 'play'); turn = deal.turn()) {
      const { phase } = deal.view(), isAsked = phase === 'kontra' || phase === 're';
      if (turn === 0 && canPick({ choices: deal.choices() })) {
        const help = await helpedAt(deal, 'warnen');
        early = warnedOf(help);
        assert.deepEqual([help.tip.advice, help.tip.state, help.tip.isWarned], [null, 'none', early.length > 0], 'nothing is said of the word');
      }
      deal.play(isAsked ? 32 : await opponent(deal, signal));
    }
    if (early && deal.choices().length > 1) {
      assert.deepEqual(early, warnedOf(await helpedAt(deal, 'warnen')), `deal ${number}`);
      seen.early += 1;
      seen.earlyFar += early.length;
    }
    deal.free();
  }
  t.diagnostic(JSON.stringify(seen));
  if (DEALS < 6) return;
  assert.ok(seen.deals > 4 && seen.cards > 80 && seen.warned > 15 && seen.far > 5 && seen.played > 6 && seen.counted > 0 && seen.alike > 5 && seen.early > 5 && seen.earlyFar > 5, JSON.stringify(seen));
});
