/** A position as one would tell it at the table, for the tests. Cards are written as in RULES.md. `seat` is yours: 1 speaks and leads first, 4 deals. `hand` are the
 * eight cards that you were dealt, `plays` is the seat that plays, and `game` what: E, G or S for the Sau that is called, Wenz, a Solo, or a Tout. `played` are the cards that
 * have fallen since, in their order, and `kontra` and `re` the seats that said so before the first of them. If you are asked for words `asks` says for which: `say`,
 * with the words `said` before you, `name`, or `kontra`. Another `seed` deals the others other cards. */
import { RULES } from '../../src/lib/settings.js';
import { cards } from './cards.js';
import { Deal } from './engine.js';
import { chance } from './evening.js';

const PASS = 32, PLAY = 33, KONTRA = 57, WORDS = { weiter: PASS, spiele: PLAY };
const GAMES = { E: 0, G: 1, S: 2, Wenz: 3, 'E-Solo': 9, 'G-Solo': 10, 'H-Solo': 11, 'S-Solo': 12, 'Wenz-Tout': 13, 'G-Solo-Tout': 20 };

/** Whose the cards are that one has seen, by seat from 0: your own, and what has fallen. Whoever takes a trick leads to the next. */
function seen({ seat, hand, game, played = '' }) {
  const any = Deal.fresh(RULES, 0, 1, 1), trumps = game ? any.sorted(GAMES[game]).trumps : [], fell = cards(played), whose = [[], [], [], []];
  any.free();
  for (let at = 0, leads = 0; at < fell.length; at += 4) {
    const trick = fell.slice(at, at + 4), heights = trick.map(card => (trumps.includes(card) ? 40 - trumps.indexOf(card) : card >> 3 === trick[0] >> 3 ? card & 7 : -1));
    trick.forEach((card, step) => whose[(leads + step) % 4].push(card));
    leads = (leads + heights.indexOf(Math.max(...heights))) % 4;
  }
  return whose.with(seat - 1, cards(hand));
}

/** Goes on with a deal to the question of the position. What somebody could not have said or played with these cards is thrown by the engine. */
function goOn(deal, { seat, plays = seat, game, asks = 'play', said = '', kontra, re, played = '' }) {
  const words = said.split(' ').filter(Boolean), left = cards(played);
  for (;;) {
    const { phase } = deal.view(), who = (deal.turn() + seat - 1) % 4 + 1;
    if (phase === asks && who === seat && !words.length && !left.length) return deal;
    if (phase === 'say') deal.play(words.length ? WORDS[words.shift()] : who === plays ? PLAY : PASS);
    else if (phase === 'name') deal.play(34 + GAMES[game]);
    else if (phase === 'play') deal.play(left.length ? left.shift() : fail(`it is the turn of seat ${who}`));
    else deal.play(who === (phase === 'kontra' ? kontra : re) ? KONTRA : PASS);
  }
}
const fail = why => { throw new Error(why); };

/** The deal as you have it there. The cards that you do not see lie as they come, so that everybody could have said and played what he did. */
export function dealAt(position) {
  const whose = seen(position), random = chance(position.seed ?? 1);
  for (let tries = 0; tries < 20000; tries++) {
    const rest = Array.from({ length: 32 }, (_, card) => card).filter(card => !whose.some(own => own.includes(card)));
    for (let at = rest.length - 1; at > 0; at--) { const other = Math.floor(random() * (at + 1)); [rest[at], rest[other]] = [rest[other], rest[at]]; }
    const deal = Deal.restore(RULES, position.seat - 1, whose.flatMap(own => [...own, ...rest.splice(0, 8 - own.length)]), []);
    try { return goOn(deal, position); } catch { deal.free(); }
  }
  throw new Error(`no cards fit ${JSON.stringify(position)}`);
}
