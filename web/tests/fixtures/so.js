/** Whether a reason is so: each sentence that `because` can say, held to the rules and to all four hands as they lie, whatever you know of them. Read off the table,
 * with no line in common with reasons.js. */
import assert from 'node:assert/strict';
import { gameOf } from '../../src/lib/screen.js';
import { because, cardName, NAMES, SUITS } from '../../src/lib/words.de.js';

const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57, OTHERS = [1, 2, 3];
const rank = card => card & 7, suit = card => card >> 3, isOber = card => rank(card) === 4, isUnter = card => rank(card) === 3, points = card => [0, 0, 0, 2, 3, 4, 10, 11][rank(card)];
/** What there is of a suit in a hand beside its Ober and Unter, and how many trumps the hand has in the Solo of that suit, or in a Rufspiel with Herz. */
const plain = (hand, of) => hand.filter(card => suit(card) === of && !isOber(card) && !isUnter(card)), trumpsIn = (hand, of = 2) => hand.filter(card => isOber(card) || isUnter(card)).length + plain(hand, of).length;
const most = hand => Math.max(...[0, 1, 2, 3].map(of => trumpsIn(hand, of)));

/** The table as it is, with all hands: by place, what each still holds, and who plays with whom. */
function tableOf(deal, move) {
  const view = deal.view(), { cards: dealt, moves } = deal.record(), { trick, trumps, declarer, game } = view, fell = moves.filter(one => one < PASS), leads = fell.filter((_, at) => at % 4 === 0), leadOf = card => leads[fell.indexOf(card) >> 2];
  // The dealer has the last seat.
  const hands = [0, 1, 2, 3].map(place => { const seat = (3 - view.dealer + place + 4) % 4; return dealt.slice(8 * seat, 8 * seat + 8); });
  const sau = game?.kind === 'ruf' ? game.suit * 8 + 7 : null, team = [declarer, hands.findIndex(hand => hand.includes(sau))], isYours = place => team.includes(place) === team.includes(0);
  const isTrump = card => trumps.includes(card), beats = (card, other) => (isTrump(card) ? !isTrump(other) || trumps.indexOf(card) < trumps.indexOf(other) : !isTrump(other) && suit(card) === suit(other) && card > other);
  const left = hands.map(hand => hand.filter(card => !fell.includes(card))), best = trick?.cards[trick.best] ?? null, after = trick ? OTHERS.filter(place => trick.cards[place] === null) : [];
  return {
    ...view, move, sau, hands, left, isYours, isTrump, beats, best, after, wasLed: of => leads.some(card => !isTrump(card) && suit(card) === of), lies: (trick?.cards ?? []).reduce((sum, card) => sum + (card === null ? 0 : points(card)), 0),
    /** Whether one of these can still take the trick as it lies. */
    canTake: places => places.some(place => left[place].some(card => beats(card, best))),
    /** Whether anybody else has a trump, and whether all have seen that this place has none: it has laid a plain card on one. */
    hasOtherTrumps: OTHERS.some(place => left[place].some(isTrump)), isOut: place => hands[place].some(card => fell.includes(card) && !isTrump(card) && isTrump(leadOf(card))),
    /** Whether one who is against the player can know who has the called Sau: she has shown, he has said Re, or the only other one has said Kontra. */
    knowsPartner: view.partner !== null || view.said.some(({ place, word }) => word === 'kontra' && place !== 0),
  };
}

const leadsTrump = ({ trick, isTrump, move }) => !trick && isTrump(move), leadsPlain = ({ trick, isTrump, move }) => !trick && move < PASS && !isTrump(move);
/** Whether there are plain cards in your hand that somebody else could trump. */
const isInDanger = ({ left: [hand], isTrump, hasOtherTrumps }) => hasOtherTrumps && hand.some(card => !isTrump(card));
const isSure = ({ isYours, trick, after, canTake }, isOurs) => trick !== null && isYours(trick.best) === isOurs && !canTake(after.filter(place => isYours(place) !== isOurs));
/** Whether Augen are worth anything, as they are not in a Tout (R45, R54). */
const doCount = ({ game }) => !game.tout;
/** Whether a hand of so few or so small trumps could do nothing but pass. */
const isWeak = ({ hands: [hand], move }) => move === PASS && hand.filter(isUnter).length < 2 && most(hand) < 6;

/** Each sentence, and what has to be so where it is said. `named` is the game that the KI would name after a yes. */
const SENTENCES = [
  [/^Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen\.$/, table => leadsTrump(table) && table.declarer === 0 && isInDanger(table)],
  [/^Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen\.$/, table => leadsTrump(table) && table.declarer !== 0 && table.isYours(table.declarer) && isInDanger(table)],
  [/^Die Gegner haben keinen Trumpf mehr, jetzt kommt Farbe\.$/, table => leadsPlain(table) && table.declarer === 0 && OTHERS.every(place => table.isYours(place) || !table.left[place].some(table.isTrump))],
  [/^Wer nicht spielt, sucht die Sau\.( Dann zeigt sich, wer mitspielt\.)?$/, (table, shows) => leadsPlain(table) && !table.isYours(table.declarer) && suit(table.move) === table.game.suit && !table.wasLed(table.game.suit) && OTHERS.some(place => table.left[place].includes(table.sau))
    && (shows === undefined) === table.knowsPartner],
  // With a trump that is not led, though it could draw one, and is not only kept for the last trick.
  [/^Warum Farbe: Wer nicht spielt, kommt nicht mit Trumpf raus\.$/, table => leadsPlain(table) && !table.isYours(table.declarer) && table.left[0].some(table.isTrump) && table.hasOtherTrumps && table.won.reduce((sum, won) => sum + won) < 6],
  [/^Im Wenz geht über eine Sau nur ein Unter\.$/, table => leadsPlain(table) && table.game.kind === 'wenz' && rank(table.move) === 7 && Array.from({ length: 32 }, (_, card) => card).filter(card => table.beats(card, table.move)).every(isUnter)
    && table.hasOtherTrumps && !table.isOut(table.declarer)],
  [/^Den Stich hat (.+), und ihr gehört zusammen\.$/, (table, who) => isSure(table, true) && who === NAMES[table.trick.best] && !table.beats(table.move, table.best)],
  [/^Der Stich ist euch sicher, also wird geschmiert\.$/, table => doCount(table) && isSure(table, true) && points(table.move) >= 10],
  // He is named who is alone against you, and only he.
  [/^(?:Der Stich ist den Gegnern|Den Stich hat (.+)) sicher, also keine Augen dazu\.$/, (table, who) => doCount(table) && isSure(table, false) && points(table.move) === 0 && !table.beats(table.move, table.best)
    && who === (OTHERS.filter(place => !table.isYours(place)).length > 1 ? undefined : NAMES[table.trick.best])],
  [/^(\d+) Augen liegen schon da, und nach dir kommt keiner mehr\.$/, (table, lie) => doCount(table) && Number(lie) === table.lies && table.lies >= 10 && !table.after.length && !table.isYours(table.trick.best) && table.beats(table.move, table.best)],
  [/^Nach dir kommt keiner mehr, da ist die (.+) sicher daheim\.$/, (table, card) => doCount(table) && card === cardName(table.move) && points(table.move) >= 10 && table.trick && !table.after.length && table.beats(table.move, table.best)],
  [/^Für ein Spiel fehlen dir Trümpfe\.$/, table => isWeak(table) && table.yes.least === 1 && trumpsIn(table.hands[0]) < 4],
  [/^Für ein Spiel fehlen dir hohe Trümpfe\.$/, table => isWeak(table) && table.yes.least === 1 && trumpsIn(table.hands[0]) > 3 && (!table.hands[0].some(isOber) || table.hands[0].filter(card => isOber(card) || isUnter(card)).length < 2)],
  [/^Für einen Wenz fehlen dir Unter, für ein Solo Trümpfe\.$/, table => isWeak(table) && table.yes.least === 4 && table.hands[0].filter(isUnter).length < 2],
  [/^Für ein Solo fehlen dir Trümpfe\.$/, table => isWeak(table) && table.yes.least === 5],
  [/^Das ist Trumpf genug für ein (Rufspiel|Solo)\.$/, ({ move, hands: [hand] }, kind, _, named) => move === PLAY && hand.some(isOber) && (kind === 'Solo' ? named.kind === 'solo' && trumpsIn(hand, named.suit) > 6 : named.kind === 'ruf' && trumpsIn(hand) > 4)],
  [/^Von (.+) hast du nur (\d) Karten?, da bist du schnell frei\.$/, ({ move, hands: [hand] }, name, count) => {
    const { suit: called } = gameOf(move - NAME), lengths = [0, 1, 3].map(of => plain(hand, of)).filter(cards => cards.length && !cards.some(card => rank(card) === 7)).map(cards => cards.length);
    return name === SUITS[called] && Number(count) === plain(hand, called).length && Math.min(...lengths) === Number(count) && Number(count) < 3;
  }],
  [/^Bei der gerufenen Sau ist (deine?) (.+) gut aufgehoben\.$/, ({ move, hands: [hand] }, article, name) => {
    const card = Math.max(...plain(hand, gameOf(move - NAME).suit));
    return name === cardName(card) && points(card) > 3 && (article === 'dein') === (rank(card) === 5);
  }],
  [/^Deine hohen Trümpfe fehlen (.+)\.$/, (table, who) => table.move === KONTRA && who === NAMES[table.declarer] && !table.isYours(table.declarer) && table.hands[0].filter(card => isOber(card) || isUnter(card)).length > 2],
  // Whoever has all that are higher, as far as he needs them, leads them from the top until you have none left.
  [/^Für ein Kontra fehlen dir sichere Trumpfstiche\.$/, ({ move, trumps, hands: [hand] }) => {
    const own = trumps.filter(card => hand.includes(card)), others = trumps.filter(card => !hand.includes(card));
    return move === PASS && (!own.length || trumps.indexOf(others[own.length - 1]) < trumps.indexOf(own[0]));
  }],
];

/** Holds a reason for this move to the deal, and gives back its sentence. `named` is the move that would name the KI's game, after "Ich spiele". */
export function assertSo(reason, move, deal, named = null) {
  const words = because(reason).replaceAll('\u00a0', ' '), said = words.replace(/^Warum: /, ''), found = SENTENCES.filter(([sentence]) => sentence.test(said));
  assert.equal(found.length, 1, `nobody has checked "${words}"`);
  const [[sentence, isSo]] = found, [, ...parts] = sentence.exec(said);
  assert.ok(isSo(tableOf(deal, move), parts[0], parts[1], named && gameOf(named - NAME)), `"${words}" is not so for ${move} in ${JSON.stringify(deal.view())}`);
  return words;
}

/** Whether what stands behind "Im Schnitt" is so: the KI's card brings so many `points` more than another, which is worse in `worse` of all deals and better in `better` of them, parts of 1, or null where nobody knows that.
 * @param {string} average @param {number} points @param {{ worse: number, better: number } | null} often @param {string} where */
export function assertOften(average, points, often, where) {
  if (!points || !often) return assert.equal(average, points ? `Im Schnitt ${points} Punkte mehr.` : 'Im Schnitt kaum ein Unterschied.', where);
  const [, told, nearly = null, tenths = null, rest = ''] = /^Im Schnitt (\d+) Punkte mehr: besser in (?:(wenigen|fast allen)|(\d) von 10) Verteilungen(.*)\.$/.exec(average) ?? assert.fail(`${where}: ${average}`), { worse, better } = often, HAIR = .0006;
  assert.equal(Number(told), points, `${where}: ${average}`);
  if (tenths) assert.ok(worse > .05 - HAIR && worse < .95 + HAIR && Math.abs(worse - Number(tenths) / 10) < .05 + HAIR, `${where}, ${worse}: ${average}`);
  else assert.ok(nearly === 'wenigen' ? worse < .05 + HAIR : worse > .95 - HAIR, `${where}, ${worse}: ${average}`);
  if (nearly === 'fast allen') return assert.equal(rest, '', where);
  if (rest === ', sonst gleich') return assert.ok(better < .05 + HAIR, `${where}, ${better}: ${average}`);
  const [, less, whole = ''] = /^, schlechter in (\d)( von 10)?$/.exec(rest) ?? assert.fail(`${where}: ${average}`), most = tenths ? 10 - Number(tenths) : 9;
  // Of ten there are only ten, so where both have been rounded up this one is a whole tenth too low at most.
  return assert.ok(better > .05 - HAIR && (Math.abs(better - Number(less) / 10) < .05 + HAIR || Number(less) === most && better > most / 10) && Boolean(whole) === !tenths && Number(less) <= most, `${where}, ${better}: ${average}`);
}
