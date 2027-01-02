/** Every sentence that the review says of a card is so: it is held to the deal as it really lay, by the rules alone, and there is none that this does not know. The deals are played
 * by chance, and what the KI says is made up, since what follows from the cards has to be true whoever advises. With DEALS=1000 it is a longer look. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { pastOf } from '../src/lib/past.js';
import { RULES } from '../src/lib/settings.js';
import { cardName, NAMES, SUITS } from '../src/lib/words.de.js';
import { isSame, nameOf } from './fixtures/by-the-rules.js';
import { Deal, Review } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { lookedBack, reckoner } from './fixtures/looked-back.js';
import { assertOften, assertSo } from './fixtures/so.js';

const DEALS = Number(process.env.DEALS ?? 200), AUGEN = [0, 0, 0, 2, 3, 4, 10, 11], OBER = 4, UNTER = 3, SAU = 7, HERZ = 2;
const points = card => AUGEN[card & 7], byName = name => Array.from({ length: 32 }, (_, card) => card).find(card => cardName(card) === name), placeOf = name => NAMES.indexOf(name);
const TOPS = ['höchste Eichel', 'höchstes Gras', 'höchstes Herz', 'höchste Schellen'], SUIT = SUITS.join('|'), CARD = `(?:${SUIT})-[A-Zäöü][a-zäöüß]+`, WHO = NAMES.slice(1).join('|'), ALL = `(?:${WHO})(?:(?:, | und )(?:${WHO}))*`;

/** What the rules make of a game: whether a card is trump, which suit it belongs to otherwise, and how high it is. A Wenz has the Ober among its plain cards. */
function rulesOf({ kind, suit }) {
  const isWenz = kind === 'wenz', isTrump = card => (card & 7) === UNTER || !isWenz && ((card & 7) === OBER || card >> 3 === (kind === 'ruf' ? HERZ : suit));
  const group = card => (isTrump(card) ? 'trump' : card >> 3), high = card => (isTrump(card) ? 100 + ({ [OBER]: 40, [UNTER]: 20 }[card & 7] ?? 0) + ([OBER, UNTER].includes(card & 7) ? 3 - (card >> 3) : card & 7) : isWenz && (card & 7) === OBER ? 2.5 : card & 7);
  return { isTrump, group, isAbove: (card, other) => (group(card) === group(other) ? high(card) > high(other) : isTrump(card)) };
}

/** What lay there as this card could be played, and what may be said of it: each piece of a sentence with what has to be so. */
function known({ step: { view, hands, open, trick: nth, after }, over, bill, card }) {
  const { isTrump, group, isAbove } = rulesOf(over.game), { tout } = over.game, { trick } = view, ours = place => bill.side.includes(place) === bill.side.includes(0), others = [1, 2, 3], suit = card >> 3;
  const lying = trick?.cards ?? [null, null, null, null], led = trick ? lying[trick.led] : card, best = trick && lying[trick.best], isTaken = best === null || isAbove(card, best) && (isTrump(card) || group(card) === group(led));
  const sau = over.game.kind === 'ruf' ? over.game.suit * 8 + SAU : null, earlier = bill.all.slice(0, nth), later = others.filter(place => lying[place] === null);
  /** What somebody may play to this trick: whoever can follow has to, and the called Sau comes when her suit is led. */
  const answers = place => { const same = hands[place].filter(other => group(other) === group(led)); return same.includes(sau) && !earlier.some(({ cards, led }) => group(cards[led]) === group(sau)) ? [sau] : same.length ? same : hands[place]; };
  /** Whether somebody of the other side who is yet to play has something above this one. */
  const isInDanger = top => later.some(place => !ours(place) && answers(place).some(other => isAbove(other, top) && (isTrump(other) || group(other) === group(led))));
  const held = others.flatMap(place => hands[place]), wasLed = one => earlier.some(({ cards, led }) => group(cards[led]) === one), isWorth = n => points(card) === Number(n), names = all => all.split(/, | und /).map(placeOf);
  const comes = () => trick === null && group(card) === group(sau ?? -1) && held.includes(sau) && !wasLed(group(sau)) && (card !== after.cards[0] || after.cards.includes(sau));
  const open_ = `(${ALL}) (?:kommt|kommen) noch`, areLater = all => names(all).every(place => later.includes(place)), NONE = ['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen'];
  // Whoever you know to be with you takes nothing from you.
  const isOpen = all => areLater(all) && !names(all).some(place => ours(place) && [view.partner, view.declarer].includes(place));
  return [
    ['sucht die Sau', () => comes() && view.declarer !== 0], ['die Sau muss kommen', () => comes() && view.declarer === 0],
    ['kein Gegner kann drüber', () => trick === null && !isInDanger(card)],
    ['(\\d+) höherer? draußen', n => trick === null && isTrump(card) && held.filter(other => isTrump(other) && isAbove(other, card)).length === Number(n)],
    [`(${ALL}) (?:hat|haben) (${NONE.join('|')})`, (all, none) => trick === null && none === NONE[group(card)] && names(all).every(place => !hands[place].some(other => group(other) === group(card)))],
    [`(${CARD}) noch draußen`, name => trick === null && held.includes(byName(name)) && group(byName(name)) === group(card) && isAbove(byName(name), card)],
    ['Stich sicher', () => trick !== null && isTaken && !isInDanger(card)],
    [`sticht, ${open_}`, all => trick !== null && isTaken && isOpen(all)],
    ['sticht nicht', () => trick !== null && !isTaken],
    [`gehört euch, ${open_}`, all => trick !== null && ours(trick.best) && !isTaken && isOpen(all)],
    ['gehört euch', () => trick !== null && ours(trick.best) && !isTaken && !isInDanger(best)],
    [`euer Stich, ${open_}`, all => trick !== null && ours(trick.best) && isTaken && isOpen(all)],
    ['schon euer Stich', () => trick !== null && ours(trick.best) && isTaken && !isInDanger(card)],
    // The highest that is left of a plain suit: only a trump is above it. Whether anybody has one for it lies open there, and nothing is said of that.
    [`(${TOPS.join('|')})`, top => trick === null && !isTrump(card) && top === TOPS[suit] && !held.some(other => group(other) === group(card) && isAbove(other, card))],
    ['zieht Trumpf', () => trick === null && isTrump(card) && held.some(isTrump)],
    ['läuft davon', () => trick === null && hands[0].includes(sau) && card !== sau && group(card) === group(sau) && !wasLed(group(sau))],
    // In a Tout nobody counts Augen.
    ['schmiert (\\d+) Augen', n => !tout && trick !== null && ours(trick.best) && isWorth(n)],
    ['gibt (\\d+) Augen mit', n => comes() && isWorth(n)],
    [`gibt (${WHO}) (\\d+) Augen`, (who, n) => !tout && trick?.best === placeOf(who) && !ours(placeOf(who)) && !isTaken && isWorth(n)],
    [`(\\d+) Augen dazu, (${ALL}) (?:kommt|kommen) noch`, (n, all) => !tout && trick !== null && !isTaken && isWorth(n) && areLater(all)],
    [`(\\d+) Augen für (${WHO})`, (n, who) => !tout && trick?.best === placeOf(who) && !isTaken && isWorth(n)],
    ['die kleinste, die sicher reicht', () => trick !== null && isTaken && !isInDanger(card) && open.some(other => isAbove(other, card))],
    ['kostet am wenigsten Augen', () => !tout && trick !== null && open.every(other => points(other) >= points(card)) && open.some(other => points(other) > points(card))],
    [`macht dich in (${SUIT}) frei`, name => SUITS[suit] === name && !isTrump(card) && hands[0].filter(other => group(other) === group(card)).length === 1],
    ['neue Farbe', () => trick === null && !isTrump(card) && !wasLed(suit)],
  ];
}

/** Whether it is the same which of these two cards of yours goes. */
const areSame = ({ view, hands }, one, other) => isSame(view.game, [...hands.slice(1).flat(), ...view.trick?.cards ?? []].filter(card => card !== null).map(nameOf), nameOf(one), nameOf(other));

test(`in ${DEALS} deals every sentence on a card is true of the deal as it lay`, async t => {
  const random = chance(41), word = () => Math.floor(random() * 2 ** 32), seen = new Map(), sums = { cards: 0, also: 0, open: 0, third: 0, ki: 0, same: 0, why: 0, all: 0, dear: 0, cost: 0, hardly: 0, cases: 0 };
  // One that likes any move, now and then is quite sure of it, and thinks anything of the other hands.
  const answer = async ({ mask }) => { const sharp = random() < .5 ? 9 : 2; return { ratings: Float32Array.from(mask, can => (can ? random() * sharp : -Infinity)), hands: Float32Array.from({ length: 96 }, () => 6 * random()) }; };
  // What a card costs is anything as well, as that is the engine's, and tests/looked-back.test.js holds it to that.
  const counter = { ...reckoner, apart: async (_, [, ...others]) => (random() < .1 ? null : others.map(card => { const worse = random(); return { card, less: 60 * random() - 30, error: 20 * random(), worse, better: random() < .5 ? 0 : random() * (1 - worse) }; })),
    // And when it would have been the better one: of any card, suit and place, and mostly there is no such case.
    onlyIf: async () => (random() < .5 ? null : { place: 1 + Math.floor(random() * 3), ...(random() < .5 ? { card: Math.floor(random() * 32), suit: null } : { card: null, suit: [0, 1, 2, 3, null][Math.floor(random() * 5)] }) }) };
  for (let number = 0; number < DEALS; number += 1) {
    const seat = number % 4, deal = Deal.fresh(RULES, seat, word(), word());
    while (deal.turn() >= 0) {
      const { mask } = deal.question(), all = [...mask.keys()].filter(move => mask[move]);
      deal.play(random() < .2 ? all[Math.floor(random() * all.length)] : deal.plain(random()));
    }
    const { cards, moves } = deal.record(), probe = Review.of(RULES, seat, cards, moves), { length } = probe.steps();
    probe.free();
    deal.free();
    if (!length) continue;
    const review = await lookedBack({ deal: number + 1, seat, cards, moves, paid: 0, tipped: false, found: null }, answer, counter), { over, bill, steps } = review;
    for (const [on, step] of steps.entries()) {
      if (step.kind !== 'card') continue;
      const { move, advice, like, reached, open, reason, trick, costs, often, only } = step;
      // Why the KI would have done so stands behind all that is said of it, and is so. It is of the KI's card, whichever is asked about.
      let why = '';
      if (reason) {
        const then = Deal.restore(RULES, seat, cards, moves.slice(0, step.at));
        why = ` ${assertSo(reason, advice.move, then)}`;
        then.free();
        sums.why += 1;
      }
      for (const asked of open) {
        const { says } = pastOf({ ...review, on }, asked, { state: 'ready', part: 1 }), where = `deal ${number}, step ${on}, about ${cardName(asked)}`, partOf = of => advice.shares.find(share => share.move === of).part, isIts = areSame(step, asked, advice.move);
        const about = says.filter(({ about }) => about), [said, opened] = says.filter(({ about }) => !about).map(({ words }) => words.replaceAll('\u00a0', ' ')), [, its_, average = null] = /^(.*?)(?: (Im Schnitt .*))?$/.exec(said), ki = its_.slice(0, its_.length - why.length), comesTo = of => reached?.find(one => one.card === of);
        for (const { about: head, words } of about) {
          // What both cards do is said of yours, and that the other one does it too.
          const [, said, also = null] = new RegExp(`^(.*?)\\.(?: (${CARD}) auch\\.)?$`).exec(words.replaceAll('\u00a0', ' ')), both = [byName(head.slice(0, -1)), ...also ? [byName(also)] : []];
          assert.ok(also ? both[0] === asked && both[1] === advice.move && about.length === 1 : both.every(card => card === asked || card === advice.move && !isIts), `${where}: ${head} ${words}`);
          for (const card of both) {
            const rules = known({ step, over, bill, card });
            // One piece after another, of which some have a comma in them.
            for (let rest = said; rest;) {
              const [piece, holds, given] = rules.map(([shape, holds]) => [new RegExp(`^${shape}(?:, |$)`).exec(rest), holds]).filter(([found]) => found).map(([[all, ...given], holds]) => [all, holds, given]).toSorted(([a], [b]) => b.length - a.length)[0] ?? assert.fail(`${where}: nobody knows "${rest}"`);
              assert.ok(holds(...given), `${where}: ${cardName(card)} ${piece} is not so`);
              seen.set(holds.toString(), (seen.get(holds.toString()) ?? 0) + 1);
              rest = rest.slice(piece.length);
            }
          }
          sums.also += Number(also !== null);
        }
        sums.cards += about.length;
        // What the KI would have done, and how clearly.
        const its = cardName(advice.move), isFar = trick === 0 && partOf(move) < .05 && partOf(advice.move) >= .6;
        assert.ok(its_.endsWith(why) && !/Warum/.test(ki), where);
        assert.equal(like === 'same', areSame(step, move, advice.move), where);
        // How much more its card brings beside one that is another, from the second trick on, and that only if it is known. That is never so little as one point, nor less than nothing.
        if (!costs || isIts) assert.equal(average, null, where);
        else assertOften(average, costs[asked], often[asked] ? { worse: often[asked][0] / 1000, better: often[asked][1] / 1000 } : null, where);
        // And when that one would have been better is told of the card that you have played alone, where it has cost something.
        const last = says.find(({ more }) => more)?.more ?? null, isTold = asked === move && !isIts && Boolean(costs?.[move]) && only !== null;
        assert.ok(!only || costs[move] && like === 'far', where);
        assert.equal(last !== null, isTold, where);
        if (last) {
          const [, who, what, none] = new RegExp(`^Deine nur, wenn (${WHO}) (?:(?:die|den) (${CARD})|(kein.*) mehr) hat\\.$`).exec(last.words) ?? assert.fail(`${where}: ${last.words}`);
          assert.deepEqual([placeOf(who), what ? byName(what) : null, none ?? null], [only.place, only.card, only.card === null ? only.suit === null ? 'keinen Trumpf' : ['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen'][only.suit] : null], where);
          sums.cases += 1;
        }
        assert.ok((trick > 0 || !costs) && Object.values(costs ?? {}).every(points => points === 0 || points > 1), where);
        if (trick > 0 && !areSame(step, move, advice.move)) assert.equal(like, costs?.[move] ? 'far' : 'other', where);
        sums[costs?.[asked] ? 'cost' : 'hardly'] += Number(average !== null);
        if (ki === 'Wie die KI.') assert.deepEqual([asked, like], [advice.move, 'same'], where);
        else if (ki === `Wie die KI: ${its} wäre hier dasselbe.`) {
          // So it has to come to the same with open cards as well.
          assert.ok(isIts && asked !== advice.move && (!reached || comesTo(asked).points === comesTo(advice.move).points && comesTo(asked).paid === comesTo(advice.move).paid), where);
          sums.same += 1;
        } else if (ki === `Die KI war klar für ${its}.`) assert.deepEqual([asked, isFar, isIts], [move, true, false], where);
        else {
          assert.equal(ki, advice.by === 'counted' ? `Die KI hat durchgerechnet: ${its}.` : `Die KI hätte ${its} gespielt.`, where);
          assert.ok(asked !== move ? !isIts || asked === advice.move : !isFar && !isIts, where);
          if (advice.by === 'counted') assert.notEqual(advice.move, advice.shares[0].move, where);
        }
        sums.ki += 1;
        // And what the cards would come to: this one, beside the KI's, or beside the best of all where that is the same.
        if (!reached) continue;
        const own = comesTo(asked), best = reached.toSorted((a, b) => b.paid - a.paid || b.points - a.points)[0], beside = isIts ? best : comesTo(advice.move), isWon = own.paid > 0, turns = isWon !== beside.paid > 0, isBoth = !isIts && !isWon && !turns && best.paid > 0;
        const { tout } = over.game, isAll = new Set(reached.map(({ points, paid }) => `${tout ? '' : points} ${paid}`)).size === 1, isDear = !turns && !isBoth && own.paid !== beside.paid;
        const numbers = [...opened.matchAll(/\d+/g)].map(([n]) => Number(n)), pair = own.points === beside.points ? [own.points] : [own.points, beside.points];
        assert.match(opened, /^Mit offenen Karten (wären?|hätte|brächte) /, where);
        assert.deepEqual(numbers, over.game.tout ? [] : isBoth ? [...pair, best.points] : isIts ? pair.toReversed() : pair, `${where}: ${opened}`);
        assert.deepEqual([/gekostet/.test(opened), /gerettet/.test(opened)], [turns && !isWon, turns && isWon], `${where}: ${opened}`);
        assert.equal(/gewonnen/.test(opened), !turns && isWon || Boolean(over.game.tout) && turns && !isWon && isIts, `${where}: ${opened}`);
        assert.equal(/verloren/.test(opened), !turns && !isWon, `${where}: ${opened}`);
        // One that is better than yours, and than the KI's if that is another, has its name there, and it is the best of all.
        const named = [...opened.matchAll(new RegExp(CARD, 'g'))].map(([name]) => comesTo(byName(name)));
        assert.equal(named.length, Number(isBoth || isIts && (turns || isDear || !tout && own.points !== best.points)), `${where}: ${opened}`);
        for (const one of named) assert.deepEqual([one.paid, one.points], [best.paid, best.points], `${where}: ${opened}`);
        // Where nothing hangs on the card none is praised, and only then is it said of all.
        assert.equal(/wären alle gleich/.test(opened), isAll, `${where}: ${opened}`);
        assert.equal(/das Meiste/.test(opened), !isAll && !tout && isIts && own.points === best.points && own.paid === best.paid, `${where}: ${opened}`);
        // And what makes another price is said by the Augen and tricks of the side that has lost: out of Schneider is whoever plays with 31, and the others with 30.
        const isLow = ({ points }) => { const lost = isWon ? 120 - points : points; return bill.side.includes(0) !== isWon ? lost < 31 : lost < 30; }, isNone = ({ all, none }) => (isWon ? all : none);
        const [subject, than] = isIts ? [beside, own] : [own, beside], level = one => Number(isLow(one)) + Number(isNone(one)), more = level(subject) - level(than);
        assert.equal(isDear, !tout && !turns && !isBoth && more !== 0, where);
        const [, price = ''] = /: (?:gewonnen|verloren)(.*)\.$/.exec(opened) ?? [];
        const wanted = more > 0 ? (isNone(subject) ? ', und Schwarz' : ', und mit Schneider') : isNone(than) ? ', aber nicht Schwarz' : ', aber ohne Schneider';
        assert.equal(price, isDear ? wanted : /statt/.test(opened) && !turns ? ' so oder so' : '', `${where}: ${opened}`);
        sums.all += Number(isAll);
        sums.dear += Number(isDear);
        if (/deine Karte/.test(opened)) assert.equal(asked, move, where);
        if (/diese Karte/.test(opened)) assert.notEqual(asked, move, where);
        sums.open += 1;
        sums.third += Number(isBoth);
      }
    }
  }
  t.diagnostic(`${JSON.stringify(sums)}, ${seen.size} kinds of pieces`);
  if (DEALS >= 200) assert.ok(sums.cards > 3000 && sums.open > 3000 && sums.also > 100 && sums.third > 30 && sums.same > 100 && sums.why > 10 && sums.all > 300 && sums.dear > 100 && sums.cost > 300 && sums.cases > 30 && sums.hardly > 300 && seen.size > 23, `${JSON.stringify(sums)}, ${seen.size} kinds: ${[...seen.values()]}`);
});
