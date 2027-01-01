import assert from 'node:assert/strict';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { Adviser } from '../src/lib/adviser.js';
import { strong } from '../src/lib/players.js';
import { Reckoner } from '../src/lib/reckoner.js';
import { gameOf } from '../src/lib/screen.js';
import { cards } from './fixtures/cards.js';
import { clockFor, settled } from './fixtures/clock.js';
import { CARDS, chance, doubles, plain, playOut, record, sitDown } from './fixtures/evening.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { MadeUpNetwork } from './fixtures/made-up-network.js';
import { leaves, MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { dealAt } from './fixtures/position.js';
import { browser } from './fixtures/storage.js';

const [WEITER, SPIELE, KONTRA] = [32, 33, 57], NEIN = WEITER, RUF_EICHEL = 34, RUF_GRAS = 35, RUF_SCHELLEN = 36, WENZ = 37, HERZ_TOUT = 55;
// The deals of session.test.js. In the first Resi has named her game and you may say Kontra, for which there is a time. In the second you lead, so there is
// none, and may play a card instead. In the third you have led and taken the first trick.
const YOU_GIVE = { seat: 3, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_GRAS] };
const YOU_LEAD = { seat: 0, moves: [WEITER, SPIELE, WEITER, WEITER, RUF_SCHELLEN] };
const SECOND_TRICK = { ...YOU_LEAD, moves: [...YOU_LEAD.moves, NEIN, NEIN, NEIN, NEIN, 0, NEIN, NEIN, NEIN, NEIN, 8, 16, 24] };

test.afterEach(() => {
  const { alive } = MadeUpDeal;
  MadeUpDeal.alive = 0;
  assert.equal(alive, 0, 'every deal is given back');
});

/** A page at the table, `then` this much later. */
async function open(clock, saved, { then = 0, ...options } = {}) {
  const page = await sitDown(clock, { saved: record(saved), ...options });
  clock.pass(then);
  return page;
}
/** The network answers so many questions, each with so much for these moves. */
async function answer({ network }, ...says) {
  for (const parts of says) {
    network.left[0].say(parts);
    await settled();
  }
}
async function fail({ network }, missing) {
  network.left[0].fail(missing);
  await settled();
}
const stands = ({ tip }) => tip && `${tip.state} ${tip.missing}`;
const told = ({ tips }) => tips.map(({ tip }) => stands({ tip }));

test('without help nothing is asked, nothing is told, and a wish for a tip is nothing', async t => {
  const clock = clockFor(t), page = await open(clock);
  page.adviser.want();
  playOut(clock, page);
  assert.deepEqual([page.network.asked, page.tips], [[], []]);
  page.close();
});

test('on request nothing is asked before you ask, then the network once, and what it says is the tip, with what the engine says of the card', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'wunsch' }), { at, choices } = page.state, { moves } = page.saved;
  const [first, second, third] = choices;
  clock.pass(60_000);
  assert.deepEqual([page.network.asked.length, told(page), page.tip.at], [0, ['none null'], at]);
  page.adviser.want();
  page.adviser.want();
  assert.deepEqual(page.network.asked.map(({ rank, open }) => [rank, open]), [[1, choices.toSorted((a, b) => a - b)]], 'a tip after the table');
  await answer(page, { [second]: .57, [first]: .35, [third]: .08 });
  const { advice, ...tip } = page.tip, there = { about: 'safe', who: [], count: 0, over: null, ours: null, there: [0, 0, 0, 2, 3, 4, 10, 11][second & 7], does: [] };
  assert.deepEqual(tip, { at, state: 'there', missing: null, game: null, facts: there, hand: null, second: null, reason: null, weighing: false, costs: null, against: [], isWarned: false });
  assert.deepEqual([advice.move, advice.alone, advice.by, advice.shares.length], [second, second, 'ki', choices.length]);
  assert.deepEqual(advice.shares.slice(0, 3).map(({ move, part }) => [move, Math.round(part * 100)]), [[second, 57], [first, 35], [third, 8]]);
  page.adviser.want();
  clock.pass(60_000);
  assert.deepEqual([page.network.asked.length, told(page)], [1, ['none null', 'there null']]);
  assert.deepEqual([page.saved, page.state.choices], [{ ...record(SECOND_TRICK), moves, tipped: true }, choices], 'and it plays nothing');
  page.close();
});

test('the button says that a tip was asked for only where that takes longer than a fifth of a second', async t => {
  const clock = clockFor(t);
  for (const [ms, wanted] of [[199, ['none null', 'there null']], [200, ['none null', 'asked null', 'there null']], [4000, ['none null', 'asked null', 'there null']]]) {
    const page = await open(clock, SECOND_TRICK, { tips: 'wunsch' }), [card] = page.state.choices;
    page.adviser.want();
    clock.pass(ms);
    // Whoever presses once more changes nothing.
    page.adviser.want();
    await answer(page, { [card]: 1 });
    clock.pass(5000);
    assert.deepEqual([told(page), page.network.asked.length, new Set(page.tips.map(({ tip }) => tip.at)).size], [wanted, 1, 1], `after ${ms} ms`);
    page.close();
  }
});

test('"immer" asks at every decision of yours by itself, once, and wherever there is a choice', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { tips: 'immer', players: [null, plain, doubles, plain], random: chance(3) }), decisions = new Set();
  for (let ms = 0; page.state.deal < 5 && ms < 400_000; ms += 100) {
    const { at, choices, view: { phase }, stage } = page.state, isQuestion = ['kontra', 're'].includes(phase), open = isQuestion ? choices.filter(move => move >= NEIN) : choices;
    if (open.length > 1) {
      decisions.add(at);
      const questions = page.network.left.map(question => question.open);
      // Whoever names a game is asked first whether he would play at all.
      if (questions.length) assert.deepEqual(questions, [phase === 'name' ? [WEITER, SPIELE] : open.toSorted((a, b) => a - b)]);
      // The word first, and then the game that it would be.
      while (page.network.left.length) await answer(page, { [open.at(-1)]: 1, [RUF_EICHEL]: 1, [SPIELE]: 1 });
      assert.deepEqual([page.tip.at, page.tip.state, open.includes(page.tip.advice.move)], [at, 'there', true]);
    } else assert.deepEqual([page.network.left.length, stands(page)], [0, choices.length === 1 ? 'none single' : 'none turn'], phase);
    if (choices.length) page.session.choose(open.at(-1) ?? choices[0]);
    if (stage === 'bill') page.session.next();
    clock.pass(100);
  }
  assert.equal(page.state.deal, 5);
  const words = page.network.asked.filter(({ open }) => open.includes(SPIELE)).length;
  assert.ok(decisions.size > 30 && words > 2, `${decisions.size} decisions, ${words} words`);
  assert.equal(page.tips.filter(({ tip }) => tip.state === 'there').length, decisions.size);
  page.close();
});

/** Your eight are the Eichel: as in a Rufspiel the Ober and the Unter are trumps, and in a Wenz the Unter alone. */
const AS_IN_A_RUFSPIEL = { trumps: 2, ober: 1, unter: 1, saus: 1, free: [1, 3] }, IN_A_WENZ = { trumps: 1, ober: 0, unter: 1, saus: 1, free: [1, 2, 3] };

test('with "Ich spiele" the network is asked a second time, for the game that it would be, and your hand is told in that', async t => {
  const clock = clockFor(t), page = await open(clock, {}, { tips: 'wunsch', then: 600 });
  page.adviser.want();
  assert.deepEqual(page.network.left.map(({ open }) => open), [[WEITER, SPIELE]]);
  await answer(page, { [SPIELE]: .9, [WEITER]: .1 });
  assert.deepEqual([page.network.left.map(({ open, rank }) => [open.includes(SPIELE), open.includes(WENZ), rank]), stands(page)], [[[false, true, 1]], 'none null'], 'the game is still to come');
  await answer(page, { [WENZ]: .8, [RUF_GRAS]: .2 });
  const { advice, game, hand, facts } = page.tip;
  assert.deepEqual([advice.move, advice.by, game.move, game.alone, game.by, game.shares[1].move, facts, hand], [SPIELE, 'ki', WENZ, WENZ, 'ki', RUF_GRAS, null, IN_A_WENZ]);
  page.close();
});

test('with "Weiter" no game is meant: nobody is asked for one, and your hand is told as it lies there, whoever plays already', async t => {
  const clock = clockFor(t);
  // You speak first; or Resi plays already.
  for (const saved of [{}, { seat: 1, moves: [SPIELE] }]) {
    const page = await open(clock, { ...saved, cards: saved.seat ? [...CARDS.slice(8, 16), ...CARDS.slice(0, 8), ...CARDS.slice(16)] : CARDS }, { tips: 'immer', then: 900 });
    await answer(page, { [WEITER]: .9, [SPIELE]: .1 });
    const { advice, game, hand } = page.tip;
    assert.deepEqual([stands(page), advice.move, game, hand, page.network.asked.length], ['there null', WEITER, null, AS_IN_A_RUFSPIEL, 1]);
    page.close();
  }
});

test('what the KI says is the tip also with a hand that is too thin for a Rufspiel by the rules of thumb', async t => {
  const thin = [0, 1, 2, 3, 5, 6, 7, 8], clock = clockFor(t), page = await open(clock, { cards: [...thin, ...CARDS.filter(card => !thin.includes(card))] }, { tips: 'immer', then: 600 });
  await answer(page, { [SPIELE]: .55, [WEITER]: .45 }, { [RUF_GRAS]: 1 });
  const { advice, game, hand, second } = page.tip;
  assert.deepEqual([advice.move, advice.alone, advice.by, game.move, hand.trumps, second], [SPIELE, SPIELE, 'ki', RUF_GRAS, 1, WEITER]);
  page.close();
});

test('whoever has to name a game with a hand on which the KI all but surely passes has no tip and hears why, it is asked no second time, and nothing is written down', async t => {
  const clock = clockFor(t), named = { seat: 0, moves: [SPIELE, WEITER, WEITER, WEITER] }, PASSES = { [SPIELE]: .005, [WEITER]: .995 }, YES = { [SPIELE]: .2, [WEITER]: .8 };
  for (const tips of ['wunsch', 'immer']) {
    const page = await open(clock, named, { tips }), { network } = page;
    assert.equal(page.state.view.phase, 'name');
    if (tips === 'wunsch') page.adviser.want();
    assert.deepEqual(network.left.map(({ open, rank }) => [open, rank]), [[[WEITER, SPIELE], 1]], 'what it would have said to the question before');
    await answer(page, PASSES);
    assert.deepEqual([stands(page), page.tip.advice, page.tip.hand, page.saved.tipped, network.asked.length], ['none passed', null, null, undefined, 1]);
    page.adviser.want();
    page.look();
    for (const on of [true, false]) page.session.hold('sheet', on);
    await settled();
    assert.deepEqual([stands(page), network.asked.length], ['none passed', 1], 'the same question would have the same answer');
    // Once the network is there again it is asked again.
    network.stand('loading', .5);
    assert.equal(stands(page), 'none loading');
    network.stand('ready');
    // With a hand on which it plays now and then the tip is its first choice, also a Tout.
    await answer(page, YES, { [HERZ_TOUT]: .52, [WENZ]: .48 });
    const { advice, second, hand } = page.tip;
    assert.deepEqual([stands(page), advice.move, advice.by, second, hand.trumps, page.saved.tipped, network.asked.length], ['there null', HERZ_TOUT, 'ki', WENZ, 2, true, 3]);
    page.close();
  }
});

/** The adviser alone, without a session: `tip` is what he has told last. */
function alone(reckoner = new MadeUpReckoner(leaves)) {
  const page = { network: new MadeUpNetwork(), reckoner, tip: null }, { network } = page;
  page.adviser = new Adviser({ advise: adviceFrom({ network, reckoner }), status: () => network.status, when: () => 'immer', onChange: tip => { page.tip = tip; } });
  return page;
}

test('what a card does is told by all that can be concluded while you count, and else as a tip has always told it', async t => {
  clockFor(t);
  // The Eichel-Sau is with the one on the left, who alone can have her, and he has to bring her: only whoever counts is told so.
  const position = { seat: 3, plays: 2, game: 'E', hand: 'EO GU GA H7 E7 E8 SU SA', played: 'E10 EK' }, [E7, E8] = cards('E7 E8'), told = [];
  for (const isOn of [false, true, undefined]) {
    const network = new MadeUpNetwork(), deal = dealAt(position);
    let tip = null;
    const adviser = new Adviser({ advise: adviceFrom({ network, reckoner: new MadeUpReckoner(leaves) }), status: () => network.status, when: () => 'immer', ...isOn !== undefined && { counts: () => isOn }, onChange: one => { tip = one; } });
    adviser.look({ at: 1, choices: deal.choices(), window: null, view: deal.view() }, { peek: read => read(deal), hold() {}, tipped() {} });
    await answer({ network }, { [E7]: .9, [E8]: .1 });
    assert.deepEqual(tip.facts, deal.facts(E7, isOn ?? false));
    told.push([tip.facts.about, tip.facts.who]);
    adviser.drop();
    deal.free();
  }
  assert.deepEqual(told, [['misses', [1]], ['comes', []], ['misses', [1]]]);
});

test('why the KI does so comes with the tip where a rule of thumb says it, and the tip and all else of it are the same without', async t => {
  const clock = clockFor(t);
  /** What is told in this position as the KI is so much for these moves, one question after another. */
  async function tipFor(position, ...says) {
    const page = alone(), deal = dealAt(position);
    page.adviser.look({ at: 1, choices: deal.choices(), window: null, view: deal.view() }, { peek: read => read(deal), hold() {}, tipped() {} });
    await answer(page, ...says);
    const { tip } = page;
    page.adviser.drop();
    deal.free();
    return tip;
  }
  const [H7, SU, E9] = cards('H7 SU E9'), youPlay = { seat: 2, plays: 2, game: 'E', hand: 'GO HO EU SU H10 H7 SA E9', played: 'S8 SA S7 SK' }, asked = { seat: 1, asks: 'say', hand: 'EO HO EU SU HA H8 G9 S7' };
  const [clear, open] = [await tipFor(youPlay, { [H7]: .6, [SU]: .36, [E9]: .04 }), await tipFor(youPlay, { [H7]: .6, [SU]: .22, [E9]: .18 })];
  assert.deepEqual([clear.reason, open.reason, clear.advice.move], [{ rule: 'draws' }, null, H7]);
  assert.deepEqual({ ...clear, advice: null, reason: null }, { ...open, advice: null });
  // Which game it would be tells whether the trumps are enough for it.
  assert.deepEqual([(await tipFor(asked, { [SPIELE]: 1 }, { [RUF_GRAS]: 1 })).reason, (await tipFor(asked, { [SPIELE]: 1 }, { [WENZ]: 1 })).reason, (await tipFor({ ...asked, hand: 'EU H9 H7 EA E8 GK S10 S9' }, { [WEITER]: 1 })).reason], [{ rule: 'strong', class: 1 }, null, { rule: 'weak', count: 3 }]);
  assert.equal(clock.timers, 0);
});

test('with everything that is said comes your hand in the game that is named, or that you would name', async t => {
  const clock = clockFor(t), hands = [];
  /** At a table where this is asked. */
  async function tipFor({ phase, choices, game = null }, ...says) {
    const page = alone(), asks = isOpen => ({ planes: new Uint8Array(1), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(isOpen(move))) });
    const seen = { question: () => asks(move => choices.includes(move)), ifYes: () => asks(move => move >= 34 && move < 57), beforeYes: () => null, beforeLead: () => null, position: () => null, counted: ([first]) => first, tally: () => null, facts: () => null, strength: n => { hands.push(n); return {}; } };
    page.adviser.look({ at: 1, choices, window: null, view: { phase, game, hand: [], trumps: [], holder: null, declarer: null, partner: null, won: [0, 0, 0, 0] } }, { peek: read => read(seen), hold() {}, tipped() {} });
    await answer(page, ...says);
    page.adviser.drop();
    return hands.pop();
  }
  const GAMES = [0, 1, 2, 3, 9, 10, 11, 12, 13, 19, 20, 21, 22];
  for (const n of GAMES) {
    assert.equal(await tipFor({ phase: 'say', choices: [WEITER, SPIELE] }, { [SPIELE]: 1 }, { [34 + n]: 1 }), n);
    assert.equal(await tipFor({ phase: 'name', choices: GAMES.map(game => 34 + game) }, { [34 + n]: 1 }), n);
    for (const [phase, move] of [['kontra', KONTRA], ['kontra', NEIN], ['re', KONTRA]]) assert.equal(await tipFor({ phase, choices: [NEIN, KONTRA], game: gameOf(n) }, { [move]: 1 }), n, `${phase} in game ${n}`);
    // In a question for a Tout your game is no Tout yet, whatever the tip is.
    if (n >= 3 && n < 13) for (const move of [NEIN, 44 + n]) assert.equal(await tipFor({ phase: 'tout', choices: [NEIN, 44 + n], game: gameOf(n) }, { [move]: 1 }), n);
  }
  assert.equal(clock.timers, 0);
});

test('a card is counted out for the tip after the table, the button says that you wait for it as for the network, and what comes of it is the tip', async t => {
  const clock = clockFor(t), third = { ...SECOND_TRICK, moves: [...SECOND_TRICK.moves, 1, 9, 17, 25] };
  for (const [ms, wanted] of [[50, ['none null', 'there null']], [1000, ['none null', 'asked null', 'there null']]]) {
    const reckoner = new MadeUpReckoner(), page = await open(clock, third, { tips: 'wunsch', reckoner }), { choices } = page.state, [first, second, other] = choices;
    page.adviser.want();
    clock.pass(100);
    await answer(page, { [second]: .5, [first]: .3, [other]: .2 });
    const [question] = reckoner.left, { rank, order, position } = question;
    assert.deepEqual([reckoner.asked.length, rank, order.slice(0, 3), position.moves], [1, 1, [second, first, other], third.moves]);
    clock.pass(ms);
    // Whoever presses once more changes nothing.
    page.adviser.want();
    question.say({ card: other, second: null });
    await settled();
    const { advice, facts, second: next } = page.tip;
    assert.deepEqual([told(page), advice.move, advice.by, advice.alone, next, facts !== null], [wanted, other, 'counted', second, null, true]);
    assert.deepEqual([page.network.asked.length, reckoner.asked.length, page.saved.tipped], [1, 1, true]);
    page.close();
  }
  // You play before it has come: nobody needs it any more, and nothing is told of it.
  const reckoner = new MadeUpReckoner(), page = await open(clock, third, { tips: 'immer', reckoner }), [card] = page.state.choices;
  await answer(page, { [card]: 1 });
  const [question] = reckoner.left, { at } = page.state;
  page.session.choose(card);
  await settled();
  assert.deepEqual([question.signal.aborted, reckoner.left.length, page.tips.some(({ tip }) => tip.at === at && tip.state === 'there'), page.saved.tipped], [true, 0, false, undefined]);
  page.close();
});

test('whoever plays while his tip is being counted out keeps the next opponent waiting for his network and his own counting alone, as another worker starts beside these', async t => {
  // As on a slow phone: a worker takes so long to start, the network to answer, and the opponent's card to be counted out.
  const START = 450, NETWORK = 520, COUNTS = 100, FOR_LONG = 3000, clock = clockFor(t), born = [];
  class Slow {
    from = clock.now + START; hasEnded = false;
    constructor() { born.push(this); }
    postMessage({ id, order: [card] }) {
      setTimeout(() => { if (!this.hasEnded) this.onmessage({ data: { id, answer: { card, second: null } } }); }, Math.max(0, this.from - clock.now) + (born.length > 1 ? COUNTS : FOR_LONG));
    }
    terminate() { this.hasEnded = true; }
  }
  const network = new MadeUpNetwork('ready'), reckoner = new Reckoner(() => new Slow()), opponent = strong(adviceFrom({ network, reckoner }));
  const page = await open(clock, { ...SECOND_TRICK, moves: [...SECOND_TRICK.moves, 1, 9, 17, 25] }, { tips: 'immer', pace: 'flott', network, reckoner, players: [null, opponent, opponent, opponent] }), [card] = page.state.choices;
  await answer(page, { [card]: 1 });
  clock.pass(1000);
  assert.deepEqual([born.length, page.tip.state], [1, 'asked']);
  const { length } = page.saved.moves, since = clock.now;
  page.session.choose(card);
  await settled();
  clock.pass(NETWORK);
  await answer(page, { [network.left[0].open[0]]: 1 });
  while (page.saved.moves.length < length + 2 && clock.now - since < 5000) { clock.pass(10); await settled(); }
  assert.deepEqual([clock.now - since, born.map(({ hasEnded }) => hasEnded)], [NETWORK + COUNTS, [true, false]]);
  page.close();
  reckoner.stop();
});

test('where nobody counts for the tip in time the engine on the page does it, and you hear nothing of that', async t => {
  const clock = clockFor(t), third = { ...SECOND_TRICK, moves: [...SECOND_TRICK.moves, 1, 9, 17, 25] };
  for (const missing of ['failed', 'late', 'off']) {
    const reckoner = new MadeUpReckoner(), page = await open(clock, third, { tips: 'immer', reckoner }), [first, second] = page.state.choices;
    await answer(page, { [second]: .52, [first]: .48 });
    reckoner.left[0].fail(missing);
    await settled();
    assert.deepEqual([stands(page), page.tip.advice.move, page.tip.advice.by, page.tip.second], ['there null', second, 'ki', first], missing);
    page.close();
  }
});

test('the second choice of the KI is told if it is nearly as much for that, unless counting would play another card in its place as well', async t => {
  const clock = clockFor(t), [GU, H8, HA, S9] = [11, 17, 23, 26], view = { phase: 'play', game: { kind: 'solo', suit: 2, tout: false }, declarer: 1, partner: null, holder: 1, yes: null, trick: null, won: [2, 2, 0, 0], trumps: [11, 23, 17], hand: [GU, H8, HA, S9] };
  /** What the network says of the other hands. */
  const HANDS = Float32Array.from({ length: 96 }, (_, at) => at % 3);
  /** Your lead in the fifth trick, for the engine on the page. What is counted out in place of a card stands in `counted`, and `orders` holds every order that came
   * to be counted, always by what the network says of the other hands. */
  async function second(says, counted = {}, choices = view.hand) {
    const page = alone(), orders = [], asks = open => ({ planes: new Uint8Array(1), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(open.includes(move))) });
    const seen = { question: () => asks(choices), ifYes: () => asks([RUF_EICHEL, WENZ]), beforeYes: () => null, beforeLead: () => null, position: () => null, counted: (order, hands) => { assert.equal(hands, HANDS); orders.push(order); return counted[order[0]] ?? order[0]; }, tally: () => null, facts: () => null, strength: () => ({}) };
    page.adviser.look({ at: 1, choices, window: null, view }, { peek: read => read(seen), hold() {}, tipped() {} });
    page.network.left[0].say(says, HANDS);
    await settled();
    const { state, advice, second } = page.tip;
    page.adviser.drop();
    return [state, advice.move, advice.by, second, orders];
  }
  const SAYS = { [S9]: .5, [H8]: .4, [GU]: .06, [HA]: .04 }, order = [S9, H8, GU, HA];
  assert.deepEqual(await second(SAYS), ['there', S9, 'ki', H8, [order, [H8, S9, GU, HA]]], 'each is counted as if it came first');
  assert.deepEqual(await second(SAYS, { [H8]: HA }), ['there', S9, 'ki', null, [order, [H8, S9, GU, HA]]]);
  assert.deepEqual(await second(SAYS, { [S9]: H8 }), ['there', H8, 'counted', null, [order]], 'where counting has decided the second is no matter');
  assert.deepEqual(await second({ ...SAYS, [H8]: .38 }), ['there', S9, 'ki', null, [order]], 'nor is one that is farther behind, and nobody counts for it');
  assert.deepEqual((await second({ [WEITER]: .55, [SPIELE]: .45 }, {}, [WEITER, SPIELE])).slice(0, 4), ['there', WEITER, 'ki', SPIELE]);
  assert.equal(clock.timers, 0);
});

test('in a question for Kontra a card that you could play already is no answer, also where it is all that you could do', async t => {
  const clock = clockFor(t), page = await open(clock, YOU_LEAD, { tips: 'immer' });
  assert.equal(page.state.choices.length, 10);
  assert.deepEqual(page.network.left.map(({ open }) => open), [[NEIN, KONTRA]]);
  await answer(page, { [NEIN]: 1 });
  assert.deepEqual([page.tip.advice.shares.length, page.tip.facts, page.tip.hand.trumps], [2, null, 2]);
  page.close();
  // You play yourself, so only the others can say Kontra. While the game is held your cards are open and your "Nein" is not given yet.
  const yours = await open(clock, { seat: 0, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_GRAS] }, { tips: 'immer', isHidden: true });
  assert.deepEqual([yours.state.view.phase, yours.state.choices.length, yours.network.asked.length, stands(yours)], ['kontra', 8, 0, 'none turn']);
  yours.session.hold('away', false);
  await settled();
  assert.deepEqual([yours.state.view.phase, yours.network.left.length], ['play', 1]);
  yours.close();
});

// ---- Every reason why there is no tip.

test('nothing can be asked where a single card may go, or where it is not your turn', async t => {
  // Resi leads the Gras-Acht, of which you have one, to the second trick.
  const yours = [9, 1, 2, 3, 4, 5, 6, 7], hers = [8, 10, 11, 12, 13, 14, 15, 0], clock = clockFor(t);
  const saved = { seat: 3, cards: [...hers, ...CARDS.slice(16), ...yours], moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN, NEIN, 8, NEIN, NEIN, NEIN, NEIN, 16] };
  for (const tips of ['wunsch', 'immer']) {
    const page = await open(clock, saved, { tips });
    page.adviser.want();
    assert.deepEqual([stands(page), page.state.choices], ['none turn', []]);
    clock.pass(700);
    page.adviser.want();
    assert.deepEqual([stands(page), page.state.choices], ['none single', [9]]);
    clock.pass(10_000);
    assert.deepEqual([page.network.asked.length, told(page)], [0, ['none turn', 'none single']]);
    page.close();
  }
});

test('while the network is on its way, or lets itself be missed, there is no tip and why; once it is there it comes by itself for whoever has asked for one, and with "immer"', async t => {
  const clock = clockFor(t);
  for (const [tips, isWished] of [['wunsch', true], ['wunsch', false], ['immer', true], ['immer', false]]) {
    const network = new MadeUpNetwork('off'), page = await open(clock, SECOND_TRICK, { tips, network }), [card] = page.state.choices, wish = () => { if (isWished) page.adviser.want(); };
    wish();
    assert.equal(stands(page), 'none off');
    for (const part of [0, .41, .99]) {
      network.stand('loading', part);
      wish();
      assert.deepEqual([stands(page), page.saved.tipped], ['none loading', undefined]);
    }
    await settled();
    network.stand('ready');
    if (tips === 'wunsch' && !isWished) {
      assert.deepEqual([stands(page), network.asked.length], ['none null', 0], 'nobody has asked for one');
      page.adviser.want();
    }
    assert.equal(network.left.length, 1);
    await answer(page, { [card]: 1 });
    assert.deepEqual(told(page), ['none off', 'none loading', 'none null', 'there null']);
    // A tip that is there does not go with the network.
    network.stand('failed');
    assert.equal(stands(page), 'there null');
    page.close();
  }
});

test('an answer that is late or fails leaves the reason, and you may ask again, but nothing goes round in circles', async t => {
  const clock = clockFor(t);
  for (const tips of ['wunsch', 'immer']) {
    const page = await open(clock, SECOND_TRICK, { tips }), { network } = page, [card] = page.state.choices, pictures = async () => {
      for (const on of [true, false]) { page.session.hold('last', on); await settled(); }
      page.look();
    };
    if (tips === 'wunsch') page.adviser.want();
    clock.pass(5000);
    assert.equal(stands(page), 'asked null');
    await fail(page, 'late');
    assert.equal(stands(page), 'none late');
    page.look();
    assert.equal(stands(page), 'none late', 'for as long as nothing has changed');
    await pictures();
    assert.deepEqual([stands(page), network.asked.length], ['none late', 1], 'and it does not ask again by itself');
    page.adviser.want();
    assert.deepEqual([network.left.length, stands(page)], [1, 'none null'], 'you do, and the last reason counts no more');
    // It is let go for its late answers.
    network.stand('failed');
    await settled();
    assert.equal(stands(page), 'none failed');
    await pictures();
    network.stand('loading', .5);
    assert.equal(stands(page), 'none loading');
    network.stand('ready');
    if (tips === 'wunsch') page.adviser.want();
    assert.equal(network.asked.length, 3);
    const said = t.mock.method(console, 'error', () => {}), wrong = new Error('something else');
    await fail(page, wrong);
    assert.deepEqual([stands(page), said.mock.calls.map(({ arguments: [error] }) => error)], ['none broken', [wrong]], 'that is no matter of the network, and whoever looks for faults hears of it');
    said.mock.restore();
    await pictures();
    assert.equal(network.asked.length, 3);
    page.adviser.want();
    await fail(page, 'dropped');
    assert.equal(stands(page), 'none null', 'that nobody waited for it is no reason to be told');
    page.adviser.want();
    await answer(page, { [card]: 1 });
    assert.equal(stands(page), 'there null');
    page.close();
  }
});

test('where a late answer was one too many, you hear that it took too long, and then that the network is gone', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'wunsch' }), { network } = page;
  page.adviser.want();
  // The client gives up that question and lets the network go, all at once.
  network.left[0].fail('late');
  network.stand('failed');
  await settled();
  assert.equal(stands(page), 'none late');
  page.look();
  assert.equal(stands(page), 'none failed');
  network.stand('loading', 0);
  network.stand('ready');
  assert.deepEqual([stands(page), network.left.length], ['none null', 1], 'and as it comes back it is asked again what you wanted to know');
  // It may also go only after that.
  await fail(page, 'late');
  assert.equal(stands(page), 'none late');
  network.stand('failed');
  assert.equal(stands(page), 'none failed');
  page.close();
});

test('where the network begins anew while a question to it fails you hear how it stands by then, and not why there was no answer', async t => {
  const clock = clockFor(t), network = new MadeUpNetwork('failed'), page = await open(clock, SECOND_TRICK, { network });
  page.set({ tips: 'immer' });
  network.stand('loading', 0);
  await settled();
  assert.deepEqual([stands(page), told(page)], ['none loading', ['none failed', 'none loading']]);
  network.stand('ready');
  assert.equal(network.left.length, 1);
  page.close();
});

test('a network that has failed is tried again by a question, which comes by itself once for each position, or with your wish', async t => {
  const clock = clockFor(t);
  for (const tips of ['wunsch', 'immer']) {
    const network = new MadeUpNetwork('failed'), { answer } = network;
    let tried = 0;
    /** The third question comes when it is time to try again: the network is on its way before the question has its answer. */
    network.answer = (asked, how) => {
      if (network.status.state === 'failed' && ++tried === 3) network.stand('loading', 0);
      return answer.call(network, asked, how);
    };
    const page = await open(clock, SECOND_TRICK, { tips, network }), wish = async () => { if (tips === 'wunsch') page.adviser.want(); await settled(); };
    assert.deepEqual([stands(page), tried], ['none failed', tips === 'immer' ? 1 : 0]);
    await wish();
    for (const on of [true, false, true, false]) page.session.hold('sheet', on);
    page.look();
    await settled();
    assert.deepEqual([stands(page), tried], ['none failed', 1]);
    page.session.choose(page.state.choices[0]);
    clock.pass(700 * 3 + 1400);
    await wish();
    assert.deepEqual([stands(page), tried, page.state.view.won[0]], ['none failed', 2, 2]);
    page.session.choose(page.state.choices[0]);
    clock.pass(700 * 3 + 1400);
    await wish();
    assert.deepEqual([stands(page), tried, network.asked.length], ['none loading', 3, 0]);
    network.stand('ready');
    await wish();
    assert.equal(network.left.length, 1);
    page.close();
  }
});

test('where the table has gone on before its picture is there, nothing is asked of what is gone', async t => {
  const clock = clockFor(t), page = alone(), told = [];
  page.adviser.look({ at: 1, choices: [WEITER, SPIELE], window: null, view: { phase: 'say', game: null, hand: [], holder: null, won: [0, 0, 0, 0] } }, { peek: () => null, hold: (...how) => told.push(how), tipped() { told.push('tipped'); } });
  clock.pass(5000);
  await settled();
  assert.deepEqual([stands(page), page.network.asked.length, told, clock.timers], ['none turn', 0, [['tip', false]], 0]);
});

// ---- A tip belongs to one position.

test('what answers another position is dropped, whatever has changed it, and nobody waits for that answer any more', async t => {
  const ways = {
    'your card': ({ session, state }) => session.choose(state.choices[0]),
    'a new evening': ({ session }) => session.restart(),
    'no tips any more': page => page.set({ tips: 'aus' }),
    'nobody plays here any more': page => page.close(),
    'another window': page => { page.other.session.choose(page.other.state.choices[0]); },
  };
  for (const [name, change] of Object.entries(ways)) for (const isDeaf of [false, true]) {
    const clock = clockFor(t), site = browser(), network = new MadeUpNetwork('ready', { isDeaf }), page = await open(clock, SECOND_TRICK, { tips: 'wunsch', site, network });
    page.other = await sitDown(clock, { site });
    page.adviser.want();
    clock.pass(300);
    assert.equal(stands(page), 'asked null');
    const { at } = page.tip, [question] = network.left, [card] = page.state.choices;
    change(page);
    const { length } = page.tips;
    assert.deepEqual([question.signal.aborted, question.isOver], [true, !isDeaf], `${name}: the question is taken back`);
    if (isDeaf) question.say({ [card]: 1 });
    await settled();
    assert.deepEqual([page.tips.slice(length).length, page.tip?.at === at, page.saved.tipped], [0, false, undefined], name);
    if (name !== 'your card' && name !== 'a new evening') assert.equal(page.tip, null, name);
    page.close();
    page.other.close();
    assert.equal(clock.timers, 0, `${name}: nothing is left running`);
    t.mock.restoreAll();
  }
});

test('the time for Kontra runs out while a tip is on its way: the "Nein" stands, the tip goes, and the next question has its own', async t => {
  const clock = clockFor(t), page = await open(clock, YOU_GIVE, { tips: 'immer' }), [before] = page.network.left, { at } = page.state;
  // It waits for the tip a second and no longer.
  clock.pass(1000);
  assert.deepEqual([page.state.window, page.state.stands], [6000, false]);
  clock.pass(5999);
  assert.equal(page.state.at, at);
  clock.pass(1);
  assert.deepEqual([page.state.view.trick.cards, before.signal.aborted], [[null, 0, null, null], true], 'silence means no, and Resi has led');
  const [now] = page.network.left;
  assert.deepEqual([page.network.left.length, now.open, page.tip.at === page.state.at], [1, [NEIN, KONTRA], true]);
  // As this is asked for once more, it says first what it would have said before the lead.
  await answer(page, { [NEIN]: 1 }, { [KONTRA]: 1 });
  assert.deepEqual([page.tip.advice.move, page.tip.at], [KONTRA, page.state.at]);
  page.close();
});

test('whoever has asked for a tip while the game was held has his time for Kontra stand from its beginning, though the tip is there by then', async t => {
  const clock = clockFor(t), page = await open(clock, { ...YOU_GIVE, moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN] }, { tips: 'wunsch', isHidden: true });
  page.adviser.want();
  await answer(page, { [KONTRA]: .9, [NEIN]: .1 });
  assert.deepEqual([stands(page), page.state.window], ['there null', null]);
  page.session.hold('away', false);
  assert.deepEqual([page.state.window, page.state.stands], [6000, true]);
  clock.pass(60_000);
  assert.deepEqual([page.state.window, page.state.choices.includes(KONTRA)], [6000, true], 'nobody has answered for you');
  page.close();
});

test('whoever is asked once more for a Kontra that the KI would have said before the lead has that as his tip, with the shares of then, and it is asked nothing else', async t => {
  for (const tips of ['wunsch', 'immer']) {
    const clock = clockFor(t), page = await open(clock, YOU_GIVE, { tips });
    if (tips === 'wunsch') page.adviser.want();
    // Before the lead there is a tip as ever, against which you say no.
    await answer(page, { [KONTRA]: .9, [NEIN]: .1 });
    assert.deepEqual([stands(page), page.tip.advice.move], ['there null', KONTRA]);
    page.session.choose(NEIN);
    clock.pass(4000);
    assert.deepEqual([page.state.view.repeats, page.state.choices.includes(KONTRA)], [true, true]);
    if (tips === 'wunsch') page.adviser.want();
    const { length } = page.network.asked;
    await answer(page, { [KONTRA]: .9, [NEIN]: .1 });
    assert.deepEqual([stands(page), page.tip.advice.move, page.tip.advice.shares.map(({ part }) => Math.round(part * 100)), page.network.asked.length], ['there null', KONTRA, [90, 10], length], tips);
    page.close();
    t.mock.restoreAll();
  }
});

test('a tip stays through every picture of its position, and is not asked for again', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'immer' }), [card] = page.state.choices;
  // You may lead before the trick is gone, so the tip is there before it, too.
  assert.equal(page.state.stage, 'full');
  await answer(page, { [card]: 1 });
  const { tip, tips: { length } } = page;
  clock.pass(1400);
  assert.equal(page.state.stage, 'play');
  for (const reason of ['last', 'sheet', 'away']) for (const on of [true, false]) page.session.hold(reason, on);
  page.set({ tips: 'wunsch', pace: 'flott' });
  page.set({ tips: 'immer', opponent: 'einfach' });
  clock.pass(60_000);
  await settled();
  assert.deepEqual([page.tip === tip, page.tips.length, page.network.asked.length], [true, length, 1]);
  // One that is on its way comes as well, over whatever lies there.
  page.session.choose(card);
  clock.pass(700 * 3 + 1400);
  page.session.hold('last', true);
  assert.deepEqual([page.state.choices, page.network.left.length], [[], 1]);
  await answer(page, { [page.state.view.hand[0]]: 1 });
  page.session.hold('last', false);
  assert.deepEqual([page.tip.state, page.tip.at === page.state.at, page.tip.facts !== null], ['there', true, true]);
  page.close();
});

test('a tip for one table is none for another, even where both count their positions alike', async t => {
  const clock = clockFor(t), one = await open(clock, SECOND_TRICK, { tips: 'immer' }), other = await open(clock, SECOND_TRICK), [card] = one.state.choices;
  await answer(one, { [card]: 1 });
  assert.equal(other.state.at, one.state.at);
  one.adviser.look(other.state, other.session);
  assert.deepEqual([stands(one), one.network.left.length], ['none null', 1]);
  one.close();
  other.close();
});

test('while the network is loaded once more there is no tip, one that is there stays, and one that was on its way comes after that', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'immer' }), { network } = page, [card] = page.state.choices;
  const change = async () => { network.stand('loading', 0); await settled(); };
  await change();
  assert.deepEqual([stands(page), network.left.length], ['none loading', 0]);
  network.stand('ready');
  assert.equal(network.left.length, 1);
  await answer(page, { [card]: 1 });
  await change();
  network.stand('ready');
  assert.deepEqual([stands(page), network.asked.length], ['there null', 2]);
  page.close();
});

test('while the opponents change, a tip goes on its way', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'wunsch' }), [card] = page.state.choices;
  page.adviser.want();
  page.set({ opponent: 'einfach' });
  clock.pass(300);
  await answer(page, { [card]: 1 });
  assert.deepEqual(told(page), ['none null', 'asked null', 'there null']);
  page.close();
});

test('a choice of tips holds at once: "immer" asks for the position that is there, and "aus" takes its tip away', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'aus' }), [card] = page.state.choices;
  page.set({ tips: 'wunsch' });
  assert.deepEqual([stands(page), page.network.asked.length], ['none null', 0]);
  page.set({ tips: 'immer' });
  await answer(page, { [card]: 1 });
  page.set({ tips: 'aus' });
  assert.equal(page.tip, null);
  page.set({ tips: 'wunsch' });
  assert.deepEqual([stands(page), page.network.asked.length], ['none null', 1], 'and what was taken away has to be asked for');
  page.close();
});

// ---- The time for Kontra.

test('asking for a tip stops the time for Kontra until you have answered, whatever comes of it', async t => {
  const clock = clockFor(t), time = ({ state: { window, stands } }) => [window, stands];
  for (const [name, state, comes] of [['there', 'ready', page => answer(page, { [KONTRA]: 1 })], ['late', 'ready', page => fail(page, 'late')], ['nothing yet', 'ready', () => {}], ['on its way', 'loading', () => {}], ['not to be had', 'failed', () => {}]]) {
    const page = await open(clock, YOU_GIVE, { tips: 'wunsch', network: new MadeUpNetwork(state), then: 2000 });
    assert.deepEqual(time(page), [6000, false], `${name}: until then it runs`);
    page.adviser.want();
    assert.deepEqual(time(page), [4000, true], name);
    const { length } = page.shown;
    await comes(page);
    await settled();
    clock.pass(600_000);
    assert.deepEqual([...time(page), page.state.choices, page.shown.length], [4000, true, [NEIN, KONTRA], length], name);
    page.session.choose(NEIN);
    assert.deepEqual([...time(page), page.state.view.trick.cards], [6000, false, [null, 0, null, null]], `${name}: the next question has its own time`);
    page.close();
  }
  // Without tips it runs on again: whoever has none looks at none.
  const page = await open(clock, YOU_GIVE, { tips: 'wunsch' });
  page.adviser.want();
  page.set({ tips: 'aus' });
  assert.deepEqual(time(page), [6000, false]);
  page.close();
});

test('with "immer" the time for Kontra begins as the tip comes, or fails to, and after a second at most', async t => {
  const clock = clockFor(t);
  for (const [ms, begins] of [[40, 40], [900, 900], [3000, 1000]]) for (const comes of [page => answer(page, { [KONTRA]: 1 }), page => fail(page, 'late')]) {
    const page = await open(clock, YOU_GIVE, { tips: 'immer' }), from = clock.now, pictures = page.shown.length;
    assert.deepEqual([page.state.window, page.state.stands], [6000, true]);
    clock.pass(ms);
    if (ms > begins) assert.deepEqual([page.state.window, page.state.stands], [6000, false], 'it does not wait longer');
    await comes(page);
    assert.deepEqual([page.state.stands, clock.timers], [false, 1], 'and nothing else runs than that time');
    clock.pass(begins + 5999 - ms);
    assert.equal(page.state.stage, 'named');
    clock.pass(1);
    assert.deepEqual([page.state.stage, clock.now - from, page.shown.length], ['play', begins + 6000, pictures + 3], 'the game, once more as the time begins, and the card with its question');
    page.close();
  }
  // Whoever answers before that has the whole second again for the next question.
  const quick = await open(clock, YOU_GIVE, { tips: 'immer', then: 300 });
  quick.session.choose(NEIN);
  clock.pass(999);
  assert.deepEqual([quick.state.view.trick.cards, quick.state.window, quick.state.stands], [[null, 0, null, null], 6000, true]);
  clock.pass(1);
  assert.equal(quick.state.stands, false);
  quick.close();
  // Whoever asks as well has all the time he wants, and where the network is not there nothing waits for it.
  const page = await open(clock, YOU_GIVE, { tips: 'immer', then: 500 });
  page.adviser.want();
  clock.pass(5000);
  await answer(page, { [KONTRA]: 1 });
  clock.pass(60_000);
  assert.deepEqual([page.state.window, page.state.stands, page.network.asked.length], [6000, true, 1]);
  page.close();
  for (const state of ['loading', 'failed', 'off']) {
    const without = await open(clock, YOU_GIVE, { tips: 'immer', network: new MadeUpNetwork(state) });
    assert.deepEqual([without.state.stands, without.shown.length], [false, 1], state);
    without.close();
  }
});

test('a page that sleeps while a tip is on its way has it as somebody comes back, and the whole time for Kontra after that', async t => {
  const clock = clockFor(t), page = await open(clock, YOU_GIVE, { tips: 'immer', then: 300 });
  page.session.hold('away', true);
  clock.pass(3_600_000);
  await answer(page, { [KONTRA]: 1 });
  assert.deepEqual([stands(page), page.state.window, page.state.stands, page.saved.tipped], ['there null', 6000, true, undefined], 'nobody has seen it yet');
  page.session.hold('away', false);
  assert.deepEqual([page.state.window, page.state.stands], [6000, false]);
  page.session.choose(NEIN);
  assert.equal(page.saved.tipped, true);
  page.close();
  // Opened behind another window as the others had answered: the time does not begin before somebody looks, and then it waits for the tip as ever.
  const hidden = await open(clock, { ...YOU_GIVE, moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN] }, { tips: 'immer', isHidden: true, then: 60_000 });
  assert.deepEqual([hidden.state.window, hidden.network.left.length], [null, 1]);
  hidden.session.hold('away', false);
  assert.deepEqual([hidden.state.window, hidden.state.stands], [6000, true]);
  clock.pass(1000);
  assert.deepEqual([hidden.state.window, hidden.state.stands], [6000, false]);
  hidden.close();
});

test('the pauses of whole deals are as long with "immer" as without help, and the same is played', async t => {
  const clock = clockFor(t), told = [];
  for (const tips of ['aus', 'immer']) {
    const from = clock.now, page = await sitDown(clock, { tips, random: chance(9), pace: 'flott' }), seen = [];
    let asked = 0;
    for (let ms = 0; page.state.deal < 4 && ms < 400_000; ms += 50) {
      // The network needs 50 ms for an answer, and you need a second for yours.
      if (page.network.left.length) { asked += 1; await answer(page, { [page.network.left[0].open.at(-1)]: 1 }); }
      const { at, choices, stage } = page.state;
      if (seen.at(-1)?.at !== at || seen.at(-1)?.stage !== stage) seen.push({ at, stage, time: clock.now - from });
      if (choices.length && clock.now - from - seen.findLast(one => one.at === at).time >= 1000) page.session.choose(choices.includes(KONTRA) ? NEIN : choices.at(-1));
      if (stage === 'bill') page.session.next();
      clock.pass(50);
    }
    assert.equal(asked > 20, tips === 'immer', `${asked} questions`);
    told.push(seen);
    page.close();
  }
  assert.deepEqual(told[1], told[0]);
});

// ---- What the other cards cost beside the tip.

/** The fourth trick, in which you lead one of four cards of two suits; what its tip is counted out by waits for the test. */
const THIRD = { ...SECOND_TRICK, moves: [...SECOND_TRICK.moves, 1, 9, 17, 25] };
/** The question to the reckoner about the tip, and then the one about what the others cost. */
const counts = async (reckoner, card) => { reckoner.left[0].say({ card, second: null }); await settled(); };
const plainly = ({ tip: { state, weighing, costs, isWarned } }) => [state, weighing, costs, isWarned];

test('what the other cards cost is counted only once somebody looks behind the tip, after it and by the same order, and it changes nothing of the tip', async t => {
  const clock = clockFor(t);
  for (const tips of ['wunsch', 'immer']) {
    const reckoner = new MadeUpReckoner(), page = await open(clock, THIRD, { tips, reckoner }), [first, second, third, ...others] = page.state.choices, hands = new Float32Array(96).fill(.3);
    page.adviser.weigh();
    if (tips === 'wunsch') page.adviser.want();
    page.network.left[0].say({ [first]: .7, [second]: .2, [third]: .1 }, hands);
    await settled();
    page.adviser.weigh();
    assert.equal(reckoner.asked.length, 1, 'there is no tip yet');
    await counts(reckoner, second);
    const { tip } = page;
    clock.pass(60_000);
    page.look();
    assert.deepEqual([reckoner.asked.length, plainly(page)], [1, ['there', false, null, false]], 'nobody has asked');
    page.adviser.weigh();
    page.adviser.weigh();
    assert.deepEqual([reckoner.asked.length, plainly(page)], [2, ['there', true, null, false]]);
    const [, { isApart, rank, order, position, hands: its }] = reckoner.asked;
    assert.deepEqual([isApart, rank, order, position.moves, its === hands], [true, 1, [second, first, third, ...others], THIRD.moves, true], 'behind the table, and beside the card of the tip');
    reckoner.left[0].say([{ card: first, less: 20, error: 1 }, { card: third, less: 9, error: 7 }, ...others.map(card => ({ card, less: 2, error: 0 }))]);
    await settled();
    const costs = { [first]: 14, [third]: 0, ...Object.fromEntries(others.map(card => [card, 0])) };
    assert.deepEqual(page.tip, { ...tip, costs }, 'by the scale of the third trick, and where the counting is not sure of it hardly a difference');
    page.adviser.weigh();
    page.look();
    assert.deepEqual([reckoner.asked.length, page.network.asked.length], [2, 1], 'it is known from then on');
    page.close();
  }
});

test('where it does not come the next look behind the tip asks once more, but not for what takes too long', async t => {
  const clock = clockFor(t), reckoner = new MadeUpReckoner(), page = await open(clock, THIRD, { tips: 'immer', reckoner }), [card] = page.state.choices;
  await answer(page, { [card]: 1 });
  await counts(reckoner, card);
  page.adviser.weigh();
  reckoner.left[0].fail('failed');
  await settled();
  page.look();
  assert.deepEqual([plainly(page), reckoner.asked.length], [['there', false, null, false], 2]);
  page.adviser.weigh();
  assert.deepEqual([plainly(page), reckoner.asked.length], [['there', true, null, false], 3]);
  reckoner.left[0].say(null);
  await settled();
  page.adviser.weigh();
  assert.deepEqual([plainly(page), reckoner.asked.length], [['there', false, null, false], 3]);
  page.close();
});

test('whoever plays while that is counted has it given up at once, and hears nothing of it', async t => {
  const clock = clockFor(t), reckoner = new MadeUpReckoner(), page = await open(clock, THIRD, { tips: 'immer', reckoner }), [card] = page.state.choices;
  await answer(page, { [card]: 1 });
  await counts(reckoner, card);
  page.adviser.weigh();
  const [question] = reckoner.left, { at } = page.state;
  page.session.choose(card);
  await settled();
  assert.deepEqual([question.signal.aborted, page.tips.some(({ tip }) => tip.at === at && tip.costs)], [true, false]);
  // Of a word, and in the first trick, there is nothing to be counted.
  page.close();
  for (const saved of [YOU_GIVE, { ...YOU_LEAD, moves: [...YOU_LEAD.moves, NEIN, NEIN, NEIN, NEIN] }]) {
    const other = await open(clock, saved, { tips: 'immer', reckoner: new MadeUpReckoner() });
    await answer(other, { [other.network.left[0].open[0]]: 1 });
    other.adviser.weigh();
    assert.deepEqual([other.reckoner.asked.length, plainly(other)], [0, ['there', false, null, false]]);
    other.close();
  }
});

test('"warnen" asks at every card of yours and about no word, as soon as it is your turn, and nothing of what it hears is told before you lift a card that costs something', async t => {
  const clock = clockFor(t), reckoner = new MadeUpReckoner(), page = await open(clock, THIRD, { tips: 'warnen', reckoner }), [first, second, third, fourth] = page.state.choices, isTipped = () => page.saved.tipped === true;
  assert.equal(page.network.left.length, 1);
  await answer(page, { [first]: .9, [second]: .1 });
  page.lift(second);
  await counts(reckoner, first);
  // What the others cost is counted without anybody asking for it.
  assert.deepEqual([reckoner.left.length, reckoner.left[0].isApart, plainly(page), isTipped()], [1, true, ['quiet', true, null, false], false]);
  page.lift(third);
  // The answer comes while a card is lifted that costs something: so it is told at once, and the deal has had help.
  const weighed = { [second]: 10, [third]: 40, [fourth]: 1 };
  reckoner.left[0].say(Object.entries(weighed).map(([card, less]) => ({ card: Number(card), less, error: 0 })));
  await settled();
  const costs = { [second]: 7, [third]: 28, [fourth]: 0 };
  assert.deepEqual([plainly(page), isTipped()], [['quiet', false, costs, true], true]);
  // From then on that stays, whatever you lift or put down.
  for (const card of [null, second, first, null]) { page.lift(card); assert.deepEqual(plainly(page), ['quiet', false, costs, true]); }
  const { tips: { length } } = page;
  page.adviser.want();
  assert.deepEqual([page.tip.state, page.tip.advice.move, page.tips.length, page.network.asked.length, reckoner.asked.length], ['there', first, length + 1, 1, 2], 'and who asks for the tip has it at once');
  page.adviser.weigh();
  assert.equal(reckoner.asked.length, 2, 'what stands behind it is known');
  page.close();
});

test('a deal in which the KI was only asked, and had nothing to warn of, has had no tip; and a card that is as good as its own is never warned of', async t => {
  const clock = clockFor(t), reckoner = new MadeUpReckoner(), page = await open(clock, SECOND_TRICK, { tips: 'warnen', reckoner }), { choices } = page.state, [eight, nine, ...others] = choices;
  assert.deepEqual([eight, nine], [1, 2]);
  await answer(page, { [eight]: 1 });
  await counts(reckoner, eight);
  // Whatever is counted, it makes no difference which of these two goes, and whoever looks back is not told otherwise.
  reckoner.left[0].say([{ card: nine, less: 40, error: 0 }, ...others.map(card => ({ card, less: 1, error: 0 }))]);
  await settled();
  for (const card of choices) page.lift(card);
  assert.deepEqual([plainly(page), page.saved.tipped], [['quiet', false, Object.fromEntries([nine, ...others].map(card => [card, 0])), false], undefined]);
  page.session.choose(eight);
  assert.equal(page.saved.tipped, undefined);
  page.close();
});

test('in the first trick it warns of a card that the KI gives under 5 in 100 while it gives its own 60 or more, and of none that is as good as its own', async t => {
  const clock = clockFor(t), FIRST = { seat: 0, moves: [WEITER, SPIELE, WEITER, WEITER, RUF_SCHELLEN, NEIN, NEIN, NEIN, NEIN] };
  for (const [its, other, warns] of [[.601, .049, true], [.599, .049, false], [.601, .051, false]]) {
    const reckoner = new MadeUpReckoner(), page = await open(clock, FIRST, { tips: 'warnen', reckoner }), { choices } = page.state, [king, sau, ten, seven, eight] = [5, 7, 6, 0, 1];
    assert.ok([king, sau, ten, seven, eight].every(card => choices.includes(card)) && page.state.view.won.every(won => !won));
    page.lift(king);
    await answer(page, { [ten]: its, [king]: other, [sau]: 1 - its - other });
    assert.deepEqual([page.tip.isWarned, page.saved.tipped, reckoner.asked.length], [warns, warns || undefined, 0], `${its}, ${other}`);
    page.close();
    // The Acht is as good as the Sieben, which the KI would play.
    const alike = await open(clock, FIRST, { tips: 'warnen' });
    await answer(alike, { [seven]: .99 });
    alike.lift(eight);
    assert.equal(alike.tip.isWarned, false);
    alike.lift(sau);
    assert.equal(alike.tip.isWarned, true);
    alike.close();
  }
});

test('for a warning nobody asks about a word, nothing stops the time for Kontra, and the pauses of whole deals are as long as without help, and the same is played', async t => {
  const clock = clockFor(t), told = [];
  const kontra = await open(clock, YOU_GIVE, { tips: 'warnen' });
  assert.deepEqual([kontra.network.asked.length, kontra.state.window, kontra.state.stands], [0, 6000, false]);
  kontra.adviser.want();
  kontra.close();
  for (const tips of ['aus', 'warnen']) {
    const from = clock.now, page = await sitDown(clock, { tips, random: chance(9), pace: 'flott' }), seen = [];
    let asked = 0;
    for (let ms = 0; page.state.deal < 4 && ms < 400_000; ms += 50) {
      if (page.network.left.length) { asked += 1; assert.ok(page.network.left[0].open.every(move => move < WEITER)); await answer(page, { [page.network.left[0].open.at(-1)]: 1 }); }
      const { at, choices, stage } = page.state;
      if (seen.at(-1)?.at !== at || seen.at(-1)?.stage !== stage) seen.push({ at, stage, time: clock.now - from });
      if (choices.length && clock.now - from - seen.findLast(one => one.at === at).time >= 1000) page.session.choose(choices.includes(KONTRA) ? NEIN : choices.at(-1));
      if (stage === 'bill') page.session.next();
      clock.pass(50);
    }
    assert.equal(asked > 10, tips === 'warnen', `${asked} questions`);
    told.push(seen);
    page.close();
  }
  assert.deepEqual(told[1], told[0]);
});

test('whoever could play a card already while he is asked for Kontra is warned of it there too, by what the KI would play after his "Nein", and the tip there stays one about the word', async t => {
  const clock = clockFor(t), YOU_FOLLOW = { seat: 1, moves: [WEITER, WEITER, SPIELE, WEITER, RUF_EICHEL, NEIN, NEIN, NEIN, NEIN, 0, NEIN] };
  for (const saved of [YOU_LEAD, YOU_FOLLOW]) {
    const page = await open(clock, saved, { tips: 'warnen' }), { at, choices, view } = page.state, cards = choices.filter(move => move < NEIN), [first, second, third, , , king, ten] = cards, [question] = page.network.left;
    assert.deepEqual([view.phase, page.network.asked.length, question.rank, question.open.toSorted((a, b) => a - b)], ['kontra', 1, 1, cards.toSorted((a, b) => a - b)], 'only the cards are asked about, and not the word');
    page.lift(king);
    assert.deepEqual([stands(page), page.tip.isWarned, page.saved.tipped], ['none null', false, undefined]);
    // The answer comes while the card is lifted.
    question.say({ [ten]: .9, [second]: .06, [king]: .04 });
    await settled();
    assert.deepEqual([stands(page), page.tip.isWarned, page.saved.tipped, page.tip.against.toSorted((a, b) => a - b)], ['none null', true, true, cards.filter(card => card !== ten && card !== second).toSorted((a, b) => a - b)]);
    const { tips: { length } } = page;
    for (const card of [null, first, second]) page.lift(card);
    page.look();
    clock.pass(60_000);
    assert.deepEqual([page.tips.length, page.network.asked.length, page.state.at, page.state.stands], [length, 1, at, false], 'asked once, and nothing waits for it');
    // "Tipp" is about the word, as with any other choice of tips, and says nothing of the cards.
    page.adviser.want();
    assert.deepEqual([page.network.left.length, page.network.left[0].open], [1, [NEIN, KONTRA]]);
    // Once more as the first card lies, it is asked about the word before that card as well.
    while (page.network.left.length) await answer(page, { [NEIN]: .99 });
    assert.deepEqual([page.tip.state, page.tip.advice.move, page.tip.isWarned, page.tip.against.includes(king)], ['there', NEIN, true, true]);
    // To play the card says "Nein" first, and after that it goes as ever.
    page.session.choose(third);
    await settled();
    assert.equal(page.saved.moves.at(saved.moves.length), NEIN);
    page.close();
  }
});

test('with any other choice of tips nobody asks there which card it would be, and what comes after you have answered warns of nothing', async t => {
  const clock = clockFor(t);
  for (const tips of ['aus', 'wunsch', 'immer']) {
    const page = await open(clock, YOU_LEAD, { tips });
    page.adviser.want();
    assert.ok(page.network.asked.every(({ open }) => open.includes(NEIN)), tips);
    // Whoever chooses it in the middle of the question is warned from then on.
    page.set({ tips: 'warnen' });
    const [question] = page.network.left.filter(({ open }) => !open.includes(NEIN)), [card, other] = page.state.choices.filter(move => move < NEIN);
    page.lift(other);
    page.session.choose(NEIN);
    await settled();
    assert.deepEqual([question.signal.aborted, page.tips.some(({ tip }) => tip?.isWarned), page.saved.tipped, page.network.left.some(({ signal }) => signal === question.signal)], [true, false, undefined, false], `${tips}, ${card}`);
    page.close();
  }
  // A network that comes late, or has failed once, is asked as soon as it is there; and where it has no answer nobody asks again.
  const page = await open(clock, YOU_LEAD, { tips: 'warnen', network: new MadeUpNetwork('loading') });
  assert.equal(page.network.asked.length, 0);
  page.network.stand('ready');
  await fail(page, 'late');
  page.look();
  assert.deepEqual([page.network.asked.length, page.tip.isWarned], [1, false]);
  page.network.stand('failed');
  await settled();
  page.network.stand('ready');
  assert.equal(page.network.left.length, 1);
  page.close();
  // Whoever plays is not asked for Kontra, and his "Nein" goes by itself: the others, who are, do not wait for a question about his card.
  const yours = await open(clock, { seat: 1, moves: [WEITER, SPIELE, WEITER, WEITER, RUF_SCHELLEN, NEIN, NEIN, NEIN, NEIN, 0, NEIN] }, { tips: 'warnen' });
  assert.deepEqual([yours.network.asked.length, yours.state.view.phase], [1, 'play']);
  yours.close();
});

test('a card that was lifted before your turn is warned of as the answer comes, and what comes after you have played it is none', async t => {
  const clock = clockFor(t), page = await open(clock, THIRD, { tips: 'warnen', reckoner: new MadeUpReckoner(leaves, ({ order: [, ...others] }) => others.map(card => ({ card, less: 30, error: 0 }))) }), [first, second] = page.state.choices;
  page.session.choose(first);
  await settled();
  // While the others play.
  page.lift(second);
  assert.equal(page.tip.isWarned, false);
  clock.pass(700 * 3);
  const { at } = page.state;
  assert.deepEqual([page.state.choices.includes(second), page.network.left.length], [true, 1]);
  await answer(page, { [page.state.choices.find(card => card !== second)]: 1 });
  assert.deepEqual([page.tip.at, page.tip.isWarned, page.tip.costs[second]], [at, true, 21]);
  page.close();
  const late = await open(clock, THIRD, { tips: 'warnen', reckoner: new MadeUpReckoner() }), [question] = late.network.left;
  late.lift(second);
  late.session.choose(second);
  assert.deepEqual([question.signal.aborted, late.tips.some(({ tip }) => tip?.isWarned), late.saved.tipped], [true, false, undefined]);
  late.close();
});

test('another choice of tips holds at once after a warning too: "immer" shows what was quiet, and on request it has to be asked for', async t => {
  const clock = clockFor(t), page = await open(clock, THIRD, { tips: 'warnen' }), [first] = page.state.choices;
  await answer(page, { [first]: 1 });
  assert.deepEqual([page.tip.state, page.saved.tipped], ['quiet', undefined]);
  page.set({ tips: 'wunsch' });
  assert.equal(page.tip.state, 'quiet');
  page.adviser.want();
  assert.deepEqual([page.tip.state, page.saved.tipped, page.network.asked.length], ['there', true, 1]);
  page.set({ tips: 'warnen' });
  assert.equal(page.tip.state, 'there', 'what was shown stays');
  page.close();
  const other = await open(clock, THIRD, { tips: 'warnen' });
  await answer(other, { [first]: 1 });
  other.set({ tips: 'immer' });
  assert.deepEqual([other.tip.state, other.saved.tipped, other.network.asked.length], ['there', true, 1]);
  other.set({ tips: 'aus' });
  assert.equal(other.tip, null);
  // And whoever wants to be warned only now has it counted for the tip that is there.
  const reckoner = new MadeUpReckoner(leaves, () => null), now = await open(clock, THIRD, { tips: 'immer', reckoner });
  await answer(now, { [first]: 1 });
  assert.equal(reckoner.asked.length, 1);
  now.set({ tips: 'warnen' });
  assert.equal(reckoner.asked.length, 2);
  now.look();
  assert.equal(reckoner.asked.length, 2, 'once');
  other.close();
  now.close();
});

// ---- What the page may do in the middle of all this.

test('that a tip was shown is kept with the deal as it comes, and only then', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'wunsch' }), [card] = page.state.choices, isTipped = () => 'tipped' in page.saved;
  page.adviser.want();
  await fail(page, 'late');
  assert.equal(isTipped(), false, 'there was none');
  page.adviser.want();
  clock.pass(1000);
  assert.equal(isTipped(), false);
  await answer(page, { [card]: 1 });
  assert.equal(isTipped(), true);
  page.close();
});

test('a tip that would take the game from another window is not told where that has it by now', async t => {
  const clock = clockFor(t), site = browser({ isSlow: true }), page = await open(clock, SECOND_TRICK, { tips: 'wunsch', site }), other = await sitDown(clock, { site }), [card] = page.state.choices;
  page.adviser.want();
  other.session.choose(card);
  assert.deepEqual(page.told, [], 'the news is slow');
  await answer(page, { [card]: 1 });
  assert.deepEqual([page.told, page.tip, other.told, clock.timers], [['conflict'], null, [], 1]);
  other.close();
});

test('whoever plays the tip as it comes has the next one asked for in peace', async t => {
  const clock = clockFor(t), page = await open(clock, YOU_GIVE, { tips: 'immer', onTip(tip, { session }) { if (tip?.state === 'there') session.choose(tip.advice.move); } });
  await answer(page, { [NEIN]: 1 });
  assert.deepEqual([page.state.view.trick.cards, page.state.window, page.state.stands, page.network.left.length], [[null, 0, null, null], 6000, true, 1], 'and its time waits for it');
  assert.deepEqual([told(page), page.tip.at === page.state.at], [['none turn', 'none null', 'there null', 'none null'], true]);
  page.close();
});

test('whoever goes on as soon as he hears that the network is there has a single question out for the next position', async t => {
  let isFirst = true;
  const clock = clockFor(t), network = new MadeUpNetwork('loading'), page = await open(clock, YOU_GIVE, { tips: 'immer', network, onTip(tip, { session }) {
    if (!isFirst || tip?.missing !== null) return;
    isFirst = false;
    session.choose(NEIN);
  } });
  network.stand('ready');
  assert.deepEqual([page.state.view.trick.cards, network.asked.length], [[null, 0, null, null], 1]);
  await answer(page, { [NEIN]: 1 }, { [NEIN]: 1 });
  clock.pass(1000);
  assert.deepEqual(told(page).slice(-2), ['none null', 'there null']);
  page.close();
});

test('once nobody plays here any more, nothing is asked or told, and no wish counts', async t => {
  const clock = clockFor(t), page = await open(clock, SECOND_TRICK, { tips: 'immer' });
  page.close();
  const { length } = page.tips;
  page.look();
  page.adviser.want();
  page.adviser.drop();
  page.network.stand('failed');
  clock.pass(10_000);
  await settled();
  assert.deepEqual([page.tip, page.tips.length, page.network.asked.length, clock.timers], [null, length, 1, 0]);
});
