/** Deals that are over, as the review has them (`Reviewed` in types.ts): the twelfth, which runs through the other pictures of the gallery, and some for what
 * does not happen in that one. Each is told by its hands and by all that was said and played in it. What lay before you at every decision is read off that
 * here, and tests/gallery.test.js holds it to the engine. What the cards come to with open hands was counted out. What the KI says is what a large network did say, and what a card costs beside its own was counted by one;
 * a later one may say something else, and these pictures need not change for that, as tests/looked-back.test.js holds the review itself to the one that is there. */
import { gameOf } from '../src/lib/screen.js';
import { handIn, isSame, nameOf, read } from '../tests/fixtures/by-the-rules.js';
import { cards } from '../tests/fixtures/cards.js';

const NO = 32, YES = 33, NAME = 34, KONTRA = 57, WENZ = 3, SOLO = 9, AS_TOUT = 10;
const UNTER = 3, OBER = 4, SAU = 7, HERZ = 2, PLACES = [0, 1, 2, 3], AUGEN = [0, 0, 0, 2, 3, 4, 10, 11];
/** The words of a record: "nein" is also "Weiter", and "G" calls the Gras-Sau. */
const WORDS = { nein: NO, spiele: YES, kontra: KONTRA, E: NAME, G: NAME + 1, S: NAME + 2, Wenz: NAME + WENZ, 'Wenz-Tout': NAME + WENZ + AS_TOUT };
for (const [suit, sign] of [...'EGHS'].entries()) Object.assign(WORDS, { [`${sign}-Solo`]: NAME + SOLO + suit, [`${sign}-Solo-Tout`]: NAME + SOLO + suit + AS_TOUT });
const moveOf = word => WORDS[word] ?? cards(word)[0];
const augen = all => all.reduce((sum, card) => sum + (card === null ? 0 : AUGEN[card & 7]), 0), isCourt = card => [UNTER, OBER].includes(card & 7);

// ---- What the rules make of a deal, as far as these deals need them: one plays, who says so once, and the called Sau is never yours.
function trumpsOf({ kind, suit }) {
  const court = rank => PLACES.map(one => one * 8 + rank), low = (kind === 'ruf' ? HERZ : suit) * 8;
  return kind === 'wenz' ? court(UNTER) : [...court(OBER), ...court(UNTER), ...[7, 6, 5, 2, 1, 0].map(rank => low + rank)];
}
/** A hand as it lies: the trumps from the highest, then one suit after the other. */
const sorted = (hand, trumps) => [...trumps.filter(card => hand.includes(card)), ...hand.filter(card => !trumps.includes(card)).toSorted((a, b) => (a >> 3) - (b >> 3) || b - a)];
const kindOf = (card, trumps) => (trumps.includes(card) ? -1 : card >> 3);
function bestOf(table, led, trumps) {
  const isAbove = (card, best) => (trumps.includes(card) ? !trumps.includes(best) || trumps.indexOf(card) < trumps.indexOf(best) : kindOf(card, trumps) === kindOf(best, trumps) && card > best);
  return PLACES.filter(place => table[place] !== null).reduce((best, place) => (isAbove(table[place], table[best]) ? place : best), led);
}
/** The games that a hand can name, as no more than a Rufspiel was promised. */
function games(hand) {
  const plain = suit => hand.filter(card => card >> 3 === suit && !isCourt(card)), alone = [WENZ, ...PLACES.filter(suit => plain(suit).length).map(suit => SOLO + suit)];
  return [...[0, 1, 3].flatMap((suit, n) => (plain(suit).length && !hand.includes(suit * 8 + SAU) ? [n] : [])), ...alone, ...alone.map(n => n + AS_TOUT)].map(n => NAME + n);
}
/** What an end pays you, and its bill: the Augen and the tricks of whoever played. */
function billOf({ game, declarer, partner, stake }, points, tricks, dealt, all) {
  const side = [declarer, partner].filter(place => place !== null), trumps = trumpsOf(game), isTheirs = card => side.some(place => dealt[place].includes(card)), run = trumps.findIndex(card => isTheirs(card) !== isTheirs(trumps[0]));
  const { tout, kind } = game, isWon = tout ? tricks === 8 : points > 60, length = run < 0 ? trumps.length : run, parts = [['game', kind === 'ruf' ? 20 : 50]];
  if (!tout && (isWon ? points > 90 : points < 31)) parts.push(['schneider', 10]);
  if (!tout && tricks === (isWon ? 8 : 0)) parts.push(['schwarz', 10]);
  if (length >= (kind === 'wenz' ? 2 : 3)) parts.push(['laufende', 10 * length, 1, length]);
  if (tout) parts.push(['tout', 0, 2]);
  if (stake > 1) parts.push(['kontra', 0, 2]);
  if (stake > 2) parts.push(['re', 0, 2]);
  const lines = parts.map(([what, value, times = 1, count = 1]) => ({ what, count, value, times })), value = lines.reduce((sum, line) => sum + line.value, 0) * lines.reduce((times, line) => times * line.times, 1);
  const paid = PLACES.map(place => (side.includes(place) === isWon ? 1 : -1) * value * (side.length === 1 && side.includes(place) ? 3 : 1));
  return { side, won: isWon, points: [points, 120 - points], tricks: [tricks, 8 - tricks], parts: lines, value, paid, all };
}

/** Goes through a deal, and tells before each move of yours what lay before you, if you had a choice. Gives back how it ended. */
function through({ seat, dealt, moves }, decides) {
  const placeOf = nth => (nth - seat + 4) % 4, left = dealt.map(hand => [...hand]), points = [0, 0, 0, 0], all = [], said = [], won = [0, 0, 0, 0];
  let phase = 'say', nth = 0, isEarly = false, stake = 1, game = null, declarer = null, holder = null, table = null, turn = placeOf(0);
  const told = word => said.find(entry => entry.word === word)?.place ?? null, say = (word, level = 0, named = null) => said.push({ place: phase === 'name' ? declarer : placeOf(nth), word, class: level, game: named });
  const trumps = () => (game ? trumpsOf(game) : []), order = () => trumpsOf(game ?? { kind: 'ruf' }), lies = () => table?.cards.filter(card => card !== null).length ?? 0;
  const sau = () => (game?.kind === 'ruf' ? game.suit * 8 + SAU : null), partner = () => (sau() === null ? null : dealt.findIndex(hand => hand.includes(sau())));
  const view = () => {
    const isOpen = partner() !== null && (!left[partner()].includes(sau()) || told('re') === partner()), hand = sorted(left[0], order()), isAsked = phase === 'say' && placeOf(nth) === 0;
    return {
      phase, repeats: lies() > 0 && (phase === 'kontra' || phase === 're' && isEarly), dealer: placeOf(3), turn: phase === 'over' ? null : phase === 'say' ? placeOf(nth) : phase === 'name' ? declarer : phase === 'play' ? turn : placeOf(lies()),
      hand, gap: hand.filter(card => order().includes(card)).length, hidden: 0, trumps: trumps(), said: said.map(entry => ({ ...entry })), holder, promised: holder === null ? 0 : 1,
      yes: isAsked ? (holder === null ? { word: 'spiele', class: 1, least: games(left[0])[0] < NAME + WENZ ? 1 : 4 } : { word: 'auch', class: 4, least: 4 }) : null, game, declarer: game && declarer, partner: isOpen ? partner() : null, stake,
      trick: table && { ...table, cards: [...table.cards], best: bestOf(table.cards, table.led, trumps()) }, last: all.length ? { cards: all.at(-1).cards, led: all.at(-1).led, best: all.at(-1).best } : null, won: [...won], sie: null,
    };
  };
  /** Kontra is asked for, or Re once that was said; and before the lead whoever plays alone may still make it a Tout. */
  const ask = () => { [phase, nth] = [stake === 1 ? 'kontra' : stake === 2 ? 're' : 'play', 0]; if (phase === 'play') goOn(); };
  const goOn = () => { phase = isEarly && !lies() && game.kind !== 'ruf' && !game.tout ? 'tout' : 'play'; };
  const answers = () => {
    const isOurs = [declarer, partner()].includes(0);
    if (phase === 'say') return [NO, YES];
    if (phase === 'name') return games(left[0]);
    if (phase === 'tout') return [NO, NAME + AS_TOUT + (game.kind === 'wenz' ? WENZ : SOLO + game.suit)];
    if (phase !== 'play') return isOurs === (phase === 're') ? [NO, KONTRA] : [NO];
    const hand = sorted(left[0], order()), led = table ? kindOf(table.cards[table.led], trumps()) : null, same = hand.filter(card => kindOf(card, trumps()) === led);
    return same.length ? same : hand;
  };
  for (const [at, move] of moves.entries()) {
    const who = phase === 'name' || phase === 'tout' ? declarer : phase === 'play' ? turn : placeOf(nth), open = who === 0 ? answers() : [];
    if (open.length > 1) {
      const names = open.map(nameOf), state = { game, declarer, kontra: told('kontra'), re: told('re'), hand: left[0].map(nameOf), open: names, tricks: [...all, table ?? { cards: [null, null, null, null], led: 0 }].map(trick => ({ led: trick.led, cards: trick.cards.map(card => (card === null ? null : nameOf(card))) })) };
      decides({ at, kind: phase === 'play' ? 'card' : phase, trick: phase === 'play' ? all.length : null, move, view: view(), open, facts: phase === 'play' ? Object.fromEntries(open.map(card => [card, read(state, nameOf(card))])) : {},
        hands: left.map(hand => sorted(hand, order())), closed: [0, 0, 0, 0], unseen: [], points: [...points], lies: phase === 'play' ? null : table?.cards[0] ?? null });
    }
    if (phase === 'say') {
      if (move === YES) { say('spiele', 1); holder = placeOf(nth); } else say('weiter');
      if (++nth === 4) [phase, declarer] = [holder === null ? 'over' : 'name', holder];
    } else if (phase === 'name') {
      game = gameOf(move - NAME);
      say('game', { ruf: 1, wenz: 4, solo: 5 }[game.kind] + (game.tout ? 4 : 0), game);
      ask();
    } else if (phase === 'tout') {
      // Nobody makes one of it here.
      phase = 'play';
    } else if (phase !== 'play') {
      if (move === KONTRA) {
        say(phase);
        stake *= 2;
        if (phase === 'kontra') isEarly = lies() === 0;
        ask();
      } else if (++nth === 4) goOn();
    } else {
      left[who] = left[who].filter(card => card !== move);
      table ??= { cards: [null, null, null, null], led: who, best: who };
      table.cards[who] = move;
      turn = (who + 1) % 4;
      if (lies() === 1 && !all.length) ask();
      if (lies() < 4) continue;
      const best = bestOf(table.cards, table.led, trumps());
      all.push({ ...table, best, points: augen(table.cards) });
      points[best] += augen(table.cards);
      won[best]++;
      [table, turn] = [null, best];
      if (all.length === 8) phase = 'over';
    }
  }
  const over = view(), mine = [declarer, partner()], sum = by => PLACES.filter(place => mine.includes(place)).reduce((all, place) => all + by[place], 0);
  return { over, all, bill: game && billOf({ game, declarer, partner: partner(), stake }, sum(points), sum(won), dealt, all) };
}

/** What the KI says, "H8 92.5, SU 7" in hundredths and the most first, as advice: the first of them, or the card that was counted out `instead`. What it hardly
 * thinks of among all that is `open` is not named there. */
function adviceOf(text, open = [], instead = null) {
  const named = text.split(', ').map(one => one.split(' ')).map(([word, hundredths]) => ({ move: moveOf(word), part: Number(hundredths) / 100 }));
  const shares = [...named, ...open.filter(move => !named.some(share => share.move === move)).map(move => ({ move, part: 0 }))];
  return { move: instead ? moveOf(instead) : shares[0].move, shares, by: instead ? 'counted' : 'ki', alone: shares[0].move };
}
const partOf = ({ shares }, move) => shares.find(share => share.move === move)?.part ?? 0;
/** Another move is far off if the KI gave it under 5 in 100 and its own 60 or more, or from the second trick on if it has cost something. It never
 * names a Tout, and is no measure for one. */
function likeOf(step, advice, costs) {
  const { move, kind, view, hands } = step;
  if (move === advice.move || kind === 'card' && isSame(view.game, [...hands.slice(1).flat(), ...view.trick?.cards ?? []].filter(card => card !== null).map(nameOf), nameOf(move), nameOf(advice.move))) return 'same';
  if (kind === 'name' && gameOf(move - NAME).tout && partOf(advice, move) < .01) return 'tout';
  return (costs ? costs[move] > 0 : partOf(advice, move) < .05 && partOf(advice, advice.move) >= .6) ? 'far' : 'other';
}

/** A deal by its number, your seat, the hands by place, its record, and what was `found` of each of your decisions: what the KI `says`, and nothing where you name
 * a game with a hand on which it would have passed; the card that was counted out
 * `instead`; what other cards `cost` beside the KI's, if that is anything, with in how many of a hundred deals each is worse, and better, if it is that in any; which `game` it would name, if it says yes; `why`, if a rule of thumb says that and your own move does not keep it as well; and what the cards come to with `open` hands, in Augen
 * or as "all" tricks. */
function reviewed({ deal, seat, hands, record, found }) {
  const dealt = hands.map(cards), moves = record.split(' ').map(moveOf), decisions = [], { over, all, bill } = through({ seat, dealt, moves }, step => decisions.push(step));
  const isYours = bill?.side.includes(0), reachedOf = text => text.split(', ').map(one => one.split(' ')).map(([card, comes]) => {
    // Between none and all it makes no difference how many tricks they are.
    const all = comes === 'all', points = all ? 120 : Number(comes), tricks = all ? 8 : 4;
    return { card: moveOf(card), points, all, none: false, paid: billOf(over, isYours ? points : 120 - points, isYours ? tricks : 8 - tricks, dealt, []).paid[0] };
  });
  const steps = decisions.map((step, n) => {
    const { says = null, instead = null, cost = '', game: names = null, why = null, open = null } = found[n], advice = says && adviceOf(says, step.open, instead), game = names && adviceOf(names);
    const told = cost ? cost.split(', ').map(one => one.split(' ')).map(([card, points, worse, better = 0]) => [moveOf(card), Number(points), [worse, better].map(hundredths => Math.round(hundredths * 10))]) : [], costs = step.trick ? Object.fromEntries(step.open.filter(card => card !== advice.move).map(card => [card, told.find(([other]) => other === card)?.[1] ?? 0])) : null;
    const like = advice ? likeOf(step, advice, costs) : 'passed', counts = decisions.length === 1 || !(step.move === NO && like === 'same' && partOf(advice, NO) >= .99);
    // Where nobody names a game your hand is told as in a Rufspiel, and with the card that you had led by then.
    const named = over.declarer === 0 || step.view.game ? over.game : gameOf(game ? game.move - NAME : 0), held = [...step.view.hand, ...step.lies === null ? [] : [step.lies]];
    return {
      ...step, after: step.trick === null ? null : all[step.trick], asking: false, like, advice, game, reason: why, counts, tells: counts, hand: step.kind === 'card' ? null : { game: named, strength: handIn(named, held.map(nameOf)) },
      counting: false, reached: open && reachedOf(open), weighing: false, costs, often: costs && Object.fromEntries(told.map(([card, , often]) => [card, often])), seeking: false, only: null, room: null,
    };
  });
  /** A card with which you have lost: another one would still have won. */
  const isLost = ({ move, reached }) => bill?.paid[0] < 0 && reached?.some(({ paid }) => paid > 0) && reached.some(({ card, paid }) => card === move && paid < 0);
  const [first] = [steps.findLastIndex(isLost), steps.findIndex(({ like }) => like === 'far'), steps.findIndex(({ counts }) => counts)].filter(at => at >= 0);
  const kept = { deal, seat, cards: PLACES.flatMap(nth => dealt[(nth - seat + 4) % 4]), moves, paid: bill?.paid[0] ?? 0, tipped: false, found: null };
  return { kept, isOpen: true, over, bill, steps, on: first ?? null, earlier: true, later: steps.some(({ counts }, nth) => counts && nth > (first ?? 0)) };
}

/** Resi plays with the Gras-Sau, which Sepp has; you say Kontra and win with Toni. */
export const TWELVE = reviewed({
  deal: 12, seat: 3, hands: ['EO HO GU SU H10 H8 G10 S9', 'GO SO EU HU H9 E10 E7 G8', 'H7 HK EA E8 GA G7 SK S7', 'HA EK E9 GK G9 SA S10 S8'],
  record: 'spiele nein nein nein G nein nein nein kontra nein nein nein nein GO nein nein nein nein H7 HA EO G10 G8 GA G9 HK S10 HO H9 S9 HU SK S8 EU EA E9 H8 SO G7 EK SU E10 E8 SA H10 GU E7 S7 GK',
  found: [
    { says: 'nein 100' },
    { says: 'kontra 100', why: { rule: 'kontra', who: 1 } },
    { says: 'EO 97.9, H8 2.1', why: { rule: 'takes', count: 14 }, open: 'EO 67, HO 50, GU 58, SU 58, H10 50, H8 60' },
    { says: 'H8 92.5, SU 7, GU .5', cost: 'GU 2 3.6 .9, H10 15 21.8', open: 'HO 64, GU 61, SU 61, H10 53, H8 61, G10 67, S9 65' },
    { says: 'SU 39.1, HO 33.3, GU 27.6', cost: 'H10 15 30.5, H8 4 12.5 3.9', open: 'HO 69, GU 66, SU 66, H10 58, H8 52' },
    { says: 'H8 89.1, GU 10.8, SU .1', cost: 'H10 18 15.6, S9 6 7 .8', open: 'GU 69, SU 69, H10 61, H8 69, S9 69' },
    { says: 'H8 97.6, SU 2, GU .4', cost: 'H10 37 53.1', why: { rule: 'little' }, open: 'GU 71, SU 71, H10 63, H8 71' },
    { says: 'SU 99.7, GU .3', open: 'GU 71, SU 71, H10 63' },
    { says: 'H10 100', why: { rule: 'home', card: 22 }, open: 'GU 71, H10 71' },
  ],
});

/** You play with the Gras-Sau, which Toni has, and win. In the fifth trick and in the sixth another card than the KI's own first choice was counted out. */
export const RECKONED = reviewed({
  deal: 14, seat: 1, hands: ['EO EU SU HK H7 G10 G8 S8', 'HO HA H10 E10 EK E9 SA S10', 'GO GU EA E8 E7 G9 G7 SK', 'SO HU H9 H8 GA GK S9 S7'],
  record: 'nein spiele nein nein G nein nein nein nein H9 nein nein nein nein H7 H10 GU G9 GA G8 HA SA SK S7 S8 E9 EA HU SU H8 EO HO GO G10 S10 G7 GK EU EK E8 SO S9 HK E10 E7',
  found: [
    { says: 'spiele 100', game: 'G 90.6, S 9.4' },
    { says: 'G 90.6, S 9.4' },
    { says: 'EO 58.6, H7 41, SU .2, EU .1', open: 'EO 70, EU 54, SU 55, HK 53, H7 55' },
    { says: 'G8 98, G10 2', cost: 'G10 3 7.8 2.3', open: 'G10 45, G8 55' },
    { says: 'G10 100', cost: 'EO 9 41.4', why: { rule: 'smears' }, open: 'EO 63, EU 71, SU 71, HK 71, G10 71' },
    { says: 'EU 99.5, EO .5', instead: 'EO', open: 'EO 71, EU 63, HK 61' },
    { says: 'HK 44.8, EU 28.6, G10 26.7', instead: 'EU', cost: 'HK 6 6.3, G10 7 6.3', open: 'EU 71, HK 71, G10 71' },
    { says: 'EU 98.4, HK 1.6', open: 'EU 71, HK 71' },
  ],
});

/** You play a Herz-Solo-Tout and lead the Schellen-Sau while the others still have trumps: with seven tricks and 105 Augen it is lost. */
export const TOUT = reviewed({
  deal: 15, seat: 0, hands: ['EO GO HO SO HA H10 SA S10', 'EU GU HK EA E10 GA G10 SK', 'HU H9 H8 EK E9 GK G9 G8', 'SU H7 E8 E7 G7 S9 S8 S7'],
  record: 'spiele nein nein nein H-Solo-Tout nein nein nein nein EO nein nein nein nein HK H8 H7 SA SK H9 S7 EK E8 HA E10 GO GU HU SU HO EU G8 S8 SO G10 G9 G7 H10 GA GK E7 S10 EA E9 S9',
  found: [
    { says: 'spiele 100', game: 'H-Solo 94, S-Solo 6' },
    { says: 'H-Solo 94, S-Solo 6' },
    { says: 'SO 88.9, HO 8.8, GO 2.3', why: { rule: 'draws' }, open: 'EO all, GO all, HO all, SO all, HA 87, H10 88, SA 103, S10 104' },
    { says: 'HO 94.9, GO 3.3, SO 1.8', cost: 'HA 679 75, H10 679 75, SA 295 40.6, S10 295 40.6', why: { rule: 'draws' }, open: 'GO all, HO all, SO all, HA 89, H10 90, SA 103, S10 104' },
    { says: 'H10 78.8, HA 21.2', open: 'GO 105, HO 105, SO 105, HA 105, H10 105, S10 80' },
    { says: 'HO 99.8, GO .2', why: { rule: 'draws' }, open: 'GO 105, HO 105, SO 105, H10 89, S10 82' },
    { says: 'HO 99.5, SO .5', why: { rule: 'draws' }, open: 'HO 105, SO 105, H10 89, S10 89' },
    { says: 'SO 100', open: 'SO 105, H10 105, S10 105' },
    { says: 'S10 100', why: { rule: 'stops' }, open: 'H10 105, S10 105' },
  ],
});

/** You play a Schellen-Solo, and with the Eichel-Ober where an Unter would have done you lose it in the third trick. */
export const LOST = reviewed({
  deal: 16, seat: 3, hands: ['EO SO EU HU S10 S8 EA E8', 'HO GU S7 E10 EK GK G8 G7', 'GO SK E9 E7 GA HK H9 H8', 'SU SA S9 G10 G9 HA H10 H7'],
  record: 'nein nein nein spiele S-Solo nein nein nein nein G8 nein nein nein nein GA G9 S10 S8 GU SK SA G7 E7 G10 EO EA E10 E9 SU HA SO HO HK EK H8 S9 E8 H10 HU GK H9 EU S7 GO H7',
  found: [
    { says: 'spiele 100', game: 'S-Solo 100' },
    { says: 'S-Solo 100' },
    { says: 'S10 99.8, S8 .2', why: { rule: 'home', card: 30 }, open: 'EO 34, SO 64, EU 64, HU 64, S10 64, S8 62, EA 33, E8 33' },
    { says: 'EO 99.7, EU .3', cost: 'HU 31 14.3, S8 31 14.3 3.6, E8 109 53.6', open: 'EO 64, SO 56, EU 57, HU 57, S8 51, EA 42, E8 41' },
    { says: 'HU 89.8, E8 9.7, SO .3, EU .2', cost: 'E8 79 43.8 .8, EO 82 46.1, EA 140 64.8', open: 'EO 51, SO 77, EU 77, HU 77, EA 45, E8 50' },
    { says: 'EU 96.8, HU 3.1', cost: 'E8 36 25', why: { rule: 'draws' }, open: 'SO 50, EU 51, HU 51, EA 37, E8 37' },
    { says: 'HU 94, EU 6', cost: 'E8 18 3.1', open: 'SO 36, EU 37, HU 37, E8 37' },
    { says: 'HU 95.3, EU 4.7', open: 'EU 46, HU 46' },
  ],
});

/** You play a Wenz with a hand on which the KI would have passed, and win it because you take the second trick, which it would have left to the others. */
export const SAVED = reviewed({
  deal: 17, seat: 2, hands: ['EU EA E9 GA H7 SA SK S7', 'HU E10 GO HA H10 H9 S10 SO', 'SU EO E8 G10 GK HK S9 S8', 'GU EK E7 G9 G8 G7 HO H8'],
  record: 'nein nein spiele nein Wenz nein nein nein nein S9 nein nein nein nein G9 SK S10 SO S8 E7 SA EU HU SU GU EA E10 EO EK GA GO GK G7 E9 H9 E8 H8 H7 HA HK HO H10 G10 G8 S7',
  found: [
    { says: 'nein 100' },
    {},
    { says: 'SK 100', open: 'SA 63, SK 43, S7 43' },
    { says: 'S7 92.1, SA 7.9', open: 'SA 71, S7 48' },
    { says: 'EU 100', cost: 'EA 30 25 3.1, E9 76 86.7, GA 23 33.6 3.1, H7 57 59.4, S7 79 89.1', why: { rule: 'draws' }, open: 'EU 69, EA 71, E9 28, GA 71, H7 62, S7 20' },
    { says: 'EA 97.8, S7 1.7, GA .5', cost: 'E9 81 68 3.9, H7 67 44.5 .8', open: 'EA 69, E9 36, GA 69, H7 60, S7 69' },
    { says: 'GA 99.2, S7 .7, E9 .1', cost: 'H7 141 67.2', open: 'E9 82, GA 82, H7 64, S7 82' },
    { says: 'S7 99.3, E9 .7', open: 'E9 82, H7 68, S7 82' },
    { says: 'S7 100', open: 'H7 68, S7 82' },
  ],
});

/** The deal after the twelfth, which all four of you have thrown in: you with a hand on which the KI would have played. */
export const THROWN = reviewed({
  deal: 13, seat: 2, hands: ['EO HO GU SU H10 H8 G10 S9', 'HK H7 EA E8 GA G7 SK S7', 'GO SO EU HU H9 E10 E7 G8', 'HA EK E9 GK G9 SA S10 S8'], record: 'nein nein nein nein',
  found: [{ says: 'spiele 100', game: 'G 100', why: { rule: 'strong', class: 1 } }],
});
/** Another one, in which the KI would have passed as well. */
export const AGREED = reviewed({
  deal: 21, seat: 0, hands: ['SO HU SU HK E8 E7 GA S8', 'EO EU H9 EA EK G9 S10 S7', 'GU HA H10 H8 G10 GK SK S9', 'GO HO H7 E10 E9 G8 G7 SA'], record: 'nein nein nein nein',
  found: [{ says: 'nein 100' }],
});

/** The lost Solo once more, with a Kontra of Resi's. How sure the KI is of your words is made up here, or some of them would not stand in the strip. */
export const LONG = reviewed({
  deal: 20, seat: 3, hands: ['EO SO EU HU S10 S8 EA E8', 'HO GU S7 E10 EK GK G8 G7', 'GO SK E9 E7 GA HK H9 H8', 'SU SA S9 G10 G9 HA H10 H7'],
  record: 'nein nein nein spiele S-Solo kontra nein nein nein nein nein G8 nein nein nein nein GA G9 S10 S8 GU SK SA G7 E7 G10 EO EA E10 E9 SU HA SO HO HK EK H8 S9 E8 H10 HU GK H9 EU S7 GO H7',
  found: [
    { says: 'spiele 96, nein 4', game: 'S-Solo 100' },
    { says: 'S-Solo 58, S-Solo-Tout 21, S 13, Wenz 8' },
    { says: 'kontra 98.8, nein 1.2' },
    { says: 'nein 92, S-Solo-Tout 8' },
    { says: 'kontra 98.8, nein 1.2' },
    { says: 'S10 100', why: { rule: 'home', card: 30 }, open: 'EO 34, SO 64, EU 64, HU 64, S10 64, S8 62, EA 33, E8 33' },
    { says: 'EO 94.2, EU 5.1, HU .6, S8 .1', open: 'EO 64, SO 56, EU 57, HU 57, S8 51, EA 42, E8 41' },
    { says: 'HU 96.6, SO 2.9, EU .5', cost: 'EA 36 28.9', open: 'EO 51, SO 77, EU 77, HU 77, EA 45, E8 50' },
    { says: 'EU 93.9, HU 5.4, EA .7', why: { rule: 'draws' }, open: 'SO 50, EU 51, HU 51, EA 37, E8 37' },
    { says: 'HU 72.1, EU 27.7, SO .2', open: 'SO 36, EU 37, HU 37, E8 37' },
    { says: 'HU 87.7, EU 12.3', open: 'EU 46, HU 46' },
  ],
});

/** Sepp plays an Eichel-Solo, and you say no before the lead, where the KI would have said Kontra. As Toni has led you are asked once more, and say it as the KI would have. */
export const EARLIER = reviewed({
  deal: 22, seat: 1, hands: ['GO HO EU GU HU H9 H8 G9', 'H10 HK E7 GA GK G7 S10 SK', 'EO SO SU EA E10 EK E9 SA', 'HA H7 E8 G10 G8 S9 S8 S7'],
  record: 'nein nein nein spiele E-Solo nein nein nein nein S8 nein kontra nein nein nein nein H8 SK SA EO E8 HU E7 SU G10 GO S10 G9 GA EK G8 E9 S7 GU H10 H9 HK EA H7 SO S9 EU G7 E10 HA HO GK',
  found: [
    { says: 'spiele 100', game: 'H-Solo 63.9, G 36.1', why: { rule: 'strong', class: 5 } },
    { says: 'kontra 100', why: { rule: 'kontra', who: 2 } },
    { says: 'kontra 100', why: { rule: 'kontra', who: 2 } },
    { says: 'HU 62.1, GU 31.6, G9 4.7, EU 1.1, H9 .2, H8 .2', open: 'GO 78, HO 78, EU 78, GU 78, HU 78, G9 65, H9 65, H8 65' },
    { says: 'GU 90.6, EU 8.5, HU 1', cost: 'GO 35 30.5, HO 35 30.5', open: 'GO 74, HO 74, EU 75, GU 75, HU 75' },
    { says: 'GU 84.3, EU 15.7', open: 'GO 75, HO 75, EU 75, GU 75' },
    { says: 'G9 89.3, H9 10.7', why: { rule: 'plain' }, open: 'HO 66, EU 66, GU 66, G9 75, H9 75' },
    { says: 'GU 96.8, EU 2.6, HO .5', cost: 'HO 61 31.3', open: 'HO 65, EU 70, GU 70' },
    { says: 'H9 100', why: { rule: 'plain' }, open: 'HO 65, EU 65, H9 70' },
    { says: 'HO 100', open: 'HO 70, EU 65' },
  ],
});

/** You play with the Gras-Sau, which Toni has, and Sepp says Kontra. As you are asked for a Re once more, your own Gras-Ober lies on the table already. */
export const LED = reviewed({
  deal: 23, seat: 0, hands: ['GO GU HU HA HK G10 SA S9', 'EO HO SO SU H8 E7 GK G7', 'H10 H9 E10 EK E9 E8 G9 S8', 'EU H7 EA GA G8 S10 SK S7'],
  record: 'spiele nein nein nein G nein kontra nein nein nein nein GO nein nein nein nein H8 H9 H7 GU EO H10 EU E7 E8 EA HA HU HO S8 G8 G7 G9 GA G10 SK SA SU E10 SO EK S10 HK GK E9 S7 S9',
  found: [
    { says: 'spiele 100', game: 'G 100', why: { rule: 'strong', class: 1 } },
    { says: 'G 100' },
    { says: 'nein 66.7, kontra 33.3' },
    { says: 'HK 62.9, HU 18.4, SA 13.1, G10 4.2, GU 1.4', open: 'GO 63, GU 72, HU 72, HA 68, HK 71, G10 77, SA 53, S9 64' },
    { says: 'nein 92.7, kontra 7.3' },
    { says: 'HK 93.3, HU 6.6, GU .1', cost: 'HA 3 7, S9 6 28.9 7', open: 'GU 61, HU 61, HA 58, HK 61, G10 61, SA 50, S9 50' },
    { says: 'HA 100', cost: 'HU 6 14.1, HK 5 10.2, SA 12 39.8 14.1, S9 9 27.3 18.8', open: 'HU 52, HA 54, HK 54, G10 61, SA 61, S9 50' },
    { says: 'SA 100', cost: 'S9 12 47.7 2.3', open: 'HU 46, HK 46, G10 54, SA 54, S9 54' },
    { says: 'SA 100', cost: 'S9 10 17.2', open: 'SA 46, S9 46' },
  ],
});

/** You play with the Gras-Sau, which Resi has. In the second trick your card loses the deal, and so would the KI's have done, where a third one would still have won it. */
export const NEITHER = reviewed({
  deal: 24, seat: 1, hands: ['EO HO SU HA H9 G10 GK G7', 'HU HK EA E7 GA G8 SK S8', 'GO EU GU H7 EK E8 S10 S9', 'SO H10 H8 E10 E9 G9 SA S7'],
  record: 'nein spiele nein nein G nein nein nein nein SA nein nein nein nein EO S8 S9 HO HU H7 H8 SU HK GU SO E10 H9 E7 E8 G7 GA EU G9 GO H10 HA SK S10 S7 GK G8 EK E9 G10 EA',
  found: [
    { says: 'spiele 88, nein 12', game: 'G-Solo 90.4, G 9.6' },
    { says: 'G-Solo 90.4, G 9.6' },
    { says: 'HA 100', open: 'EO 73, HO 79, SU 86, HA 86, H9 84, G10 63, GK 69, G7 69' },
    { says: 'H9 52.2, SU 16.6, HO 13, G7 9.1, GK 4.3, HA 4, G10 .8', cost: 'HO 3 17.3, HA 3 11.5', open: 'HO 54, SU 60, HA 52, H9 60, G10 67, GK 73, G7 73' },
    { says: 'H9 83.2, SU 8.3, G7 8, GK .3, HA .1', cost: 'HA 3 11.7 1.6', open: 'SU 59, HA 56, H9 59, G10 69, GK 75, G7 75' },
    { says: 'HA 100', cost: 'H9 2 16.4 2.3, G10 9 50.8 7.8, GK 7 44.5 7.8, G7 7 43.8 6.3', open: 'HA 65, H9 54, G10 75, GK 69, G7 65' },
    { says: 'GK 95.3, G7 3.4, HA .7, G10 .7', cost: 'HA 7 30.5 12.5', open: 'HA 29, G10 48, GK 54, G7 54' },
    { says: 'GK 94, G10 6', open: 'G10 48, GK 54' },
  ],
});
