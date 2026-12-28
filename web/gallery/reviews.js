/** Deals that are over, as the review has them (`Reviewed` in types.ts): the twelfth, which runs through the other pictures of the gallery, and some for what
 * does not happen in that one. Each is told by its hands and by all that was said and played in it. What lay before you at every decision is read off that
 * here, and tests/gallery.test.js holds it to the engine. What the KI says is what the small network did say, and what the cards come to with open hands was
 * counted out. */
import { gameOf } from '../src/lib/screen.js';
import { handIn, nameOf, read } from '../tests/fixtures/by-the-rules.js';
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
        hands: left.map(hand => sorted(hand, order())), points: [...points] });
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

/** What the KI says, "H8 99.1, G10 .4" in hundredths and the most first, as advice: the first of them, or the move that the engine has put in its place. What
 * it hardly thinks of among all that is `open` is not named there. */
function adviceOf(text, open = [], by = 'ki', instead = null) {
  const named = text.split(', ').map(one => one.split(' ')).map(([word, hundredths]) => ({ move: moveOf(word), part: Number(hundredths) / 100 }));
  const shares = [...named, ...open.filter(move => !named.some(share => share.move === move)).map(move => ({ move, part: 0 }))];
  return { move: instead ? moveOf(instead) : shares[0].move, shares, by, alone: shares[0].move };
}
const partOf = ({ shares }, move) => shares.find(share => share.move === move)?.part ?? 0;
/** Another move is far off if the KI gave it under 5 in 100 and its own 60 or more. */
const likeOf = (move, advice) => (move === advice.move ? 'same' : advice.by === 'ki' && partOf(advice, move) < .05 && partOf(advice, advice.move) >= .6 ? 'far' : 'other');

/** Whether there is a step to go to from this one: of these deals each is the last that was played, but not the first that is kept. */
export const endsAt = (steps, on) => ({ earlier: true, later: steps.some(({ counts }, nth) => counts && nth > (on ?? 0)) });

/** A deal by its number, your seat, the hands by place, its record, and what was `found` of each of your decisions: what the KI `says`, and what the engine puts
 * `instead`, for which reason it does (`by`); whether the KI `errs` too often there; which `game` it would name; and what the cards come to with `open` hands,
 * in Augen or as "all" tricks. */
function reviewed({ deal, seat, hands, record, found }) {
  const dealt = hands.map(cards), moves = record.split(' ').map(moveOf), decisions = [], { over, all, bill } = through({ seat, dealt, moves }, step => decisions.push(step));
  const isYours = bill?.side.includes(0), reachedOf = text => text.split(', ').map(one => one.split(' ')).map(([card, comes]) => {
    // Between none and all it makes no difference how many tricks they are.
    const all = comes === 'all', points = all ? 120 : Number(comes), tricks = all ? 8 : 4;
    return { card: moveOf(card), points, all, none: false, paid: billOf(over, isYours ? points : 120 - points, isYours ? tricks : 8 - tricks, dealt, []).paid[0] };
  });
  const steps = decisions.map((step, n) => {
    const { says, by, instead, game: names = null, errs = false, open = null } = found[n], advice = adviceOf(says, step.open, by, instead), game = names && adviceOf(names), like = errs ? 'weak' : likeOf(step.move, advice);
    const named = over.declarer === 0 || step.view.game ? over.game : gameOf((game ?? advice).move - NAME), isKnown = like !== 'weak';
    return {
      ...step, after: step.trick === null ? null : all[step.trick], asking: false, like, advice: isKnown ? advice : null, game: isKnown ? game : null, hidesSau: false,
      counts: decisions.length === 1 || !(step.move === NO && like === 'same' && partOf(advice, NO) >= .99), hand: step.kind === 'card' ? null : { game: named, strength: handIn(named, step.view.hand.map(nameOf)) },
      counting: false, reached: open && reachedOf(open),
    };
  });
  const [first] = [step => step.like === 'far', step => step.counts].map(is => steps.findIndex(is)).filter(at => at >= 0);
  const kept = { deal, seat, cards: PLACES.flatMap(nth => dealt[(nth - seat + 4) % 4]), moves, paid: bill?.paid[0] ?? 0, tipped: false, found: null };
  return { kept, over, bill, steps, on: first ?? null, ...endsAt(steps, first ?? null) };
}

/** Resi plays with the Gras-Sau, which Sepp has; you say Kontra and win with Toni. */
export const TWELVE = reviewed({
  deal: 12, seat: 3, hands: ['EO HO GU SU H10 H8 G10 S9', 'GO SO EU HU H9 E10 E7 G8', 'H7 HK EA E8 GA G7 SK S7', 'HA EK E9 GK G9 SA S10 S8'],
  record: 'spiele nein nein nein G nein nein nein kontra nein nein nein nein GO nein nein nein nein H7 HA EO G10 G8 GA G9 HK S10 HO H9 S9 HU SK S8 EU EA E9 H8 SO G7 EK SU E10 E8 SA H10 GU E7 S7 GK',
  found: [
    { says: 'nein 99.9, spiele .1', game: 'H-Solo 100' },
    { says: 'kontra 100' },
    { says: 'EO 96.5, H8 3.5', open: 'EO 67, HO 50, GU 58, SU 58, H10 50, H8 60' },
    { says: 'H8 99.1, G10 .4, S9 .3, SU .2', open: 'HO 64, GU 61, SU 61, H10 53, H8 61, G10 67, S9 65' },
    { says: 'GU 56.9, H10 35.1, SU 7.4, H8 .4, HO .2', open: 'HO 69, GU 66, SU 66, H10 58, H8 52' },
    { says: 'H8 99.9', open: 'GU 69, SU 69, H10 61, H8 69, S9 69' },
    { says: 'H8 45.2, SU 40.1, GU 13.8, H10 .9', open: 'GU 71, SU 71, H10 63, H8 71' },
    { says: 'SU 96.7, GU 2.7, H10 .6', open: 'GU 71, SU 71, H10 63' },
    { says: 'H10 93.3, GU 6.7', open: 'GU 71, H10 71' },
  ],
});

/** You play with the Gras-Sau, which Toni has, and win. The KI too would have called her, though you have fewer cards of Schellen, and would have taken the
 * fourth trick from him: in both it errs too often. */
export const ERRS = reviewed({
  deal: 14, seat: 1, hands: ['EO EU SU HK H7 G10 G8 S8', 'HO HA H10 E10 EK E9 SA S10', 'GO GU EA E8 E7 G9 G7 SK', 'SO HU H9 H8 GA GK S9 S7'],
  record: 'nein spiele nein nein G nein nein nein nein H9 nein nein nein nein H7 H10 GU G9 GA G8 HA SA SK S7 S8 E9 EA HU SU H8 EO HO GO G10 S10 G7 GK EU EK E8 SO S9 HK E10 E7',
  found: [
    { says: 'spiele 100', game: 'G 88.8, S 11.2' },
    { says: 'G 88.8, S 11.2', errs: true },
    { says: 'HK 52.2, H7 43.5, SU 3.8, EU .5', open: 'EO 70, EU 54, SU 55, HK 53, H7 55' },
    { says: 'G8 98.7, G10 1.3', open: 'G10 45, G8 55' },
    { says: 'EU 99.6, G10 .3, SU .1', errs: true, open: 'EO 63, EU 71, SU 71, HK 71, G10 71' },
    { says: 'HK 95.3, EU 4.7', by: 'counted', instead: 'EO', open: 'EO 71, EU 63, HK 61' },
    { says: 'G10 74.7, HK 15.7, EU 9.6', by: 'counted', instead: 'EU', open: 'EU 71, HK 71, G10 71' },
    { says: 'EU 98.9, HK 1.1', open: 'EU 71, HK 71' },
  ],
});

/** You play a Herz-Solo-Tout and lead the Schellen-Sau while the others still have trumps: with seven tricks and 105 Augen it is lost. */
export const TOUT = reviewed({
  deal: 15, seat: 0, hands: ['EO GO HO SO HA H10 SA S10', 'EU GU HK EA E10 GA G10 SK', 'HU H9 H8 EK E9 GK G9 G8', 'SU H7 E8 E7 G7 S9 S8 S7'],
  record: 'spiele nein nein nein H-Solo-Tout nein nein nein nein EO nein nein nein nein HK H8 H7 SA SK H9 S7 EK E8 HA E10 GO GU HU SU HO EU G8 S8 SO G10 G9 G7 H10 GA GK E7 S10 EA E9 S9',
  found: [
    { says: 'spiele 100', game: 'S-Solo 99.7, H-Solo .3' },
    { says: 'S-Solo 99.7, H-Solo .3' },
    { says: 'SO 79.8, HO 11.6, EO 7.3, GO 1.2', open: 'EO all, GO all, HO all, SO all, HA 87, H10 88, SA 103, S10 104' },
    { says: 'HO 76.6, SO 23.4', open: 'GO all, HO all, SO all, HA 89, H10 90, SA 103, S10 104' },
    { says: 'H10 52.8, HA 40.8, HO 4, SO 2.3, S10 .1', open: 'GO 105, HO 105, SO 105, HA 105, H10 105, S10 80' },
    { says: 'SO 75.4, HO 24.4, GO .2', open: 'GO 105, HO 105, SO 105, H10 89, S10 82' },
    { says: 'SO 99, HO 1', open: 'HO 105, SO 105, H10 89, S10 89' },
    { says: 'SO 83.3, S10 16.7', open: 'SO 105, H10 105, S10 105' },
    { says: 'S10 100', open: 'H10 105, S10 105' },
  ],
});

/** You play a Schellen-Solo, and with the Eichel-Ober where an Unter would have done you lose it in the third trick. */
export const LOST = reviewed({
  deal: 16, seat: 3, hands: ['EO SO EU HU S10 S8 EA E8', 'HO GU S7 E10 EK GK G8 G7', 'GO SK E9 E7 GA HK H9 H8', 'SU SA S9 G10 G9 HA H10 H7'],
  record: 'nein nein nein spiele S-Solo nein nein nein nein G8 nein nein nein nein GA G9 S10 S8 GU SK SA G7 E7 G10 EO EA E10 E9 SU HA SO HO HK EK H8 S9 E8 H10 HU GK H9 EU S7 GO H7',
  found: [
    { says: 'spiele 100', game: 'S-Solo 99.6, S .4' },
    { says: 'S-Solo 99.6, S .4' },
    { says: 'S10 99.4, S8 .6', open: 'EO 34, SO 64, EU 64, HU 64, S10 64, S8 62, EA 33, E8 33' },
    { says: 'EO 99.3, EU .4, HU .2', open: 'EO 64, SO 56, EU 57, HU 57, S8 51, EA 42, E8 41' },
    { says: 'EU 69.6, SO 16.9, HU 11.5, E8 2, EO .1', open: 'EO 51, SO 77, EU 77, HU 77, EA 45, E8 50' },
    { says: 'EU 65.4, HU 33.3, SO 1.3', open: 'SO 50, EU 51, HU 51, EA 37, E8 37' },
    { says: 'SO 69.3, HU 17.5, EU 12.3, E8 .9', open: 'SO 36, EU 37, HU 37, E8 37' },
    { says: 'HU 74.6, EU 25.4', open: 'EU 46, HU 46' },
  ],
});

/** You play a Wenz, and win it because you take the second trick, which the KI would have left to the others. */
export const SAVED = reviewed({
  deal: 17, seat: 2, hands: ['EU EA E9 GA H7 SA SK S7', 'HU E10 GO HA H10 H9 S10 SO', 'SU EO E8 G10 GK HK S9 S8', 'GU EK E7 G9 G8 G7 HO H8'],
  record: 'nein nein spiele nein Wenz nein nein nein nein S9 nein nein nein nein G9 SK S10 SO S8 E7 SA EU HU SU GU EA E10 EO EK GA GO GK G7 E9 H9 E8 H8 H7 HA HK HO H10 G10 G8 S7',
  found: [
    { says: 'spiele 50.4, nein 49.6', game: 'Wenz 100' },
    { says: 'Wenz 100' },
    { says: 'SK 70.1, S7 29.3, SA .6', open: 'SA 63, SK 43, S7 43' },
    { says: 'S7 98.5, SA 1.5', open: 'SA 71, S7 48' },
    { says: 'EU 100', open: 'EU 69, EA 71, E9 28, GA 71, H7 62, S7 20' },
    { says: 'EA 74.2, GA 24.5, S7 1.3', open: 'EA 69, E9 36, GA 69, H7 60, S7 69' },
    { says: 'GA 99.6, S7 .3, E9 .1', open: 'E9 82, GA 82, H7 64, S7 82' },
    { says: 'E9 73.6, S7 26.4', open: 'E9 82, H7 68, S7 82' },
    { says: 'S7 97.2, H7 2.8', open: 'H7 68, S7 82' },
  ],
});

/** The deal after the twelfth, which all four of you have thrown in: you with a hand on which the KI would have played. */
export const THROWN = reviewed({
  deal: 13, seat: 2, hands: ['EO HO GU SU H10 H8 G10 S9', 'HK H7 EA E8 GA G7 SK S7', 'GO SO EU HU H9 E10 E7 G8', 'HA EK E9 GK G9 SA S10 S8'], record: 'nein nein nein nein',
  found: [{ says: 'spiele 100', game: 'G 100' }],
});
/** Another one, with a hand that the engine finds too thin. */
export const THIN = reviewed({
  deal: 21, seat: 2, hands: ['GU HA H10 H8 G10 GK SK S9', 'GO HO H7 E10 E9 G8 G7 SA', 'SO HU SU HK E8 E7 GA S8', 'EO EU H9 EA EK G9 S10 S7'], record: 'nein nein nein nein',
  found: [{ says: 'spiele 88.9, nein 11.1', by: 'thin', instead: 'nein', game: 'G 81.1, S 18.9' }],
});

/** The lost Solo once more, with a Kontra of Resi's. How sure the KI is of your words is made up here, or some of them would not stand in the strip. */
export const LONG = reviewed({
  deal: 20, seat: 3, hands: ['EO SO EU HU S10 S8 EA E8', 'HO GU S7 E10 EK GK G8 G7', 'GO SK E9 E7 GA HK H9 H8', 'SU SA S9 G10 G9 HA H10 H7'],
  record: 'nein nein nein spiele S-Solo kontra nein nein nein nein nein G8 nein nein nein nein GA G9 S10 S8 GU SK SA G7 E7 G10 EO EA E10 E9 SU HA SO HO HK EK H8 S9 E8 H10 HU GK H9 EU S7 GO H7',
  found: [
    { says: 'spiele 96, nein 4', game: 'S-Solo 99.6, S .4' },
    { says: 'S-Solo 58, S-Solo-Tout 21, S 13, Wenz 8' },
    { says: 'kontra 98.8, nein 1.2' },
    { says: 'nein 92, S-Solo-Tout 8' },
    { says: 'nein 86, kontra 14' },
    { says: 'S10 99.4, S8 .6', open: 'EO 34, SO 64, EU 64, HU 64, S10 64, S8 62, EA 33, E8 33' },
    { says: 'EO 99.3, EU .4, HU .2', open: 'EO 64, SO 56, EU 57, HU 57, S8 51, EA 42, E8 41' },
    { says: 'EU 69.6, SO 16.9, HU 11.5, E8 2, EO .1', open: 'EO 51, SO 77, EU 77, HU 77, EA 45, E8 50' },
    { says: 'EU 65.4, HU 33.3, SO 1.3', open: 'SO 50, EU 51, HU 51, EA 37, E8 37' },
    { says: 'SO 69.3, HU 17.5, EU 12.3, E8 .9', open: 'SO 36, EU 37, HU 37, E8 37' },
    { says: 'HU 74.6, EU 25.4', open: 'EU 46, HU 46' },
  ],
});
