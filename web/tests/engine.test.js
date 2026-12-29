import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import init, { Deal, price, Review } from '../src/wasm/schafkopf.js';
import { cards } from './fixtures/cards.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const RULES = { farbwenz: false, geier: false, kontra: true, partnerRe: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };
const NO = 32, YES = 33, RUF_GRAS = 35, KONTRA = 57;

/** One deal by hand. The person deals, the one on the left calls the Gras-Sau, the one opposite has it, and the person says Kontra. */
const CARDS = [
  12, 9, 18, 19, 3, 28, 6, 0,
  16, 15, 21, 29, 7, 8, 1, 24,
  23, 10, 30, 25, 2, 5, 31, 13,
  4, 14, 20, 26, 17, 27, 22, 11,
];
const AUCTION = [YES, NO, NO, NO, RUF_GRAS, NO, NO, NO, NO];
const KONTRA_ON_THE_LEAD = [12, NO, NO, NO, KONTRA, NO, NO, NO, NO];
const PLAYED = [16, 23, 4, 14, 9, 15, 10, 21, 30, 20, 18, 26, 19, 29, 25, 3, 7, 2, 17, 28, 8, 5, 27, 6, 1, 31, 22, 11, 0, 24, 13];
const MOVES = [...AUCTION, ...KONTRA_ON_THE_LEAD, ...PLAYED];

test('the person sees the deal from their own place', () => {
  const said = (place, word, more) => ({ place, word, class: 0, game: null, ...more });
  const game = { kind: 'ruf', suit: 1, tout: false };
  const deal = Deal.restore(RULES, 3, CARDS, MOVES.slice(0, 27));
  assert.deepEqual(deal.view(), {
    phase: 'play', repeats: false, dealer: 0, turn: 0, hand: [20, 11, 27, 22, 17, 26], gap: 5, hidden: 0,
    trumps: [4, 12, 20, 28, 3, 11, 19, 27, 23, 22, 21, 18, 17, 16],
    said: [said(1, 'spiele', { class: 1 }), said(2, 'weiter'), said(3, 'weiter'), said(0, 'weiter'), said(1, 'game', { class: 1, game }), said(0, 'kontra')],
    holder: 1, promised: 1, yes: null, game, declarer: 1, partner: 2, stake: 2,
    trick: { cards: [null, null, 21, 30], led: 2, best: 2 }, last: { cards: [14, 9, 15, 10], led: 0, best: 2 }, won: [1, 0, 1, 0], sie: null,
  });
  assert.deepEqual(deal.choices(), [20, 11, 27, 22, 17]);
  assert.deepEqual([deal.why(26), deal.why(20), deal.bill()], [{ reason: 'trump', suit: null }, null, null]);

  for (const move of MOVES.slice(27)) deal.play(move);
  assert.deepEqual(deal.bill(), {
    side: [1, 2], won: false, points: [49, 71], tricks: [4, 4],
    parts: [{ what: 'game', count: 1, value: 20, times: 1 }, { what: 'kontra', count: 1, value: 0, times: 2 }], value: 40, paid: [40, -40, -40, 40],
    all: [
      { cards: [4, 12, 16, 23], led: 1, best: 0, points: 17 }, { cards: [14, 9, 15, 10], led: 0, best: 2, points: 21 },
      { cards: [20, 18, 21, 30], led: 2, best: 0, points: 17 }, { cards: [26, 19, 29, 25], led: 0, best: 1, points: 6 },
      { cards: [17, 3, 7, 2], led: 1, best: 1, points: 13 }, { cards: [27, 28, 8, 5], led: 1, best: 1, points: 9 },
      { cards: [22, 6, 1, 31], led: 1, best: 0, points: 31 }, { cards: [11, 0, 24, 13], led: 0, best: 0, points: 6 },
    ],
  });
  assert.deepEqual([deal.turn(), deal.choices(), deal.record().moves], [-1, [], MOVES]);
  deal.free();
});

test('asked for Kontra, whoever plays the next card may pick it, and nobody sees who is asked', () => {
  const asked = [...AUCTION, 12, NO];
  const partner = Deal.restore(RULES, 1, CARDS, asked), opponent = Deal.restore(RULES, 3, CARDS, asked);
  assert.deepEqual(partner.choices(), [NO, 21, 16], 'the partner cannot say it, and has to follow the trump');
  assert.deepEqual(partner.why(15), { reason: 'trump', suit: null });
  assert.deepEqual([opponent.choices(), opponent.turn(), opponent.view().turn], [[], 2, 2]);
  partner.play(NO);
  assert.deepEqual([partner.turn(), partner.view().turn, partner.choices()], [1, 0, []], 'still the next to play, and not asked any more');
  assert.deepEqual([Deal.restore(RULES, 1, CARDS, AUCTION.slice(0, 5)).view().repeats, partner.view().repeats], [false, true], 'before the lead, and once more when the first card lies');
  partner.free(); opponent.free();
});

let state = 1;
const random = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0);

/** The plain player's move. It never doubles, so what is asked around the first card is left to chance. */
function next(deal, phase) {
  if (['say', 'name', 'play'].includes(phase)) return deal.plain(random());
  const { mask } = deal.question(), open = [...mask.keys()].filter(move => mask[move]);
  return open[(random() >>> 16) % open.length];
}

/** What TypeScript has to say about these lines, as if they stood in a file beside types.ts. */
function complaints(lines) {
  const file = fileURLToPath(new URL('../src/lib/engine-values.ts', import.meta.url)).replaceAll('\\', '/');
  const source = ['import type { Bill, Counted, Deal, Facts, Position, Priced, Reached, Review, Step, Strength, View, Why } from \'./types\';', 'import { Deal as Built, Review as BuiltReview } from \'../wasm/schafkopf.js\';', ...lines].join('\n');
  const options = { strict: true, noEmit: true, skipLibCheck: true, types: [], target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler };
  const host = ts.createCompilerHost(options), read = host.getSourceFile;
  host.getSourceFile = (name, ...more) => name === file ? ts.createSourceFile(name, source, options.target) : read(name, ...more);
  return ts.getPreEmitDiagnostics(ts.createProgram([file], options, host)).map(found => ts.flattenDiagnosticMessageText(found.messageText, '\n'));
}

test('everything the engine says of whole deals is as types.ts describes it', () => {
  const values = [];
  const keep = (type, value) => values.push(`export const value${values.length}: ${type} = ${JSON.stringify(value)};`);
  const look = deal => {
    keep('View', deal.view());
    keep('number[]', deal.choices());
    keep('Bill | null', deal.bill());
    for (let move = 0; move <= 58; move++) if (deal.why(move)) keep('Why', deal.why(move));
    for (let card = 0; card < 32; card++) if (deal.facts(card)) keep('Facts', deal.facts(card));
    const yes = deal.ifYes();
    if (yes) assert.deepEqual(Object.entries(yes).map(([key, value]) => [key, value.constructor.name]), [['planes', 'Uint8Array'], ['mask', 'Uint8Array']]);
    assert.equal(typeof deal.isThin(), 'boolean');
    const position = deal.position();
    keep('Position | null', position);
    // To count takes a moment, so that is done for one place in some of the deals.
    if (position && deal.turn() === 0) for (const hands of [null, new Float32Array(96)]) keep('Counted', deal.best(deal.choices(), hands));
  };
  for (let seat = 0; seat < 8; seat++) {
    const rules = seat < 4 ? RULES : { ...RULES, klopfen: true, farbwenz: true, geier: true };
    const deal = Deal.fresh(rules, seat % 4, random(), random());
    for (let game = 0; game < 23; game++) keep('ReturnType<Deal[\'sorted\']>', deal.sorted(game));
    for (let game = 0; game < 23; game++) keep('Strength', deal.strength(game));
    for (look(deal); deal.turn() >= 0; look(deal)) deal.play(next(deal, deal.view().phase));
    const record = deal.record(), again = Deal.restore(rules, seat % 4, record.cards, record.moves);
    keep('ReturnType<Deal[\'record\']>', record);
    assert.deepEqual([again.view(), again.bill()], [deal.view(), deal.bill()]);
    deal.free(); again.free();
    const review = Review.of(rules, seat % 4, record.cards, record.moves), steps = review.steps();
    keep('Step[]', steps);
    for (const step of steps.keys()) {
      for (const [type, value] of [['number[][]', review.hands(step)], ['number[]', review.points(step)], ['ReturnType<Review[\'after\']>', review.after(step)], ['Reached[] | null', review.reached(step, 100000)]]) keep(type, value);
    }
    review.free();
  }
  const others = Array.from({ length: 32 }, (_, card) => card).filter(card => ![3, 4].includes(card % 8));
  const sie = Deal.restore(RULES, 2, [4, 12, 20, 28, 3, 11, 19, 27, ...others], []);
  assert.deepEqual(sie.view().sie, [4, 12, 20, 28, 3, 11, 19, 27]);
  look(sie);
  assert.deepEqual(complaints([...values, 'export const made: [typeof Deal.fresh, typeof Deal.restore] = [Built.fresh, Built.restore];',
    'export const deal = (built: Built): Deal => built;', 'export const review: [typeof Review.of, (built: BuiltReview) => Review] = [BuiltReview.of, built => built];']), []);

  // A word that is not in the type, a key too many and one too few.
  const view = sie.view(), { sie: _, ...less } = view;
  const wrong = [{ ...view, phase: 'done' }, { ...view, points: 1 }, less].map((value, at) => `export const wrong${at}: View = ${JSON.stringify(value)};`);
  assert.equal(complaints(wrong).length, 3, 'it does complain');
  sie.free();
});

/** A game with real cards of which nothing is told but this. */
const told = more => ({ declarer: null, kind: null, partner: null, points: null, runs: 0, tout: false, schwarz: false, all: null, kontra: false, re: false, ...more });

test('a deal told as a game with real cards costs what the engine pays for it, by place', () => {
  const values = [], kinds = new Set();
  for (let count = 0; count < 200; count++) {
    const rules = count % 2 ? { ...RULES, klopfen: true, farbwenz: true, geier: true } : RULES, deal = Deal.fresh(rules, count % 4, random(), random());
    while (deal.turn() >= 0) deal.play(next(deal, deal.view().phase));
    const bill = deal.bill(), { game } = deal.view();
    deal.free();
    if (!bill) continue;
    const { won, parts, value, paid, side: [declarer, partner = null], points, tricks } = bill, count_ = what => parts.find(part => part.what === what)?.count ?? 0, isCounted = !game.tout && game.kind !== 'sie';
    const found = price(rules, told({ declarer, kind: game.kind, partner, points: isCounted ? points[0] : null, runs: count_('laufende'), tout: game.tout, schwarz: isCounted && tricks.includes(0), all: game.tout ? tricks[0] === 8 : null,
      knocks: count_('klopfen'), kontra: count_('kontra') > 0, re: count_('re') > 0 }));
    assert.deepEqual([found.cannot, found.lacks, found.price], [null, null, { won, parts, value, paid }]);
    values.push(found);
    kinds.add(`${game.kind} ${game.tout}`);
  }
  assert.ok(values.length > 100 && kinds.size > 4, `${values.length} bills of ${[...kinds]}`);
  values.push(price(RULES, told()), price(RULES, told({ declarer: 0, kind: 'sie' })), price(RULES, told({ kind: 'ruf', tout: true })));
  assert.deepEqual(values.slice(-3).map(({ cannot, lacks, laufende, price }) => [cannot, lacks, laufende, price?.paid]), [[null, 'declarer', null, undefined], [null, null, null, [1560, -520, -520, -520]], ['tout', null, [3, 14], undefined]]);
  assert.deepEqual(complaints(values.map((value, at) => `export const value${at}: Priced = ${JSON.stringify(value)};`)), []);
});

test('what cannot be told of any game is an Error, and what this table does not play is refused by its name', () => {
  for (const wrong of [undefined, null, {}, told({ declarer: 4 }), told({ declarer: -1 }), told({ partner: 4 }), told({ kind: 'ramsch' }), told({ points: 71.5 }), told({ points: -1 }), told({ points: '71' }), told({ runs: null }), told({ kontra: undefined }), told({ all: 1 })]) {
    assert.throws(() => price(RULES, wrong), error => error instanceof Error && !(error instanceof WebAssembly.RuntimeError), JSON.stringify(wrong));
  }
  assert.throws(() => price({ ...RULES, ruf: null }, told()));
  assert.deepEqual([told({ kind: 'geier' }), told({ kind: 'farbwenz' }), told({ knocks: 1 })].map(game => price(RULES, game).cannot), ['kind', 'kind', 'knocks']);
  assert.equal(price(RULES, told({ declarer: 2, kind: 'ruf', partner: 3, points: 71 })).price.value, 20, 'and the engine goes on');
});

test('what cannot be is an Error, and the engine plays on', () => {
  const deal = Deal.fresh(RULES, 0, 1, 2), before = deal.view(), { cards } = deal.record();
  for (const attempt of [
    () => Deal.fresh(undefined, 0, 1, 2), () => Deal.fresh({ ...RULES, kontra: undefined }, 0, 1, 2), () => Deal.fresh({ ...RULES, ruf: -20 }, 0, 1, 2),
    () => Deal.fresh(RULES, 4, 1, 2), () => Deal.fresh(RULES, undefined, 1, 2), () => Deal.fresh(RULES, 0, Math.PI / 4, 2), () => Deal.fresh(RULES, 0, 1, 2 ** 32),
    () => Deal.restore(RULES, 0, cards.slice(1), []), () => Deal.restore(RULES, 0, [...cards.slice(1), 32], []), () => Deal.restore(RULES, 0, null, []),
    () => Deal.restore(RULES, 0, cards, [99]), () => Deal.restore(RULES, 0, cards, [null]), () => Deal.restore(RULES, 0, cards, [YES, 1.5]),
    () => deal.play(cards[0]), () => deal.play(undefined), () => deal.play(-1), () => deal.why(NaN), () => deal.sorted(23), () => deal.strength(23), () => deal.strength(undefined),
    () => deal.facts(undefined), () => deal.facts(-1), () => deal.counted([]), () => deal.counted(undefined), () => deal.counted([-1]), () => deal.corrected(undefined),
    () => deal.best([], null), () => deal.best([NO, YES], null), () => deal.best(undefined, null), () => Review.of(RULES, 0, cards, []),
  ]) assert.throws(attempt, error => error instanceof Error && !(error instanceof WebAssembly.RuntimeError), String(attempt));
  assert.deepEqual(deal.view(), before);
  deal.play(YES);
  assert.equal(deal.view().holder, 0);
  deal.free();
});

/** The numbers of the sample for who has which card, a byte each of which 16 are one. */
const read = text => Float32Array.from(new Int8Array(Buffer.from(text, 'base64')), number => number / 16);

test('the engine of the page finds the very card that the training\'s own library finds, for the same position, the same order and the same numbers for the other hands', t => {
  const { played } = JSON.parse(readFileSync(new URL('./fixtures/counted.json', import.meta.url)));
  let counted = 0, changed = 0, took = 0;
  for (const { seed, choices } of played) {
    const deal = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), left = [...choices];
    while (deal.turn() >= 0) {
      const { mask } = deal.question(), open = [...mask.keys()].filter(move => mask[move]), choice = open.length > 1 ? left.shift() : open[0], position = deal.position();
      assert.equal(position !== null, typeof choice === 'object', `deal ${seed}, move ${deal.record().moves.length}: what is counted out here is counted out there`);
      if (position === null) { deal.play(choice); continue; }
      // As in the worker: from what whoever has the turn knows, and not from the deal itself.
      const known = Deal.restore(position.rules, 0, position.cards, position.moves), begun = performance.now(), { card } = known.best(choice.order, read(choice.hands));
      took += performance.now() - begun;
      known.free();
      assert.equal(card, choice.card, `deal ${seed}, move ${position.moves.length}`);
      counted += 1;
      changed += Number(card !== choice.order[0]);
      deal.play(card);
    }
    assert.equal(left.length, 0);
    deal.free();
  }
  assert.ok(counted > 200 && changed > 30, `${counted} cards, ${changed} of them changed`);
  t.diagnostic(`${counted} cards, ${(took / counted).toFixed(1)} ms each`);
});

test('the network is asked with the cards and the open moves of whoever is next', () => {
  const deal = Deal.restore(RULES, 3, CARDS, MOVES.slice(0, 27)), { planes, mask } = deal.question();
  assert.ok(planes instanceof Uint8Array && mask instanceof Uint8Array && planes.length % 32 === 0);
  const set = bytes => [...bytes.keys()].filter(at => bytes[at]);
  assert.deepEqual([set(planes.subarray(0, 32)), set(mask), mask.length], [[11, 17, 20, 22, 26, 27], [11, 17, 20, 22, 27], 59]);
  assert.equal(deal.ifYes(), null, 'nothing is to be said any more');
  deal.free();
});

test('whoever could say that he plays is asked ahead for his game, and told where his hand is too thin; and in the last tricks the engine counts', () => {
  // The first to speak has H9 H8 H7 and nothing beside them, the second EO GO HO GU HA H10 HK and could play anything.
  const hands = cards('H9 H8 H7 E8 GK G8 S10 S7 EO GO HO GU HA H10 HK E7 EU HU SU SO EA GA SA E9 E10 EK G10 G9 G7 SK S9 S8');
  const deal = Deal.restore(RULES, 2, hands, []), { planes, mask } = deal.ifYes();
  assert.deepEqual([[...planes.keys()].filter(at => at < 32 && planes[at]), [...mask.keys()].filter(move => mask[move])],
    [hands.slice(0, 8).toSorted((a, b) => a - b), [34, 35, 36, 37, 43, 44, 45, 46, 47, 53, 54, 55, 56]]);
  assert.equal(deal.isThin(), true);
  deal.play(NO);
  assert.equal(deal.isThin(), false, 'a good hand');
  deal.play(NO); deal.play(NO);
  assert.equal(deal.isThin(), true, 'the last one has no trump at all');
  deal.play(YES);
  assert.deepEqual([deal.ifYes(), deal.isThin()], [null, false], 'he has said it');
  deal.free();
  // A Wenz whose player leads to the sixth trick with EU G10 G7, while HU and SU are out: a network leads the G10 and loses it.
  const wenz = 'GO H8 SU S10 E9 EK G9 SA EA G7 GK G10 EU GU H9 HA E10 G8 S8 S9 E7 EO H7 H10 E8 HU SO SK GA HO HK S7', first = [NO, YES, NO, NO, 37, NO, NO, NO, NO, ...cards('SA'), NO, NO, NO, NO];
  const lost = Deal.restore(RULES, 0, cards(wenz), [...first, ...cards('GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8')]);
  const [ten, seven, unter] = cards('G10 G7 EU'), order = [ten, seven, unter];
  assert.deepEqual([ten, seven, unter, NO, YES, 99].map(move => lost.corrected(move)), [unter, unter, unter, NO, YES, 99]);
  assert.deepEqual([order, [seven, unter, ten], [unter, ten, seven], [NO, ten], [YES], [99, unter]].map(order => lost.counted(order)), [unter, unter, unter, NO, YES, 99]);
  // The same over deals that a network thinks likely, whatever it may think. What is no answer of a network is an Error.
  for (const hands of [new Float32Array(96), new Float32Array(96).fill(7), Float32Array.from({ length: 96 }, (_, at) => at % 5)]) assert.equal(lost.counted(order, hands), unter);
  for (const hands of [new Float32Array(95), new Float32Array(0), new Float32Array(96).fill(NaN)]) {
    assert.throws(() => lost.counted(order, hands), error => error instanceof Error && !(error instanceof WebAssembly.RuntimeError));
  }
  lost.free();
  // The first trick goes to whoever plays, and the last one could give him the Zehn: where nothing is counted yet the first of the order stands, and only the
  // rules of thumb would have it otherwise.
  const seed = 9_000_000_000_170, early = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), [zehn, koenig] = cards('S10 SK');
  for (const move of [YES, NO, NO, NO, 34, NO, KONTRA, NO, NO, NO, NO, ...cards('SA'), NO, NO, NO, NO, ...cards('S7 E7')]) early.play(move);
  assert.deepEqual([early.counted([zehn, koenig]), early.corrected(zehn)], [zehn, koenig]);
  early.free();
});
