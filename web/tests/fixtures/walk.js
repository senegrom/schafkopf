/** The session with everything that can happen to it in any order: time passes, you act, tap, open sheets, leave the page and come back to it, load it
 * again or open it twice; the players answer at once, late, in the wrong order or not at all. So do the networks, the small one that plays for the others and
 * the large one that does too, or gives you tips or warns you of a card that you lift, and whoever counts its cards out: they come and go, tips are switched on and off, and you ask for one at any time. Once a
 * deal is over you look back at it and at those before, and the large network and the reckoner answer that in the same way. After each step the rules hold that must never
 * break, and in the end the game still goes on. An evening's number is all its chance, so one that fails can be played again. */
import assert from 'node:assert/strict';
import { adviceFrom } from '../../src/lib/advise.js';
import { areAlike } from '../../src/lib/alike.js';
import { isUnjudged } from '../../src/lib/cost.js';
import { Deals } from '../../src/lib/deals.js';
import { helped, strong } from '../../src/lib/players.js';
import { moveOf, show } from '../../src/lib/screen.js';
import { RULES } from '../../src/lib/settings.js';
import { canPick } from '../../src/lib/warn.js';
import { settled } from './clock.js';
import { assertSaved, chance, HELD, record, sitDown } from './evening.js';
import { MadeUpNetwork } from './made-up-network.js';
import { MadeUpReckoner } from './made-up-reckoner.js';
import { reviewOf } from './made-up-review.js';
import { browser } from './storage.js';

const STEPS = 150, STEP = 50;
const PAUSES = { dealt: 600, say: 900, named: 1600, play: 700, full: 1400, thrown: 1800, sie: 3000 };
const FOLLOWS = {
  dealt: ['say', 'sie'], say: ['say', 'named', 'thrown'], named: ['named', 'play'], play: ['play', 'full', 'named'], full: ['play', 'bill'], sie: ['bill'],
  thrown: ['dealt'], bill: ['dealt'],
};
const isCard = move => move < 32, byNumber = (a, b) => a - b;
/** How much of a deal has been heard and seen. */
const told = ({ view }) => view.said.length + 4 * view.won.reduce((sum, won) => sum + won, 0) + (view.trick?.cards.filter(card => card !== null).length ?? 0);
const isQuestion = ({ view }) => ['kontra', 're'].includes(view.phase);
/** What a tip can be for: a card in a question for Kontra is no answer to it. */
const answers = state => (isQuestion(state) ? state.choices.filter(move => !isCard(move)) : state.choices);
const isOver = ({ stage }) => stage === 'bill' || stage === 'thrown';
/** The cards tell one deal from another. */
const isSame = (one, other) => one.cards.join() === other.cards.join();

/** Every move that is open can be made from what is drawn, and nothing else can. */
export function assertPlayable(state) {
  const { choices, view } = state, picture = show(state, HELD), all = JSON.stringify(picture);
  assert.doesNotMatch(all, /undefined|NaN|\[object/, all);
  const buttons = [picture.left, picture.right].filter(button => button && !button.faint).map(({ id }) => moveOf(id, state, HELD)).filter(move => move !== null);
  const games = view.phase === 'name' ? [0, 1, 2, 3, 9, 10, 11, 12].flatMap(picked => [false, true].map(tout => {
    const held = { ...HELD, picked, tout }, { right } = show(state, held);
    return right && !right.faint ? moveOf(right.id, state, held) : null;
  })).filter(move => move !== null) : [];
  assert.deepEqual([...new Set([...buttons, ...games, ...choices.filter(isCard)])].toSorted(byNumber), [...choices].toSorted(byNumber), `${state.stage}, ${view.phase}`);
  assert.equal(picture.wide, choices.some(move => !isCard(move)));
}

/** One evening. `seen` counts what has come up. */
export async function walk(clock, evening, seen, Deal, Review = reviewOf(Deal)) {
  const random = chance(evening * 7919), below = n => Math.floor(random() * n), pick = list => list[below(list.length)];
  const count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  // In some evenings the browser is nearly full.
  const isFull = evening % 7 === 0, site = browser({ isSlow: evening % 2 === 0, room: isFull ? 1400 : Infinity }), thinking = [], pages = [], pace = evening % 3 ? 'normal' : 'flott', factor = evening % 3 ? 1 : 0.5;
  /** How long a picture stands. From that of a deal thrown in one can look back at it, at a quick pace too. */
  const timeOf = stage => (stage === 'thrown' ? 1 : factor) * PAUSES[stage];
  /** The deals in which a tip was shown, by their cards. */
  const tipped = new Set();
  /** The deals that are over, as they were played: so they have to be kept. @type {any[]} */
  const played = [];
  /** What broke a rule while a picture or a tip was told. Whoever tells it may be a promise that nobody waits for, so it is thrown after the step. */
  const wrong = [], held = look => (...given) => { try { look(...given); } catch (error) { wrong.push(error); } };

  /** Any of these moves, "Weiter" and "Nein" more often than not, so that games come about. */
  const any = open => (open.includes(32) && random() < 0.6 ? 32 : pick(open));
  const move = deal => {
    const { mask } = deal.question();
    return any([...mask.keys()].filter(n => mask[n]));
  };
  /** A deal that is over, whatever was played in it, or one that all have passed. */
  function finished(number, seat, isThrown) {
    const word = () => Math.floor(random() * 2 ** 32), deal = Deal.fresh(RULES, seat, word(), word()), speaks = () => (deal.view().holder === null && random() < .6 ? 33 : 32);
    while (deal.turn() >= 0) deal.play(isThrown ? 32 : deal.view().phase === 'say' ? speaks() : move(deal));
    const kept = { deal: number, seat, ...deal.record(), paid: deal.bill()?.paid[0] ?? 0, tipped: false, found: null };
    deal.free();
    return kept;
  }
  /** One that goes on, before a card of yours from the second trick on, or while you are asked for Kontra and could play one already; or null if it never comes there. */
  function midway(seat, isEarly) {
    const word = () => Math.floor(random() * 2 ** 32), deal = Deal.fresh(RULES, seat, word(), word());
    while (deal.turn() > 0 || deal.turn() === 0 && !(isEarly ? canPick({ choices: deal.choices() }) : deal.view().won.some(Boolean) && deal.choices().length > 1)) deal.play(deal.view().phase === 'say' && deal.view().holder === null && random() < .6 ? 33 : move(deal));
    const isThere = deal.turn() === 0, { cards, moves } = deal.record();
    deal.free();
    return isThere ? record({ deal: 1, seat, cards, moves, totals: [0, 0, 0, 0] }) : null;
  }
  const quick = move, slow = (deal, signal) => new Promise((resolve, reject) => {
    assert.equal(signal.aborted, false, 'whoever is asked is waited for');
    thinking.push({ resolve, reject, signal, move: move(deal) });
  });
  const mixed = (deal, signal) => (random() < 0.5 ? quick(deal) : slow(deal, signal));
  /** The networks of the page play, the large or the small one, unless the simple opponents are chosen. */
  const network = ({ settings, network, small, reckoner }) => (deal, signal) => ({ gross: strong(adviceFrom({ network, reckoner })), klein: helped(small), einfach: quick })[settings.opponent](deal, signal);
  const players = [1, 2, 3].map(() => pick([quick, quick, mixed, slow, network, network]));

  /** Opens a window. Its first picture has nothing before it. */
  async function open(saved = null, tips = pick(['aus', 'wunsch', 'wunsch', 'immer', 'immer', 'immer'])) {
    const [large, small] = [1, 2].map(() => new MadeUpNetwork(pick(['ready', 'ready', 'ready', 'ready', 'loading', 'failed']), { isDeaf: evening % 4 === 0 }));
    const mine = { settings: { opponent: 'klein' }, network: large, small, reckoner: new MadeUpReckoner() };
    let page = null;
    page = await sitDown(clock, { site, saved, players: [null, ...players.map(player => (player === network ? (deal, signal) => network(mine)(deal, signal) : player))], network: large, reckoner: mine.reckoner, random, pace, tips, Deal, Review,
      onChange: held(state => { if (page) watch(page, state); }), onTip: held(onTip), onReview: held(onReview) });
    Object.assign(page, { small, held: new Set(), running: 0, last: { state: page.state, at: 0, isCut: false, idle: 0 }, chosen: null, isRestarted: false, isOpen: true, wanted: null, may: new Set(['warnen', 'immer'].includes(page.settings.tips) ? [page.state.at] : []), saw: new Set(), open: { at: page.state.at, moves: answers(page.state) }, waited: { at: 0, ms: 0 }, isUnwritten: false, picked: new Set(page.settings.tips === 'warnen' && canPick(page.state) ? [page.state.at] : []) });
    mine.settings = page.settings;
    page.settings.opponent = 'klein';
    pages.push(page);
    ended(page, page.state);
    serve(page);
    return page;
  }

  /** Every picture after that, as it comes. */
  function watch(page, state) {
    const { last } = page;
    const isSameDeal = state.deal === last.state.deal && told(state) >= told(last.state) && !page.isRestarted;
    if (!isSameDeal) {
      assert.deepEqual([state.stage, told(state)], ['dealt', 0]);
      if (!page.isRestarted) {
        assert.equal(state.deal, last.state.deal + 1);
        const paid = last.state.bill?.paid ?? [0, 0, 0, 0];
        assert.deepEqual(state.totals, last.state.totals.map((total, place) => total + paid[place]), 'paid once');
      }
    } else {
      const more = told(state) - told(last.state), isSame = state.stage === last.state.stage;
      assert.ok(more <= 1, 'one thing at a time');
      assert.ok(isSame || FOLLOWS[last.state.stage].includes(state.stage), `${last.state.stage} -> ${state.stage}`);
      assert.deepEqual(state.totals, last.state.totals);
      if (more) heard(page, state);
      else if (!isSame) assert.ok(last.isCut || page.running - last.at >= timeOf(last.state.stage), `${last.state.stage} had its time`);
    }
    if (state.at === last.state.at) assert.deepEqual(state.view, last.state.view, 'one position');
    else {
      assert.ok(state.at > last.state.at, 'another position');
      page.isUnwritten = false;
    }
    check(state);
    ended(page, state);
    if (answers(state).length) page.open = { at: state.at, moves: answers(state) };
    const isNew = !isSameDeal || state.stage !== last.state.stage || told(state) !== told(last.state);
    page.last = isNew ? { state, at: page.running, isCut: false, idle: 0 } : { ...last, state };
    page.isRestarted = false;
    count(state.stage);
  }

  /** Something was said or played: by you only what you chose or what was the only thing left, and by the others not before its time. */
  function heard(page, state) {
    const { last } = page, said = state.view.said.length > last.state.view.said.length ? state.view.said.at(-1) : null;
    const trick = state.stage === 'full' ? state.view.last : state.view.trick, before = last.state.view.trick?.cards ?? [null, null, null, null];
    const place = said ? said.place : trick.cards.findIndex((card, at) => card !== null && before[at] === null);
    if (said) count(said.word);
    if (place === 0) {
      // Your last card goes by itself, and so does "Weiter" once somebody has promised a Solo-Tout: nobody can go higher.
      const isForced = said ? said.word === 'weiter' && last.state.view.promised === 9 : last.state.view.hand.length === 1;
      if (!isForced) assert.ok(page.chosen !== null, 'nobody speaks or plays for you');
      if (!isForced && !said) assert.equal(trick.cards[0], page.chosen);
      page.chosen = null;
    } else {
      if (page.chosen !== null && said) count('kept back');
      if (said) page.chosen = null;
      assert.ok(last.isCut || page.running - last.at >= timeOf(last.state.stage), `${last.state.stage} had its time before place ${place} came`);
    }
  }

  /** What holds of every single picture. */
  function check(state) {
    const { stage, view, choices, window, bill, anew, totals } = state;
    assertPlayable(state);
    assert.deepEqual([anew, totals.reduce((sum, total) => sum + total, 0)], [false, 0]);
    assert.equal(bill !== null, stage === 'bill');
    if (window !== null) assert.ok(isQuestion(state) && choices.includes(57) && !choices.some(isCard) && window > 0 && window <= 6000, `${window} ms for ${choices}`);
    if (choices.length) assert.ok(!['dealt', 'thrown', 'sie', 'bill'].includes(stage));
    if (stage === 'full' || stage === 'thrown' || stage === 'bill') assert.equal(view.trick, null);
    if (stage === 'thrown') assert.equal(view.game, null);
  }

  /** A deal is handed over once it is over, as it was played, and nothing is told of one that goes on. */
  function ended(page, state) {
    const { deal, seat, cards, moves, tipped = false } = page.saved, kept = page.session.kept();
    assert.equal(kept !== null, state.view.phase === 'over', 'only of a deal that is over');
    if (kept && page.isOwner && !played.some(other => isSame(other, { cards }))) played.push({ deal, seat, cards, moves, paid: kept.paid, tipped, found: null });
  }

  // ---- The tips.

  /** Which card you should play after a "Nein" is asked while the question is another one, for whoever is to be warned. */
  const isPick = (page, { open }) => isQuestion(page.state) && Boolean(open?.every(isCard)), picks = page => page.network.left.filter(question => question.rank === 1 && !question.signal.aborted && isPick(page, question));
  /** The questions for a tip that this page waits for. */
  const asked = page => [...page.network.left, ...page.reckoner.left].filter(question => question.rank === 1 && !question.signal.aborted && !question.isApart && !isPick(page, question));
  /** And those about what the other cards cost beside it. */
  const weighs = page => page.reckoner.left.filter(({ rank, signal, isApart }) => rank === 1 && !signal.aborted && isApart);

  /** What is told of a tip is for the position on the screen. One that is there says what can be done, and is kept with the deal. */
  function onTip(tip, page) {
    if (!tip) return;
    // While the last trick lies there nothing may be chosen, and the tip comes all the same.
    const { state } = page, { advice, game, facts, hand } = tip, isCovered = page.open?.at === state.at && !answers(state).length, open = isCovered ? page.open.moves : answers(state);
    assert.ok(page.isOpen !== false && !page.told.length, 'nobody is told who does not play here any more');
    assert.equal(tip.at, state.at, 'for this position');
    if (tip.missing === 'passed') assert.equal(state.view.phase, 'name');
    const { costs, against, weighing, isWarned } = tip, isShown = tip.state === 'there';
    if (isWarned) { count(isQuestion(state) ? 'warned before the word' : 'warned'); assert.ok(against.length || Object.values(costs ?? {}).some(Boolean), 'only of a card that costs something'); }
    if ((isShown || isWarned) && page.isOwner) tipped.add(page.saved.cards.join());
    // What nobody has seen is written down with the next move, and what comes before that as well.
    page.isUnwritten ||= (isShown || isWarned) && Boolean(page.held?.has('away'));
    if (!isShown && tip.state !== 'quiet') { count(`tip ${tip.missing ?? tip.state}`); return; }
    count(`tip ${tip.state}`);
    if (weighing) count('tip being weighed');
    // What the others cost is known of each of them or of none, and only from the second trick on.
    assert.ok(!(weighing && costs) && (!(weighing || costs) || advice.move < 32 && state.view.won.some(Boolean)));
    if (costs) assert.deepEqual(Object.keys(costs).map(Number).toSorted(byNumber), open.filter(card => card !== advice.move).toSorted(byNumber));
    assert.deepEqual([Boolean(game), Boolean(facts), Boolean(hand)], [advice.move === 33, advice.move < 32, advice.move >= 32]);
    for (const { move, shares, by, alone } of game ? [advice, game] : [advice]) {
      assert.deepEqual([shares.some(share => share.move === move), shares[0].move], [true, alone]);
      assert.ok(Math.abs(shares.reduce((sum, { part }) => sum + part, 0) - 1) < 1e-9);
      assert.equal(by === 'ki', move === alone);
      if (by !== 'ki') { count('counted out'); assert.ok(move < 32 && state.view.won.reduce((sum, won) => sum + won, 0) > 0, 'nothing but counting puts another card in place of the network\'s'); }
    }
    assert.ok(tip.second === null || tip.second === advice.shares[1].move && advice.by === 'ki');
    assert.deepEqual(advice.shares.map(({ move }) => move).toSorted(byNumber), open.toSorted(byNumber));
    if (isCovered) count('tip over the last trick');
  }

  /** So long the time for Kontra has stood in this position for a tip that nobody has asked for. */
  const waited = ({ state, waited }) => (waited.at === state.at ? waited.ms : 0);

  /** What holds of help after every step. */
  function assertHelp(page) {
    const { state, tip, settings: { tips }, held, network: { status } } = page, out = asked(page), open = answers(state), isWanted = page.wanted === state.at;
    if (tips === 'aus') return assert.deepEqual([tip, out.length, state.stands && !held.size], [null, 0, false]);
    assert.equal(tip.at, state.at, 'a tip is for what is on the screen');
    const isHere = tip.state === 'there' || tip.state === 'quiet', isForCard = state.view.phase === 'play', left = weighs(page), early = picks(page);
    assert.ok(out.length <= 1 && (!out.length || !isHere), 'one question at a time, and none for a tip that is there');
    assert.deepEqual([left.length, tip.weighing], [Number(tip.weighing), left.length > 0], 'what the others cost is asked for once, and as long as that is told');
    if (tips === 'immer' || tips === 'warnen' && isForCard) page.may.add(state.at);
    if (tips === 'immer' && isHere) assert.equal(tip.state, 'there');
    if (tips === 'warnen' && canPick(state) && status.state === 'ready') { assert.ok(early.length || page.picked.has(state.at), 'whoever could play a card already is to be warned too'); page.picked.add(state.at); }
    assert.ok(early.length <= 1 && (!early.length || page.picked.has(state.at)), 'and nobody else asks for him');
    // Whoever is to be warned hears of the card that he holds just what there is to be said against it.
    const costs = tip.costs?.[page.lifted] || tip.against.includes(page.lifted);
    if (tips === 'warnen') { if (costs) assert.ok(tip.isWarned); if (tip.state === 'there') assert.ok(page.saw.has(state.at), 'what was quiet is shown to nobody who has not asked'); }
    if (tip.state === 'there') page.saw.add(state.at);
    if (out.length) assert.ok(isWanted || page.may.has(state.at), 'nothing is asked before you ask');
    if (open.length < 2 && !held.has('last')) assert.deepEqual([tip.state, tip.missing, out.length], ['none', open.length ? 'single' : 'turn', 0]);
    if (open.length > 1 && (tips === 'immer' || tips === 'warnen' && isForCard) && status.state === 'ready') assert.ok(isHere || out.length || tip.missing, 'it comes by itself');
    if (open.length > 1 && tip.missing) assert.ok(status.state === 'ready' || tip.missing === status.state, `${tip.missing} while the network is ${status.state}`);
    // Your time stands from your wish to your answer, and waits a moment for a tip that comes by itself, but for nothing else.
    if (state.window === null) assert.equal(state.stands, false);
    else if (held.size || isWanted) assert.ok(state.stands);
    else if (state.stands) assert.ok(out.length && waited(page) < 1000, `it has waited for ${waited(page)} ms`);
    return undefined;
  }

  // ---- The deals that are over.

  /** The questions of this page about a deal that it looks back at. */
  const askedBack = page => [...page.network.left, ...page.reckoner.left.filter(({ order }) => order)].filter(({ rank, signal }) => rank === 2 && !signal.aborted);
  /** And those about what its cards come to. */
  const countedBack = ({ reckoner }) => reckoner.left.filter(({ kept }) => kept);

  /** What is told of such a deal: it is one that was played, and what is said of each step fits together. */
  function onReview(review, page) {
    if (!review) { page.began = null; return; }
    const { kept, over, bill, steps, on } = review;
    assert.ok(page.isOpen !== false && !page.told.length, 'nobody is told who does not play here any more');
    assert.deepEqual([over.phase, played.some(other => isSame(other, kept)), bill?.paid[0] ?? 0], ['over', true, kept.paid], 'a deal that goes on is not looked at');
    if (!page.began || !isSame(page.began.kept, kept)) page.began = { kept, at: clock.now };
    assert.ok(steps.some(({ counts }) => counts) && (on === null || steps[on].counts), 'the step on show stands in the strip');
    for (const one of steps) {
      const { kind, move, view, open, like, asking, advice, game, counts, tells, hand, facts, counting, reached, weighing, costs, trick, lies } = one, part = of => advice.shares.find(share => share.move === of).part, isWord = kind !== 'card';
      assert.ok(open.length > 1 && open.includes(move));
      assert.deepEqual([Boolean(advice), asking && like !== null, counting && reached !== null, Boolean(hand), Object.keys(facts).length], [like !== null && like !== 'passed', false, false, isWord, isWord ? 0 : open.length]);
      assert.deepEqual([lies !== null, counts || !tells], [isWord && Boolean(view.trick) && view.trick.cards[0] !== null, true]);
      if (isWord) assert.deepEqual([counting, reached], [false, null]);
      // What a card has cost is told from the second trick on, beside the KI's.
      assert.ok(!weighing && !costs || trick > 0 && like && !(weighing && costs));
      if (costs) assert.deepEqual(Object.keys(costs).map(Number).toSorted(byNumber), open.filter(card => card !== advice.move).toSorted(byNumber));
      if (weighing) count('being weighed'); else if (costs) count(like === 'far' ? 'it has cost something' : 'weighed');
      if (reached) assert.deepEqual(reached.map(({ card }) => card).toSorted(byNumber), open.toSorted(byNumber));
      if (!counts) count('left out');
      if (!tells) assert.ok(move === 32 && like === 'same' && part(32) >= .99, 'only a word that nobody gets wrong is left out');
      if (like) count(`like ${like}`);
      if (like === 'passed') assert.equal(kind, 'name', 'whoever has said yes has to name something');
      if (!advice) continue;
      assert.equal(Boolean(game), advice.move === 33);
      assert.deepEqual(advice.shares.map(share => share.move).toSorted(byNumber), open.toSorted(byNumber));
      const isFar = part(move) < .05 && part(advice.move) >= .6;
      if (move === advice.move || !isWord && areAlike(one, move, advice.move)) assert.equal(like, 'same');
      else if (kind === 'name' && move >= 47 && part(move) < .01) assert.equal(like, 'tout');
      else assert.equal(like, (trick > 0 ? costs?.[move] > 0 : isFar) ? 'far' : 'other', `by ${advice.by}`);
    }
  }

  /** What holds of a review after every step, and of the deals that are kept. */
  function assertReview(page) {
    const { review, asks, network: { status } } = page, counts = countedBack(page).length, out = askedBack(page).length;
    for (const { whom, review: { kept, steps, on }, cards, at, step } of asks.splice(0)) {
      const isKi = whom === 'ki', nth = isKi ? steps.findIndex(one => one.at === at) : step, waits = one => (isKi ? one.asking || one.weighing : one.counting);
      assert.ok(isSame(kept, { cards }) && waits(steps[nth]), 'nothing is asked that is known');
      // What the other cards would have cost where you played as the KI would have comes after all the rest.
      if (on !== null && (isKi ? isUnjudged : waits)(steps[on])) assert.equal(nth, on, 'the step on show goes first');
    }
    if (!review) assert.deepEqual([out, counts], [0, 0], 'once it is closed there are no more questions');
    else {
      assert.ok(page.held.has('sheet'), 'the table stands still under it');
      // What the network has said already may still be counted out after it has failed.
      const isReady = status.state === 'ready', isLeft = !isReady && out === 1 && askedBack(page)[0].order;
      const due = review.steps.filter(({ counting }, nth) => counting && (nth === review.on || review.steps[nth].trick > 0 || !out));
      assert.deepEqual([out, counts], [Number(isLeft ? 1 : isReady && review.steps.some(({ asking, weighing }) => asking || weighing)), due.length || counts ? 1 : 0], 'one after the other, as long as there are any, and the first trick once the KI has nothing more to say');
      // Nobody waits for a KI that is not ready, and for what the cards come to only after a deal that was lost.
      if (review.on === null) assert.ok(clock.now - page.began.at < 1000 && (status.state === 'ready' && review.steps.some(isUnjudged) || review.bill?.paid[0] < 0 && review.steps.some(({ counting }) => counting)), 'after a second it is known where to begin');
      else if (clock.now - page.began.at >= 1000 && review.steps.some(({ asking }) => asking)) count('slow KI');
    }
    const all = page.deals.all();
    if (isFull) assert.ok(all.length > 0 || !played.length, 'the last deal is there');
    assert.deepEqual(all.map(kept => ({ ...kept, found: null })), played.slice(isFull ? played.length - all.length : -60), 'the deals that are over are kept, each once and in their order');
    if (played.length > all.length) count('no room');
  }

  /** What the page needs of its networks: the large one for tips, for the strong opponents and for a deal that it looks back at, and the small one for those in the
   * middle. */
  function serve({ settings: { tips, opponent }, network, small, review }) {
    for (const [one, isNeeded] of [[network, tips !== 'aus' || opponent === 'gross' || review !== null], [small, opponent === 'klein']]) {
      if (!isNeeded) one.stand('off');
      else if (one.status.state === 'off') one.stand('loading', 0);
    }
  }

  const alive = () => pages.filter(page => page.isOpen && !page.told.includes('conflict'));
  /** The questions that wait for an answer of either network, or of whoever counts. */
  const waiting = ({ network, small, reckoner }) => [...network.left, ...small.left, ...reckoner.left.filter(({ order }) => order)];
  /** Counting leaves the network's first card, or it plays any other. */
  const counted = ({ order: [first, second = null, ...others] }) => (random() < 0.5 ? { card: first, second: pick([second, null]) } : { card: pick([second ?? first, ...others]), second: null });
  /** How much less the others bring than the first of them: anything, and more than chance or not. */
  const weighed = ({ order: [, ...others] }) => (random() < .1 ? null : others.map(card => ({ card, less: 40 * random() - 20, error: 10 * random() })));
  const reckoned = question => (question.isApart ? weighed : counted)(question);
  /** Nobody is waited for, neither you nor one of the others. */
  const isIdle = page => !page.state.choices.length && !page.held.size && page.state.stage !== 'bill'
    && ![...thinking, ...waiting(page).filter(({ rank }) => rank === 0)].some(({ signal }) => !signal.aborted);
  const acts = {
    async time(page, ms = pick(page.state.window !== null && asked(page).length ? [1500, 7400, 7400] : [50, 300, 700, 1500, 6200])) {
      // The time of a held game stands still. Several windows live by one clock.
      for (let passed = 0; passed < ms; passed += STEP) {
        const before = alive().map(other => ({ other, state: other.state, isIdle: isIdle(other) }));
        for (const other of alive()) {
          if (other.held.size) continue;
          other.running += STEP;
          const { window, stands, at } = other.state;
          if (window !== null && stands && other.wanted !== at) other.waited = { at, ms: waited(other) + STEP };
        }
        // Where no timer goes off nothing else can happen.
        if (clock.pass(STEP)) await settled();
        for (const { other, state, isIdle } of before) {
          if (other.told.length) continue;
          if (state.window !== null && other.state.at !== state.at) {
            count('silence');
            assert.notEqual(other.wanted, state.at, 'whoever looks at a tip has all the time');
          }
          // No picture stands longer than its time, whatever is asked for a tip.
          if (isIdle && other.state.at === state.at && other.state.stage === state.stage) other.last.idle += STEP;
          assert.ok(other.last.idle <= (timeOf(other.state.stage) || 0), `${other.state.stage} stands for ${other.last.idle} ms`);
        }
      }
    },
    choose(page) {
      const { choices, window } = page.state;
      if (!choices.length || (window !== null && random() < 0.3)) return;
      const follows = page.tip?.state === 'there' && random() < 0.5, choice = follows ? page.tip.advice.move : pick(choices), { phase } = page.state.view;
      if (follows) count('tip followed');
      assert.ok(choices.includes(choice), 'a tip can be followed');
      page.last.isCut = true;
      // A no to Kontra or Re is heard by nobody, and one to the late Tout lets the card go that was chosen before it.
      if (choice !== 32 || phase === 'say') page.chosen = choice;
      else if (phase !== 'tout') page.chosen = null;
      page.session.choose(choice);
    },
    hurry(page) {
      if (!page.held.size && page.state.window === null) page.last.isCut = true;
      page.session.hurry();
    },
    hold(page) {
      // The review is a sheet itself, and lies over all others.
      const isOut = asked(page).length > 0, reason = page.review ? 'away' : pick(isOut ? ['sheet', 'last', 'last', 'away', 'away'] : ['sheet', 'last', 'away']), on = !page.held.has(reason) && random() < (isOut || page.review ? 0.9 : 0.5);
      if (on) page.held.add(reason); else page.held.delete(reason);
      if (on && reason === 'away' && isOut) count('sleep');
      if (on && page.review) count('sleep over a review');
      page.session.hold(reason, on);
    },
    release(page) {
      if (page.review) acts.back(page);
      const reasons = [...page.held];
      page.held.clear();
      for (const reason of reasons) page.session.hold(reason, false);
    },
    answer() {
      const tips = alive().flatMap(asked), all = [...thinking, ...pages.flatMap(waiting)];
      if (!all.length) return;
      const one = pick(tips.length && random() < 0.5 ? tips : all), { signal } = one, hasFailed = random() < 0.15;
      if (signal.aborted) count('late answer');
      else if (alive().some(page => page.held.size)) count('held answer');
      if (hasFailed) count('failed answer');
      if (one.order) {
        if (hasFailed) one.fail(pick(['late', 'failed'])); else one.say(reckoned(one));
        return;
      }
      if (one.say) {
        const favourite = any(one.open);
        if (hasFailed) one.fail(pick(['late', new Error('lost')])); else one.say({ [favourite]: .7, [pick(one.open)]: .1 + .2 * random() });
        return;
      }
      thinking.splice(thinking.indexOf(one), 1);
      if (hasFailed) one.reject(new Error('lost')); else one.resolve(one.move);
    },
    next(page) { page.session.next(); },
    restart(page) {
      if (random() > (asked(page).length ? 0.5 : 0.1)) return;
      count('restart');
      page.isRestarted = true;
      page.chosen = null;
      page.session.restart();
    },
    /** "Rückblick" stands on the bill, and where a deal was thrown in. Whoever has no KI is asked first whether he wants it. */
    review(page) {
      if (page.review || page.held.size || !isOver(page.state) || !page.reviewer.has(page.session.kept())) return;
      const found = page.deals.all().find(kept => isSame(kept, page.session.kept()))?.found;
      count(`review${page.state.stage === 'thrown' ? ' of a deal thrown in' : ''}`);
      page.held.add('sheet');
      page.lookBack();
      if (found) {
        count('review once more');
        assert.deepEqual(page.review.steps.map(({ kind, counting, like }) => [kind === 'card' && !counting, like]), found.steps.map(({ reached, like }) => [reached !== null, like]), 'what was found is there at once');
      }
      if (random() < .8) serve(page);
    },
    back(page) {
      if (!page.review) return;
      page.back();
      page.held.delete('sheet');
      serve(page);
    },
    /** To another step, or another deal. */
    look(page) {
      const { review, reviewer } = page, other = pick(page.deals.all()), show = () => reviewer.show(below(review?.steps.length)), open = () => { if (reviewer.has(other)) page.began = null; reviewer.open(other); };
      if (!review) return;
      pick([() => reviewer.go(1), () => reviewer.go(1), () => reviewer.go(-1), () => reviewer.go(-1), show, show, () => reviewer.look(), open])();
      if (page.review && !isSame(page.review.kept, review.kept)) count('another deal');
    },
    /** One of the reckoners has counted. */
    reckon() {
      const all = pages.flatMap(page => countedBack(page).map(question => ({ page, question })));
      if (!all.length) return;
      const { page: { review }, question } = pick(all), how = random();
      if (how < .1) { count('not counted'); question.fail('lost'); }
      else if (how < .2) { count('too long'); question.say(null); }
      else question.say(review.steps[question.step].open.map(card => { const points = below(121); return { card, points, all: false, none: false, paid: points > 60 ? 20 : -20 }; }));
    },
    async reload(page) {
      if (random() > (asked(page).length || askedBack(page).length ? 0.5 : 0.2)) return;
      count('reload');
      if (page.review) count('reload over a review');
      const { state } = page;
      page.close();
      page.isOpen = false;
      const again = await open();
      if (page.isOwner) assert.deepEqual([again.state.view, again.state.totals, again.state.deal], [state.view, state.totals, state.deal]);
    },
    async window(page) {
      if (random() > (asked(page).length || askedBack(page).length ? 1 : 0.3) || alive().length > 1) return;
      count('two windows');
      await open();
    },
    news() { site.deliver(); },
    /** You lift a card that may go, or put it down again. */
    lift(page) {
      const cards = page.state.choices.filter(isCard);
      page.lift(cards.length && random() < .8 ? pick(cards) : null);
    },
    /** You go through your cards, one after another, once it is known what they cost. */
    async heed(page) {
      for (const question of weighs(page)) question.say(weighed(question));
      for (const question of picks(page)) question.say({ [any(question.open)]: 1 });
      await settled();
      for (const card of page.state.choices.filter(isCard)) {
        page.lift(card);
        // That there was a warning is written down, unless another window has the game.
        if (page.told.length) return;
        assertHelp(page);
      }
    },
    /** You look behind a tip that is there. */
    weigh(page) {
      if (page.tip?.state === 'there') count('behind a tip');
      page.adviser.weigh();
    },
    want(page) {
      const { state, tip } = page;
      if (tip && tip.state !== 'there' && answers(state).length > 1) {
        page.wanted = state.at;
        page.saw.add(state.at);
        count('wish');
      }
      page.adviser.want();
    },
    tips(page) {
      const tips = pick(asked(page).length ? ['aus', 'aus', 'wunsch', 'warnen', 'immer'] : ['aus', 'wunsch', 'wunsch', 'warnen', 'immer', 'immer', 'immer']);
      if (tips === 'aus') { page.wanted = null; page.saw.delete(page.state.at); }
      page.set({ tips });
      serve(page);
    },
    opponents(page) {
      const { settings: { opponent } } = page, [question] = asked(page), [back] = askedBack(page);
      page.settings.opponent = pick(['gross', 'klein', 'einfach'].filter(other => other !== opponent));
      serve(page);
      page.look();
      if (back) {
        count('other opponents under a review');
        assert.ok(askedBack(page).includes(back), 'nor has a deal that you look back at anything to do with them');
      }
      if (!question) return;
      count('other opponents');
      assert.ok(asked(page).includes(question), 'your tip needs its network, whoever the opponents are');
    },
    network(page) {
      const network = pick([page.network, page.small]), { state, part } = network.status, before = asked(page)[0];
      if (state === 'loading') network.stand(...pick([['ready'], ['ready'], ['ready'], ['loading', Math.min(.99, part + .2)], ['failed']]));
      else if (state === 'failed') network.stand('loading', 0);
      else if (state === 'ready' && random() < 0.1) network.stand('failed');
      if (before && network === page.small) assert.equal(asked(page)[0], before, 'a tip has nothing to do with the small network');
    },
  };
  const OFTEN = [...Array(6).fill('time'), ...Array(5).fill('choose'), ...Array(5).fill('answer'), 'hurry', 'hold', 'hold', 'release', 'release', 'next', 'restart', 'reload', 'window', 'news', 'want', 'want', 'weigh', 'lift', 'lift', 'lift', 'tips', 'opponents', 'network', 'network'];

  /** What may happen while a tip is on its way, which it is seldom, and most seldom while the time for Kontra runs. */
  const MEANWHILE = ['time', 'time', 'time', 'choose', 'answer', 'answer', 'answer', 'lift', 'hold', 'hold', 'hold', 'restart', 'reload', 'window', 'window', 'tips', 'opponents', 'network'];
  /** What may happen while the KI has something to warn of, which is as seldom. */
  const QUIET = [...Array(7).fill('heed'), 'lift', 'answer', 'want', 'hold', 'tips'];
  const RUNNING = [...MEANWHILE, ...Array(12).fill('time')];
  /** What may happen while a deal is looked back at. No button lets another one begin under it, but nothing may come of that either. */
  const BACK = [...Array(6).fill('look'), ...Array(8).fill('answer'), ...Array(6).fill('reckon'), 'time', 'time', 'back', 'hold', 'hold', 'network', 'network', 'opponents', 'tips', 'restart', 'reload', 'window', 'news', 'next'];

  // Some evenings begin at the end of a deal, with others before it, and some in the middle of one.
  if (evening % 3 === 1) {
    const number = 1 + below(4), seat = below(4), deals = new Deals(site.window());
    for (let nth = 1; nth < number; nth += 1) played.push(finished(nth, (seat + number - nth) % 4, random() < .3));
    for (const kept of played) deals.add(kept);
    const last = finished(number, seat, random() < .3);
    await open(record({ deal: number, seat, cards: last.cards, moves: last.moves, totals: [0, 0, 0, 0] }));
  } else if (evening % 3 === 2) await open(midway(below(4), evening % 12 === 2), evening % 12 === 2 ? 'warnen' : pick(['warnen', 'warnen', 'immer', 'immer', 'immer']));
  else await open();
  for (let step = 0; step < STEPS; step += 1) {
    let page = pick(alive());
    // "Hier weiterspielen", where the last window was stopped by one that is closed by now.
    page ??= await open();
    const isOut = asked(page).length > 0 && random() < 0.7, isLooking = page.review !== null, isEnd = isOver(page.state) && random() < .5, isQuiet = (page.tip?.state === 'quiet' || picks(page).length > 0) && random() < .8;
    const act = pick(isLooking ? BACK : isEnd ? ['review'] : isQuiet ? QUIET : !isOut ? OFTEN : page.state.window === null ? MEANWHILE : RUNNING);
    const before = alive().map(other => ({ other, state: other.state, isHeld: other.held.size > 0, question: asked(other)[0], weighed: weighs(other)[0], early: picks(other)[0], review: other.review, back: askedBack(other)[0] }));
    await acts[act](page);
    await settled();
    if (wrong.length) throw wrong[0];
    for (const { other, state, isHeld, question, weighed, early, review, back } of before) {
      if (back && !back.isAnswered && (!other.review || !isSame(other.review.kept, review.kept))) {
        count(`review taken back: ${other.told.length ? 'conflict' : act}`);
        assert.equal(back.signal.aborted, true, 'nobody waits for what is not looked at');
      }
      if (!other.isOpen || other.told.length) assert.equal(other.review, null);
      if (isHeld && other.isOpen && other.held.size && ['time', 'answer', 'hurry', 'news', 'want', 'network'].includes(act)) assert.deepEqual([other.state.at, other.state.stage], [state.at, state.stage], `${act} moves nothing while the game is held`);
      if (question && !question.isAnswered && (!other.isOpen || other.told.length || other.state.at !== state.at || other.settings.tips === 'aus')) {
        count(`taken back: ${other.told.length ? 'conflict' : act}`);
        assert.equal(question.signal.aborted, true, 'nobody waits for what is over');
      }
      if (weighed && !weighed.isAnswered && (!other.isOpen || other.told.length || other.state.at !== state.at || other.settings.tips === 'aus')) assert.equal(weighed.signal.aborted, true, 'nor for what the others would have cost');
      if (early && !early.isAnswered && (!other.isOpen || other.told.length || other.state.at !== state.at || other.settings.tips === 'aus')) assert.equal(early.signal.aborted, true, 'nor for the card after a word that was said');
      if (!other.isOpen || other.told.length) assert.equal(other.tip, null);
    }
    for (const other of alive()) {
      assertHelp(other);
      assertReview(other);
      if (!other.isOwner) continue;
      assertSaved(other, other.state);
      const { saved } = other;
      if (saved.tipped) assert.ok(tipped.has(saved.cards.join()), 'a tip was shown in this deal');
      else if (other.tip?.state === 'there' || other.tip?.isWarned) assert.ok(other.isUnwritten, 'that a tip was shown is kept, once somebody has seen it');
    }
    if (pages.some(other => other.told.length)) count('conflict');
    assert.ok(pages.every(other => other.told.length <= 1 && !other.told.includes('warning')), 'told once, and the evening has always been kept');
    // One for the session while nothing holds it, two of the adviser's while a question is out, and one of the reviewer's until he knows where to begin.
    assert.ok(clock.timers <= alive().reduce((sum, other) => sum + (other.held.size || other.state.stands ? 0 : 1) + 2 * asked(other).length + Number(other.review?.on === null), 0), 'one timer a window, and none while it is held');
  }

  // Whatever has happened, whoever plays on comes to a bill and to the next deal.
  site.deliver();
  for (const page of alive().slice(1)) { page.close(); page.isOpen = false; }
  const page = alive()[0] ?? await open();
  acts.release(page);
  const { deal } = page.state;
  for (let step = 0; page.state.deal < deal + 2; step += 1) {
    assert.ok(step < 2000, `it goes on from ${page.state.stage}, ${page.state.view.phase}`);
    for (const { resolve, move: answer } of thinking.splice(0)) resolve(answer);
    for (const question of waiting(page)) question.say(question.order ? reckoned(question) : { [any(question.open)]: 1 });
    await settled();
    await acts.time(page, 3200);
    if (page.state.choices.length) acts.choose(page);
    if (page.state.stage === 'bill') page.session.next();
    await settled();
    if (wrong.length) throw wrong[0];
  }
  page.close();
  // Whoever goes on with a question that nobody needs any more has his answer in the end.
  const late = () => pages.flatMap(({ network }) => network.left);
  while (late().length) {
    for (const question of late()) question.say({ [question.open[0]]: 1 });
    await settled();
  }
}
