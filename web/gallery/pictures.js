import { FILES } from '../network/files.js';
import { SETS } from '../src/cards/sets.js';
import { show } from '../src/lib/screen.js';
import { isNear } from '../src/lib/shares.js';
import { only, OTHER_WINDOW, PAGE, PLAY_HERE, plays } from '../src/lib/words.de.js';
import { LISTS } from './earlier.js';
import { AGREED, EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, THROWN, TOUT, TWELVE } from './reviews.js';

/** How wide the game draws its cards, in the hand, in a trick, in all tricks, in the review and on either side of what a small card is (lib/print.js). */
export const SIZES = [24, 28, 34, 36, 44, 46, 52, 59, 60, 78, 86, 96, 104];

/** Made-up pictures of every state a deal can be in, for the gallery: what the session would show and what the screen holds, from which the game's
 * own `show` makes the picture. One deal runs through most of them: you deal, Resi plays with the Gras-Sau, which Sepp has, and you say Kontra and
 * win with Toni. Those called `longest` have the longest words put into them that each place has to take. */
const SUIT = 'EGHS', RANK = ['7', '8', '9', 'U', 'O', 'K', '10', 'A'];
export const c = name => SUIT.indexOf(name[0]) * 8 + RANK.indexOf(name.slice(1));
export const cards = names => names.split(' ').map(name => (name === '-' ? null : c(name)));

const RUF = cards('EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7');
const SOLO = cards('EO GO HO SO EU GU HU SU SA S10 SK S9 S8 S7');
const WENZ = cards('EU GU HU SU');
const MINE = { hand: cards('EO HO GU SU H10 H8 G10 S9'), gap: 6 };
const FOR_SOLO = { hand: cards('EO HO GU SU S9 H10 H8 G10'), gap: 5, trumps: SOLO };
const FOR_WENZ = { hand: cards('GU SU EO G10 H10 HO H8 S9'), gap: 2, trumps: WENZ };
const trick = (names, led, best, points) => ({ cards: cards(names), led, best, points });
const TRICKS = [trick('EO GO H7 HA', 1, 0, 17), trick('G10 G8 GA G9', 0, 2, 21), trick('HO H9 HK S10', 2, 0, 17), trick('S9 HU SK S8', 0, 1, 6),
  trick('H8 EU EA E9', 1, 1, 13), trick('SU SO G7 EK', 1, 1, 9), trick('H10 E10 E8 SA', 1, 0, 31), trick('GU E7 S7 GK', 0, 0, 6)];

const GRAS = { kind: 'ruf', suit: 1, tout: false }, SCHELLEN_SOLO = { kind: 'solo', suit: 3, tout: false }, A_WENZ = { kind: 'wenz', suit: null, tout: false }, A_SIE = { kind: 'sie', suit: null, tout: false };
const said = (...entries) => entries.map(([place, word, level = 0, game = null]) => ({ place, word, class: level, game }));
const RESI = [1, 'spiele', 1], PASSED = [[2, 'weiter'], [3, 'weiter'], [0, 'weiter']], CALLED = [1, 'game', 1, GRAS];

const NAME = 34, NO = 32, YES = 33, KONTRA = 57;
const games = (...numbers) => numbers.map(game => NAME + game);

/** What is set until somebody chooses, once the offers of help are over. */
const SET = { pace: 'normal', twice: true, cards: SETS[0].id, opponent: 'klein', tips: 'aus', shares: false, tally: false, offered: 3, offeredIn: null, realTips: null };
/** Every picture stands at one position, and a tip is for that. */
const AT = 1;

/** One picture from what is special about it. `hand` is yours sorted for a game that is being named; `words` are put over what `show` says, by the
 * parts of a picture, and `seats` over what it says of each place. */
export function made({ stage = 'say', view = {}, choices = [], hand, held = {}, bill = null, totals = [-80, 120, -220, 180], window = null, stands = false, deal = 12, words = {}, seats = [], settings = {}, ...rest }) {
  const state = { stage, choices, bill, deal, totals, window, stands, anew: false, at: AT, view: { phase: 'say', repeats: false, dealer: 0, turn: null, ...MINE, hidden: 0, trumps: [], said: [], holder: null, promised: 0, yes: null,
    game: null, declarer: null, partner: null, stake: 1, trick: null, last: null, won: [0, 0, 0, 0], sie: null, ...view } };
  const set = { ...SET, ...settings }, isOn = set.tips !== 'aus', all = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally: null, news: null, does: null, guess: null, ...held }, picture = { ...show(state, all, set), ...words };
  picture.seats = picture.seats.map((seat, place) => ({ ...seat, ...seats[place] }));
  return { state, held: all, hand: hand ?? state.view, picture, settings: set, network: { state: 'ready', part: 1 }, ki: { state: isOn ? 'ready' : 'off', part: Number(isOn) }, costs: FILES.large.bytes, saved: true, note: '', ...rest };
}

const called = { phase: 'kontra', trumps: RUF, game: GRAS, declarer: 1, holder: 1, promised: 1, turn: 1, said: said(RESI, ...PASSED, CALLED) };
const playing = { ...called, phase: 'play', partner: 2, stake: 2, said: said(RESI, ...PASSED, CALLED, [0, 'kontra']) };
/** The third trick: Sepp has led and Toni has thrown a card away, and it is your turn. */
const third = { stage: 'play', view: { ...playing, turn: 0, hand: cards('HO GU SU H10 H8 S9'), gap: 5, won: [1, 0, 1, 0], last: TRICKS[1], trick: trick('- - HK S10', 2, 2) }, choices: cards('HO GU SU H10 H8') };
const over = { stage: 'bill', view: { ...playing, phase: 'over', turn: null, hand: [], gap: 0, won: [4, 3, 1, 0], last: TRICKS[7] }, held: { sheet: 'bill', decided: true } };
/** All four have passed. */
const THROWN_IN = { stage: 'thrown', deal: 13, totals: [-40, 80, -260, 220], view: { dealer: 1, phase: 'over', said: said([2, 'weiter'], [3, 'weiter'], [0, 'weiter'], [1, 'weiter']) }, held: { decided: true } };
const part = (what, value, times = 1, count = 1) => ({ what, count, value, times });
const BILL = { side: [1, 2], won: false, points: [49, 71], tricks: [4, 4], parts: [part('game', 20), part('kontra', 0, 2)], value: 40, paid: [40, -40, -40, 40], all: TRICKS };
/** A bill of another game: who played it, and how it went. */
const billed = (view, bill, more) => made({ ...over, view: { ...over.view, stake: 1, said: [], partner: null, ...view }, bill: { ...BILL, ...bill }, ...more });
const FAR = '−1.340';

/** What stands in the gallery whether there is any help or not. */
const PLAIN = {
  dealt: made({ stage: 'dealt', view: { turn: 1 } }),
  others: made({ view: { turn: 2, holder: 1, promised: 1, said: said(RESI) } }),
  speak: made({ view: { turn: 0, holder: 1, promised: 1, said: said(RESI, ...PASSED.slice(0, 2)), yes: { word: 'auch', class: 4, least: 4 } }, choices: [NO, YES] }),
  'speak-no-call': made({ view: { turn: 0, said: said([1, 'weiter'], [2, 'weiter']), yes: { word: 'spiele', class: 1, least: 4 } }, choices: [NO, YES] }),
  name: made({ view: { phase: 'name', turn: 0, holder: 0, promised: 1, said: said([1, 'weiter'], [2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1]) }, choices: games(1, 2, 3, 10, 11, 12, 13, 20, 21, 22),
    hand: { ...MINE, trumps: RUF }, held: { picked: 1 } }),
  'name-first': made({ view: { phase: 'name', turn: 0, holder: 0, promised: 1 }, choices: games(1, 2, 3, 10, 11, 12, 13, 20, 21, 22) }),
  'name-tout': made({ view: { phase: 'name', turn: 0, holder: 0, promised: 4 }, choices: games(3, 9, 11, 12, 13, 19, 21, 22), hand: FOR_SOLO, held: { picked: 12, tout: true, why: { reason: 'missing', suit: 1 } } }),
  named: made({ stage: 'named', view: called, choices: [NO, KONTRA], window: 6000 }),
  'named-solo': made({ stage: 'named', view: { ...called, ...FOR_SOLO, dealer: 1, turn: 2, declarer: 3, game: SCHELLEN_SOLO, said: said([2, 'weiter'], [3, 'spiele', 1], [0, 'weiter'], [1, 'weiter'], [3, 'game', 5, SCHELLEN_SOLO]) } }),
  'named-wenz': made({ stage: 'named', view: { ...called, ...FOR_WENZ, phase: 'play', declarer: 0, game: A_WENZ, said: said([1, 'weiter'], [2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1], [0, 'game', 4, A_WENZ]) } }),
  first: made({ stage: 'play', view: { ...called, repeats: true, turn: 2, trick: trick('- GO - -', 1, 1) }, choices: [NO, KONTRA], window: 2800 }),
  kontra: made({ stage: 'named', view: { ...called, phase: 're', stake: 2, declarer: 0, partner: null, trick: null, said: said([1, 'weiter'], [2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1], [0, 'game', 1, GRAS], [3, 'kontra']) }, choices: [NO, KONTRA], window: 4200 }),
  turn: made(third),
  lifted: made({ ...third, held: { lifted: c('HO') } }),
  closed: made({ ...third, held: { why: { reason: 'trump', suit: null } } }),
  only: made({ ...third, view: { ...third.view, trick: trick('- - SK S10', 2, 3) }, choices: cards('S9'), held: { lifted: c('S9') } }),
  full: made({ stage: 'full', view: { ...playing, turn: 0, hand: cards('GU SU H10 H8 S9'), gap: 4, won: [2, 0, 1, 0], last: TRICKS[2] } }),
  last: made({ stage: 'play', view: { ...playing, turn: 1, hand: cards('GU SU H10 H8'), gap: 4, won: [2, 1, 1, 0], last: TRICKS[3] }, held: { last: true } }),
  bill: made({ ...over, bill: BILL }),
  'bill-lost': billed({ declarer: 0, partner: 3, won: [2, 3, 3, 0], game: { ...GRAS, suit: 0 } },
    { side: [0, 3], points: [28, 92], tricks: [2, 6], parts: [part('game', 20), part('schneider', 10), part('laufende', 30, 1, 3)], value: 60, paid: [-60, 60, 60, -60] }),
  'bill-tout': billed({ declarer: 0, trumps: WENZ, won: [7, 1, 0, 0], game: { ...A_WENZ, tout: true } },
    { side: [0], points: [109, 11], tricks: [7, 1], parts: [part('game', 50), part('laufende', 20, 1, 2), part('tout', 0, 2)], value: 140, paid: [-420, 140, 140, 140] }),
  'bill-sie': billed({ declarer: 1, won: [0, 0, 0, 0], last: null, game: A_SIE },
    { side: [1], won: true, points: [120, 0], tricks: [8, 0], parts: [part('game', 50), part('laufende', 80, 1, 8), part('sie', 0, 4)], value: 520, paid: [-520, 1560, -520, -520], all: [] }, { held: { sheet: 'bill' } }),
  tricks: made({ ...over, bill: BILL, held: { ...over.held, sheet: 'tricks' } }),
  thrown: made(THROWN_IN),
  sie: made({ stage: 'sie', view: { dealer: 3, phase: 'over', declarer: 1, game: A_SIE, hand: cards('HA H10 EA E9 GK G7 SA S8'), gap: 2, sie: RUF.slice(0, 8) } }),
  said: made({ ...third, held: { sheet: 'said' } }),
  'said-early': made({ view: { turn: 0, holder: 1, promised: 1, said: said(RESI, ...PASSED.slice(0, 2)), yes: { word: 'auch', class: 4, least: 4 } }, choices: [NO, YES], held: { sheet: 'said' } }),
  'said-wenz': made({ stage: 'play', view: { ...called, ...FOR_WENZ, phase: 'play', declarer: 0, game: A_WENZ, said: said([1, 'weiter'], [2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1], [0, 'game', 4, A_WENZ]) }, held: { sheet: 'said' } }),
  settings: made({ ...third, held: { sheet: 'settings' } }),
  'settings-update': made({ ...third, held: { sheet: 'settings', waits: true }, note: PAGE.otherWindows }),
  'settings-unsaved': made({ ...third, held: { sheet: 'settings' }, saved: false }),
  'settings-large': made({ ...third, held: { sheet: 'settings' }, settings: { opponent: 'gross' } }),
  'settings-loading': made({ ...third, held: { sheet: 'settings' }, settings: { opponent: 'gross' }, network: { state: 'loading', part: 0.4 } }),
  'settings-failed': made({ ...third, held: { sheet: 'settings' }, network: { state: 'failed', part: 0 } }),
  'settings-given-up': made({ ...third, held: { sheet: 'settings' }, settings: { opponent: 'gross' }, network: { state: 'failed', part: 0, isGivenUp: true } }),
  'settings-simple': made({ ...third, held: { sheet: 'settings' }, settings: { opponent: 'einfach' }, network: { state: 'off', part: 0 } }),
  elsewhere: made({ ...third, notice: { words: OTHER_WINDOW, button: PLAY_HERE } }),
  failed: made({ stage: 'dealt', notice: { words: PAGE.failed, button: PAGE.reload } }),

  'longest-say': made({ view: { turn: 0, holder: 1, promised: 9, said: said([1, 'haette', 8], [2, 'selbst', 8], [3, 'game', 1, { ...GRAS, suit: 3 }], [0, 'haette', 8]), yes: { word: 'selbst', class: 8, least: 8 } },
    choices: [NO, YES], held: { waits: true }, words: { line: 'Neu gegeben, der Stand bleibt' }, seats: [{ total: FAR }, { total: FAR, tag: 'spielt mit', won: 8, next: true }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }] }),
  'longest-have': made({ view: { turn: 0, holder: 0, promised: 9, yes: { word: 'haette', class: 8, least: 8 } }, choices: [NO, YES], held: { why: { reason: 'sought', suit: 3 } } }),
  'longest-play': made({ ...third, held: { lifted: c('HO') }, words: { bar: plays(3, { ...SCHELLEN_SOLO, tout: true }), stake: '×4', line: only('follow', c('S7')) },
    seats: [{ total: FAR, tag: 'spielst', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8, card: c('S10'), led: true, takes: true }, { total: FAR, tag: 'spielt mit', won: 8, led: false, takes: false }, { total: FAR, tag: 'spielt mit', won: 8, card: c('E10') }] }),
  'longest-bill': billed({ declarer: 0, trumps: SOLO, stake: 4, won: [8, 0, 0, 0], game: SCHELLEN_SOLO },
    { side: [0], won: true, points: [120, 0], tricks: [8, 0], parts: [part('game', 50), part('schwarz', 20), part('laufende', 140, 1, 14), part('re', 0, 4)], value: 840, paid: [2520, -840, -840, -840] }, { totals: [-1340, -1340, -1340, -1340] }),
  'longest-said': made({ ...third, view: { ...third.view, stake: 4, game: { ...SCHELLEN_SOLO, tout: true }, said: said(RESI, [2, 'auch', 4], [1, 'selbst', 4], [2, 'haette', 5], [1, 'selbst', 5], [2, 'haette', 8], [1, 'selbst', 8], [2, 'weiter'], [3, 'weiter'],
    [0, 'weiter'], [1, 'game', 9, { ...SCHELLEN_SOLO, tout: true }], [0, 'kontra'], [1, 're']) }, held: { sheet: 'said' } }),
};

/** An evening with real cards, over the same table: what is told of the game, what the engine says to that, and what else can be told. tests/real.test.js taps each of
 * these pictures in, and finds the same. */
const NOT_TOLD = { declarer: null, kind: null, partner: null, points: null, runs: 0, tout: false, schwarz: false, all: null, kontra: false, re: false };
const LAST = { told: { ...NOT_TOLD, declarer: 2, kind: 'solo', points: 71 }, paid: [-50, -50, 150, -50] };
const real = ({ told = {}, priced = {}, open = {}, ...more } = {}) => made({ ...third, held: { sheet: 'price', real: {
  told: { ...NOT_TOLD, ...told }, begun: Object.keys(told).length > 0, priced: { cannot: null, lacks: null, laufende: null, price: null, ...priced },
  open: { tout: true, schwarz: false, kontra: true, re: Boolean(told.kontra), points: [true, true], runs: [told.runs > 0, true], ...open },
  news: null, totals: [-140, -20, 120, 40], last: LAST, asks: false, saved: true, newer: false, early: null, ...more,
} } });
const NOTHING_YET = { priced: { lacks: 'declarer' }, open: { schwarz: true, runs: [false, false] } };
const RUF_AT_71 = { told: { declarer: 2, kind: 'ruf', partner: 3, points: 71, runs: 3, kontra: true }, open: { tout: false },
  priced: { laufende: [3, 14], price: { won: true, parts: [part('game', 20), part('laufende', 30, 1, 3), part('kontra', 0, 2)], value: 100, paid: [-100, -100, 100, 100] } } };
export const REAL = {
  price: real(NOTHING_YET),
  'price-first': real({ ...NOTHING_YET, totals: [0, 0, 0, 0], last: null }),
  'price-ruf': real(RUF_AT_71),
  'price-wenz': real({ told: { declarer: 0, kind: 'wenz', points: 28, runs: 2 }, priced: { laufende: [2, 4], price: { won: false, parts: [part('game', 50), part('schneider', 10), part('laufende', 20, 1, 2)], value: 80, paid: [-240, 80, 80, 80] } } }),
  'price-schwarz': real({ told: { declarer: 1, kind: 'solo', points: 120, schwarz: true }, open: { schwarz: true, points: [true, false] },
    priced: { laufende: [3, 8], price: { won: true, parts: [part('game', 50), part('schneider', 10), part('schwarz', 10)], value: 70, paid: [-70, 210, -70, -70] } } }),
  'price-tout': real({ told: { declarer: 3, kind: 'solo', tout: true, runs: 4 }, priced: { lacks: 'all', laufende: [3, 13] } }),
  'price-tout-lost': real({ told: { declarer: 3, kind: 'solo', tout: true, all: false, runs: 4, kontra: true },
    priced: { laufende: [3, 13], price: { won: false, parts: [part('game', 50), part('laufende', 40, 1, 4), part('tout', 0, 2), part('kontra', 0, 2)], value: 360, paid: [360, 360, 360, -1080] } } }),
  'price-sie': real({ told: { declarer: 0, kind: 'sie' }, open: { tout: false, kontra: false, runs: [false, false] },
    priced: { price: { won: true, parts: [part('game', 50), part('laufende', 80, 1, 8), part('sie', 0, 4)], value: 520, paid: [1560, -520, -520, -520] } } }),
  'price-lacks': real({ told: { declarer: 2, kind: 'ruf', points: 71 }, open: { tout: false }, priced: { lacks: 'partner', laufende: [3, 14] }, news: { what: 'lacks', part: 'partner' } }),
  'price-cannot': real({ ...RUF_AT_71, news: { what: 'cannot', part: 'schwarz' } }),
  'price-written': real({ ...NOTHING_YET, totals: [-240, -120, 220, 140], last: { told: { ...NOT_TOLD, ...RUF_AT_71.told }, paid: [-100, -100, 100, 100] }, news: { what: 'written' } }),
  'price-back': real({ told: LAST.told, priced: { laufende: [3, 13], price: { won: true, parts: [part('game', 50)], value: 50, paid: LAST.paid } }, totals: [-90, 30, -30, 90], last: null, news: { what: 'back' } }),
  'price-no-more': real({ ...NOTHING_YET, last: null, news: { what: 'nothing' } }),
  'price-asks': real({ ...RUF_AT_71, asks: true }),
  'price-unsaved': real({ ...NOTHING_YET, totals: [0, 0, 0, 0], last: null, saved: false }),
  'longest-price': real({ told: { declarer: 2, kind: 'solo', points: 0, schwarz: true, runs: 13, kontra: true, re: true }, open: { schwarz: true, points: [false, true], runs: [true, false] }, totals: [-12340, 12340, -1340, 1340],
    priced: { laufende: [3, 13], price: { won: false, parts: [part('game', 50), part('schneider', 10), part('schwarz', 10), part('laufende', 130, 1, 13), part('kontra', 0, 2), part('re', 0, 2)], value: 800, paid: [800, 800, -2400, 800] } } }),
  'longest-last': real({ ...NOTHING_YET, totals: [-12340, 12340, -1340, 1340], last: { told: { ...NOT_TOLD, declarer: 2, kind: 'solo', tout: true, all: false, runs: 13, kontra: true, re: true }, paid: [1440, 1440, -4320, 1440] } }),
};

/** What the network says, in hundredths, the most first: in this deal and in the next one what it did say, the rest is made up. */
export function ki(...parts) {
  const shares = parts.map(([move, part]) => ({ move, part: part / 100 }));
  return { move: shares[0].move, shares, by: 'ki', alone: shares[0].move };
}
export const noTip = (missing = null, state = 'none') => ({ at: AT, state, missing, advice: null, game: null, facts: null, hand: null, second: null, reason: null, weighing: false, costs: null, against: [], isWarned: false });
/** Where nothing was counted out, a second choice that is nearly as good comes along. */
export const tip = (advice, more) => ({ ...noTip(null, 'there'), advice, second: advice.by === 'ki' && isNear(advice.shares) ? advice.shares[1].move : null, ...more });
/** What the engine says of a card. Whoever leads takes no trick from anybody, and else it is the others' unless `more` says so. */
export const facts = (about, there, more) => ({ about, who: [], count: 0, over: null, ours: ['comes', 'higher', 'under', 'top'].includes(about) ? null : false, there, does: [], ...more }), does = (what, points = 0, suit = null) => ({ what, suit, points });
const ON = { tips: 'wunsch' }, WITH_SHARES = { tips: 'immer', shares: true }, TO_WARN = { tips: 'warnen', shares: true };
/** What each of these cards costs beside the tip. */
const costs = named => Object.fromEntries(Object.entries(named).map(([name, points]) => [c(name), points]));

/** The Gras-Unter in the third trick, which Resi can still take. */
const UNTER = tip(ki([c('GU'), 56.9], [c('H10'), 35.1], [c('SU'), 7.4], [c('H8'), .4], [c('HO'), .2]), { facts: facts('open', 16, { who: [1] }), costs: costs({ HO: 4, SU: 0, H10: 15, H8: 3 }) });
/** In the second trick the network leads trump. */
const second = { stage: 'play', view: { ...playing, partner: null, turn: 0, hand: cards('HO GU SU H10 H8 G10 S9'), gap: 5, won: [1, 0, 0, 0], last: TRICKS[0] }, choices: cards('HO GU SU H10 H8 G10 S9') };
const TRUMPS_LED = tip(ki([c('H8'), 99.1], [c('G10'), .4], [c('S9'), .3], [c('SU'), .2], [c('HO'), 0], [c('GU'), 0], [c('H10'), 0]), { facts: facts('higher', 0, { count: 5, does: [does('draws')] }), costs: costs({ HO: 0, GU: 2, SU: 0, H10: 15, G10: 0, S9: 0 }) });
/** In the fifth it cannot choose between two cards. */
const fifth = { stage: 'play', view: { ...playing, turn: 0, hand: cards('GU SU H10 H8'), gap: 4, won: [2, 1, 1, 0], last: TRICKS[3], trick: trick('- EU EA E9', 1, 1) }, choices: cards('GU SU H10 H8') };
const TWO_ALIKE = tip(ki([c('H8'), 45.2], [c('SU'), 40.1], [c('GU'), 13.8], [c('H10'), .9]), { facts: facts('misses', 13, { does: [does('least')] }), costs: costs({ GU: 0, SU: 0, H10: 37 }) });
/** In the seventh the engine has counted what is left. */
const seventh = { stage: 'play', view: { ...playing, turn: 0, hand: cards('GU H10'), gap: 2, won: [2, 3, 1, 0], last: TRICKS[5], trick: trick('- E10 E8 SA', 1, 1) }, choices: cards('GU H10') };
const COUNTED = tip({ move: c('H10'), shares: ki([c('GU'), 99.6], [c('H10'), .4]).shares, by: 'counted', alone: c('GU') }, { facts: facts('takes', 31, { does: [does('lowest')] }), costs: costs({ GU: 9 }) });
/** The first card of a deal, with something to say for each of the eight. */
const lead = { stage: 'play', view: { ...playing, dealer: 3, partner: null, turn: 0 }, choices: MINE.hand };
const ALL_EIGHT = tip(ki([c('H8'), 31], [c('SU'), 21], [c('S9'), 14], [c('G10'), 11], [c('H10'), 9], [c('GU'), 7], [c('HO'), 5], [c('EO'), 2]), { facts: facts('higher', 0, { count: 7, does: [does('draws')] }) });
/** The first trick against somebody who plays alone. Toni plays the Gras, and you lead a Zehn whose Sau is out. Sepp plays them and leads, and Resi may still save your
 * Sau. Resi plays a Wenz and is the last, and you lay the Sau on Toni's Zehn. */
const GRAS_SOLO = { kind: 'solo', suit: 1, tout: false }, GRAS_TRUMPS = cards('EO GO HO SO EU GU HU SU GA G10 GK G9 G8 G7');
const against = (place, game, view) => ({ stage: 'play', view: { ...called, phase: 'play', turn: 0, declarer: place, holder: place, game, trumps: game.kind === 'wenz' ? WENZ : GRAS_TRUMPS, said: said([place, 'spiele', 1], ...[1, 2, 3].map(step => [(place + step) % 4, 'weiter']), [place, 'game', game.kind === 'wenz' ? 4 : 5, game]), ...view } });
const toni = { ...against(3, GRAS_SOLO, { dealer: 3, hand: cards('EO G9 E8 E7 H10 SA S9 S8'), gap: 2 }), choices: cards('EO G9 E8 E7 H10 SA S9 S8') };
const BARE = tip(ki([c('H10'), 99.2], [c('EO'), .5], [c('SA'), .3], ...cards('G9 E8 E7 S9 S8').map(card => [card, 0])), { facts: facts('under', 10, { over: c('HA'), does: [does('frees', 0, 2), does('fresh', 0, 2)] }), reason: { rule: 'plain' } });
/** There you are asked for Kontra before you lead, and can lift a card already. */
const toniAsks = { ...toni, stage: 'named', view: { ...toni.view, phase: 'kontra' }, choices: [NO, KONTRA, ...toni.choices] };
/** Hardly anything for a trump there, but something for each of the eight. */
const ALL_BUT_TRUMPS = tip(ki([c('SA'), 26], [c('S9'), 22], [c('E8'), 17], [c('H10'), 11], [c('S8'), 9], [c('E7'), 7], [c('EO'), 5], [c('G9'), 3]), { facts: facts('top', 11, { does: [does('fresh', 0, 3)] }), reason: { rule: 'plain' } });
const sepp = { ...against(2, GRAS_SOLO, { dealer: 1, hand: cards('SO GA EA E9 HK H8 S10 S7'), gap: 2, trick: trick('- - GO G9', 2, 2) }), choices: cards('SO GA') };
const ADDED = tip(ki([c('GA'), 98.6], [c('SO'), 1.4]), { facts: facts('misses', 14, { who: [1], does: [does('adds', 11)] }) });
const resi = { ...against(1, A_WENZ, { dealer: 1, hand: cards('GU E9 E8 GA GK H8 S9 S7'), gap: 1, trick: trick('- - G7 G10', 2, 3) }), choices: cards('GA GK') };
const OURS = tip(ki([c('GA'), 97], [c('GK'), 3]), { facts: facts('robs', 21, { who: [1], ours: true, does: [does('smears', 11)] }) });

/** The next deal, which Resi gives: two have passed, and you have a hand to play with the Gras-Sau. */
const FINE = { hand: cards('EO SO EU HU HA H9 G9 S7'), gap: 6 }, next = { deal: 13, totals: [-40, 80, -260, 220] }, FINE_GAMES = games(1, 2, 3, 10, 11, 12, 13, 20, 21, 22);
const speaking = { ...next, view: { ...FINE, dealer: 1, turn: 0, said: said([2, 'weiter'], [3, 'weiter']), yes: { word: 'spiele', class: 1, least: 1 } }, choices: [NO, YES] };
const naming = { ...next, view: { ...FINE, dealer: 1, turn: 0, phase: 'name', holder: 0, promised: 1, said: said([2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1], [1, 'weiter']) }, choices: FINE_GAMES };
const BEST = ki([35, 95.5], [36, 4.4], [45, .04], [46, .02], [44, .02], [55, .01], [54, .01], [56, 0], [37, 0], [47, 0]), SIX_TRUMPS = { trumps: 6, ober: 2, unter: 2, saus: 0, free: [0] };
const SAYS_YES = tip(ki([YES, 99.97], [NO, .03]), { game: BEST, hand: SIX_TRUMPS, reason: { rule: 'strong', class: 1 } });
/** The one after two more, where you speak first with a hand on which nobody calls a Sau. */
const thin = { deal: 15, view: { hand: cards('H9 H8 H7 E8 GK G8 S10 S7'), gap: 3, dealer: 3, turn: 0, yes: { word: 'spiele', class: 1, least: 1 } }, choices: [NO, YES] };
const SAYS_WEITER = tip(ki([NO, 97.6], [YES, 2.4]), { hand: { trumps: 3, ober: 0, unter: 0, saus: 0, free: [] }, reason: { rule: 'weak', count: 3 } });
/** Resi plays already, and you could name nothing below a Wenz. You may say that you play all the same, and then you need a game, for which the network has no
 * tip: with this hand it would have passed. */
const LITTLE = { hand: cards('HO SU H10 EA E9 E8 E7 G10'), gap: 3 }, late = { view: { ...LITTLE, turn: 0, holder: 1, promised: 1, said: said(RESI, ...PASSED.slice(0, 2)), yes: { word: 'auch', class: 4, least: 4 } }, choices: [NO, YES] };
const ONLY_HIGHER = tip(ki([NO, 99.4], [YES, .6]), { hand: { trumps: 3, ober: 1, unter: 1, saus: 1, free: [3] } });
const anyhow = { view: { ...LITTLE, turn: 0, phase: 'name', holder: 0, promised: 4, said: said(RESI, ...PASSED.slice(0, 2), [0, 'auch', 4], [1, 'weiter']) }, choices: games(3, 9, 10, 11, 13, 19, 20, 21) };
/** You have promised a Wenz, and the network goes for the Tout. */
const higher = { view: { phase: 'name', turn: 0, holder: 0, promised: 4 }, choices: games(3, 10, 11, 12, 13, 20, 21, 22) };
const A_TOUT = tip(ki([55, 58], [45, 31], [37, 6], [47, 2], [44, 1.5], [46, 1], [54, .3], [56, .2]), { hand: SIX_TRUMPS });

const kontra = { stage: 'named', view: called, choices: [NO, KONTRA], window: 6000 }, SAYS_KONTRA = tip(ki([KONTRA, 99.97], [NO, .03]), { hand: SIX_TRUMPS, reason: { rule: 'kontra', who: 1 } });
/** Toni plays and has led, and you may play your card, which means no. */
const kontraOrCard = { stage: 'play', view: { ...called, dealer: 2, holder: 3, declarer: 3, repeats: true, turn: 0, trick: trick('- - - GO', 3, 3), said: said([3, 'spiele', 1], [0, 'weiter'], [1, 'weiter'], [2, 'weiter'], [3, 'game', 1, GRAS]) }, choices: [NO, KONTRA, ...cards('EO HO GU SU H10 H8')] };
/** You have called the Gras-Sau yourself, and are asked for a Re. */
const re = { stage: 'named', view: { ...called, phase: 're', stake: 2, declarer: 0, holder: 0, said: said([1, 'weiter'], [2, 'weiter'], [3, 'weiter'], [0, 'spiele', 1], [0, 'game', 1, GRAS], [3, 'kontra']) }, choices: [NO, KONTRA], window: 4200 };
const SAYS_NO = tip(ki([NO, 92.8], [KONTRA, 7.2]), { hand: SIX_TRUMPS });
/** The Gras-Sau is yours, which nobody knows. */
const partner = { stage: 'named', view: { ...called, hand: cards('EO HO GU SU H10 H8 GA S9'), phase: 're', stake: 2, partner: 0, said: said(RESI, ...PASSED, CALLED, [3, 'kontra']) }, choices: [NO, KONTRA], window: 4200 };
const SAYS_RE = tip(ki([KONTRA, 71], [NO, 29]), { hand: { ...SIX_TRUMPS, saus: 1 } });
const HERZ_SOLO = { kind: 'solo', suit: 2, tout: false };
const tout = { stage: 'named', view: { ...called, hand: cards('EO GO HO SO EU HA H10 SA'), gap: 7, phase: 'tout', stake: 2, declarer: 0, holder: 0, promised: 5, game: HERZ_SOLO, turn: 1,
  said: said([1, 'spiele', 1], [2, 'weiter'], [3, 'weiter'], [0, 'auch', 4], [1, 'weiter'], [0, 'game', 5, HERZ_SOLO], [3, 'kontra']) }, choices: [NO, 55] };
const SAYS_TOUT = tip(ki([55, 71], [NO, 29]), { hand: { trumps: 7, ober: 4, unter: 1, saus: 1, free: [0, 1] } });
const SOUGHT = { stage: 'play', view: { ...playing, dealer: 3, partner: null, game: { ...GRAS, suit: 3 }, hand: cards('HO GU H10 EA E10 S10 SK S9'), gap: 3, turn: 0 }, choices: cards('HO GU H10 EA E10 S10 SK S9') };
const A_TEN = tip(ki([c('S10'), 24], [c('SK'), 21], [c('S9'), 17], [c('EA'), 13], [c('E10'), 11], [c('HO'), 6], [c('GU'), 5], [c('H10'), 3]), { facts: facts('comes', 10, { does: [does('seeks', 0, 3), does('gives', 10)] }) });
/** The called Sau is yours, with three more of her suit, and you lead an Eichel, or a trump. */
const MINE_CALLED = { stage: 'play', view: { ...called, phase: 'play', dealer: 3, partner: 0, game: { ...GRAS, suit: 3 }, hand: cards('HO GU EA E10 SA S10 SK S9'), gap: 2, turn: 0 }, choices: cards('HO GU EA E10 SA S10 SK S9') };
const NOT_AWAY = tip(ki([c('EA'), 23], [c('SK'), 21], [c('S9'), 17], [c('E10'), 13], [c('SA'), 11], [c('HO'), 6], [c('GU'), 5], [c('S10'), 4]), { facts: facts('top', 11, { does: [does('fresh', 0, 0)] }) });
/** With the longest of all reasons. */
const DRAWN_FOR_HER = tip(ki([c('GU'), 48], [c('HO'), 44], [c('EA'), 2], [c('SK'), 2], ...cards('S9 E10 SA S10').map(card => [card, 1])), { facts: facts('higher', 2, { count: 4, does: [does('draws')] }), reason: { rule: 'helps' } });

/** The same in the second trick, with as much to be said, and with what each of the seven costs, at the highest price. */
const LED_ON = { stage: 'play', view: { ...MINE_CALLED.view, stake: 4, hand: cards('HO GU EA E10 SA S10 SK'), won: [1, 0, 0, 0], last: TRICKS[0] }, choices: cards('HO GU EA E10 SA S10 SK') };
const DRAWN_ON = tip(ki([c('GU'), 48], [c('HO'), 44], [c('EA'), 3], [c('SK'), 2], ...cards('E10 SA S10').map(card => [card, 1])), { facts: facts('higher', 2, { count: 2, does: [does('draws')] }), reason: { rule: 'helps' }, costs: costs({ HO: 0, EA: 120, E10: 528, SA: 36, S10: 7, SK: 48 }) });
/** What the others cost is still to come, or could not be had; and a tip of which nothing is shown but what the lifted card costs. */
const weighing = tip => ({ ...tip, weighing: true, costs: null }), lost = tip => ({ ...tip, costs: null }), quiet = (tip, more) => ({ ...tip, state: 'quiet', ...more }), WARNED = { isWarned: true };

/** One of these, with the tip on it, and with the sheet behind it. */
const tipped = (picture, tip, { held, ...more } = {}) => made({ settings: ON, ...picture, ...more, held: { ...picture.held, tip, ...held } });
const behind = (picture, tip) => tipped(picture, tip, { held: { sheet: 'more' } });
const help = (settings, ki) => made({ ...third, held: { sheet: 'help' }, settings, ...(ki && { ki }) });

/** What help brings, by the component that draws it. These pictures come into the gallery with it, once it stands in THERE. */
export const HELPED = {
  HelpSheet: {
    offer: made({ ...speaking, settings: { offered: 0 } }),
    'offer-last': made({ ...speaking, settings: { offered: 3, offeredIn: speaking.deal } }),
    'settings-help': made({ ...third, held: { sheet: 'settings' }, settings: ON }),
    help: help({}),
    'help-strong': help({ opponent: 'gross' }),
    'help-on': help({ tips: 'wunsch', shares: true }),
    'help-warns': help({ tips: 'warnen', twice: false }),
    'help-loading': help({ tips: 'immer' }, { state: 'loading', part: .41 }),
    'help-failed': help({ tips: 'immer', shares: true }, { state: 'failed', part: 0 }),
    'help-given-up': help({ tips: 'immer' }, { state: 'failed', part: 0, isGivenUp: true }),
  },
  Flag: {
    'tip-ask': tipped(third, noTip()),
    'tip-asked': tipped(third, noTip(null, 'asked')),
    'tip-comes': tipped(third, noTip(), { settings: WITH_SHARES }),
    'tip-loading': tipped(third, noTip('loading'), { held: { why: { missing: 'loading', part: .41 } }, ki: { state: 'loading', part: .41 } }),
    'tip-gets-ready': tipped(third, noTip('loading'), { held: { why: { missing: 'loading', part: 1 } }, ki: { state: 'loading', part: 1 } }),
    'tip-failed': tipped(third, noTip('failed'), { held: { why: { missing: 'failed', part: 0 } }, ki: { state: 'failed', part: 0 } }),
    'tip-late': tipped(third, noTip('late'), { held: { why: { missing: 'late', part: 1 } } }),
    'tip-passed': tipped(anyhow, noTip('passed'), { held: { why: { missing: 'passed', part: 1 } } }),
    'tip-broken': tipped(third, noTip('broken'), { held: { why: { missing: 'broken', part: 1 } } }),
    'tip-single': tipped({ ...third, view: { ...third.view, trick: trick('- - SK S10', 2, 3) }, choices: cards('S9') }, noTip('single'), { held: { lifted: c('S9') } }),
    'tip-turn': tipped({ ...third, view: { ...third.view, turn: 1, hand: cards('HO SU H10 H8 S9'), gap: 4, trick: trick('GU - HK S10', 2, 0) }, choices: [] }, noTip('turn')),
    tip: tipped(third, UNTER),
    'tip-shares': tipped(third, UNTER, { settings: WITH_SHARES }),
    'tip-lifted': tipped(third, UNTER, { held: { lifted: c('GU') } }),
    'tip-counted': tipped(seventh, COUNTED, { settings: WITH_SHARES }),
    'tip-say-ask': tipped(speaking, noTip()),
    'tip-say': tipped(speaking, SAYS_YES, { settings: WITH_SHARES }),
    'tip-pass': tipped(thin, SAYS_WEITER),
    'tip-name-ask': tipped(naming, noTip()),
    'tip-name': tipped(naming, tip(BEST, { hand: SIX_TRUMPS })),
    'tip-name-tout': tipped(higher, A_TOUT, { settings: WITH_SHARES }),
    'tip-kontra': tipped(kontra, SAYS_KONTRA, { stands: true }),
    'tip-kontra-card': tipped(kontraOrCard, tip(ki([KONTRA, 88], [NO, 12]), { hand: SIX_TRUMPS }), { settings: WITH_SHARES }),
    'tip-re': tipped(re, SAYS_NO, { settings: WITH_SHARES }),
    'tip-tout': tipped(tout, SAYS_TOUT),
    warn: tipped(third, quiet(UNTER), { settings: TO_WARN, held: { lifted: c('GU') } }),
    'warn-costs': tipped(third, quiet(UNTER, WARNED), { settings: TO_WARN, held: { lifted: c('H10') } }),
    'warn-again': tipped(third, quiet(UNTER, WARNED), { settings: TO_WARN }),
    'warn-tip': tipped(third, { ...UNTER, ...WARNED }, { settings: TO_WARN, held: { lifted: c('H10') } }),
    'warn-first': tipped(toni, quiet(BARE, { ...WARNED, against: cards('EO G9 E8 E7 SA S9 S8') }), { settings: TO_WARN, held: { lifted: c('EO') } }),
    'warn-kontra': tipped(toniAsks, noTip(), { settings: TO_WARN, held: { lifted: c('EO') } }),
    'warn-kontra-card': tipped(toniAsks, { ...noTip(), ...WARNED, against: cards('EO G9 E8 E7 SA S9 S8') }, { settings: TO_WARN, held: { lifted: c('EO') } }),
    'tip-thrown': tipped(THROWN_IN, noTip('turn')),
    'warn-thrown': tipped(THROWN_IN, noTip('turn'), { settings: TO_WARN }),
    'longest-warn': tipped(LED_ON, quiet(DRAWN_ON, { ...WARNED, costs: { ...DRAWN_ON.costs, [c('HO')]: 528 } }), { settings: TO_WARN, held: { lifted: c('HO'), waits: true }, words: { bar: plays(3, { ...SCHELLEN_SOLO, tout: true }) },
      seats: [{ total: FAR, tag: 'spielst', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }] }),
    'longest-tip-named': tipped({ stage: 'named', view: { ...called, ...FOR_SOLO, dealer: 1, turn: 2, holder: 3, declarer: 3, game: { ...SCHELLEN_SOLO, tout: true }, said: said([2, 'weiter'], [3, 'spiele', 1], [0, 'weiter'], [1, 'weiter'], [3, 'game', 9, { ...SCHELLEN_SOLO, tout: true }]) }, choices: [NO, KONTRA], window: 6000 }, noTip()),
    'longest-tip': tipped(lead, ALL_EIGHT, { settings: WITH_SHARES, held: { lifted: c('SU'), waits: true }, words: { bar: plays(3, { ...SCHELLEN_SOLO, tout: true }), stake: '×4' },
      seats: [{ total: FAR, tag: 'spielst', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }] }),
    'longest-tip-say': tipped({ view: { turn: 0, holder: 1, promised: 9, said: said([1, 'haette', 8], [2, 'selbst', 8], [3, 'game', 1, { ...GRAS, suit: 3 }], [0, 'haette', 8]), yes: { word: 'selbst', class: 8, least: 8 } }, choices: [NO, YES] },
      tip(ki([YES, 99.9], [NO, .1]), { game: ki([47, 64], [55, 34], [56, 1.5], [54, .5]), hand: { trumps: 2, ober: 0, unter: 2, saus: 0, free: [] } }),
      { settings: WITH_SHARES, held: { waits: true }, seats: [{ total: FAR }, { total: FAR, tag: 'spielt mit', won: 8, next: true }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }] }),
  },
  MoreSheet: {
    more: behind(third, UNTER),
    'more-leads': behind(second, TRUMPS_LED),
    'more-nearly': behind(fifth, TWO_ALIKE),
    'more-counted': behind(seventh, COUNTED),
    'more-weighing': behind(third, weighing(UNTER)),
    'more-lost': behind(third, lost(UNTER)),
    'more-counted-weighing': behind(seventh, weighing(COUNTED)),
    'more-under': behind(toni, BARE),
    'more-adds': behind(sepp, ADDED),
    'more-ours': behind(resi, OURS),
    'more-say': behind(speaking, SAYS_YES),
    'more-pass': behind(thin, SAYS_WEITER),
    'more-higher': behind(late, ONLY_HIGHER),
    'more-name': behind(naming, tip(BEST, { hand: SIX_TRUMPS })),
    'more-kontra': behind(kontra, SAYS_KONTRA),
    'more-re': behind(partner, SAYS_RE),
    'more-tout': behind(tout, SAYS_TOUT),
    'more-seeks': behind(SOUGHT, A_TEN),
    'longest-more': behind(MINE_CALLED, NOT_AWAY),
    'longest-why': behind(toni, ALL_BUT_TRUMPS),
    'longest-draws': behind(MINE_CALLED, DRAWN_FOR_HER),
    'longest-weighed': behind(LED_ON, DRAWN_ON),
    'longest-weighing': behind(LED_ON, weighing(DRAWN_ON)),
  },
  GuideSheet: {
    guide: made({ ...third, held: { sheet: 'guide' }, settings: ON }),
  },
};

/** One of the bills with this line of its price open. */
const opened = (name, part) => { const { state, held, ...bill } = PLAIN[name]; return { ...bill, state, held: { ...held, part } }; };
/** Whether there is a step to go to from this one: each of these deals is the last that was played, but not the first that is kept. */
export const endsAt = (steps, on) => ({ earlier: true, later: steps.some(({ counts }, nth) => counts && nth > (on ?? 0)) });
/** The review of a deal at one of its decisions: that of a trick, the first of a kind, or where Kontra or Re is asked for `again`. `known` goes over what is known of each, by its place and that of the one
 * on show; `asked` is the card that you ask about; and `ends` is for a deal before which none is kept. */
const inTrick = nth => ({ steps }) => steps.findIndex(({ trick }) => trick === nth - 1), at = kind => ({ steps }) => steps.findIndex(step => step.kind === kind), again = ({ steps }) => steps.findIndex(({ view }) => view.repeats);
const lookBack = (deal, where = at('say'), { known = () => ({}), asked = null, ends = {}, explains = false, ...rest } = {}) => {
  const { over, bill, kept } = deal, on = where(deal), steps = deal.steps.map((step, n) => ({ ...step, ...known(n, on), ...(step.kind !== 'card' && UNCOUNTED) }));
  return made({ stage: bill ? 'bill' : 'thrown', view: over, bill, deal: kept.deal, held: { sheet: 'review', decided: true, asked, explains, review: { ...deal, on, steps, ...endsAt(steps, on), ...ends } }, ki: { state: 'ready', part: 1 }, ...rest });
};
/** What is not known of a step, and will not be, or is still to come; and where the KI has answered, but what your card has cost is still being counted, which has its room there as long as the step is on show. */
const NO_ANSWER = { like: null, advice: null, game: null, reason: null, costs: null, often: null, counts: true }, ASKED = { ...NO_ANSWER, asking: true }, TO_WEIGH = ({ like, trick }) => (trick ? { like: like === 'same' ? like : 'other', costs: null, often: null, weighing: true, room: 'costs' } : {}), UNCOUNTED = { reached: null, counting: false }, TO_COUNT = { reached: null, counting: true };
/** As if no card made more than hardly any difference. */
const FOR_NOTHING = ({ like, trick, costs }) => (trick ? { like: like === 'same' ? like : 'other', costs: Object.fromEntries(Object.keys(costs).map(card => [card, 0])), often: {} } : {});
/** As a later KI has counted it: your Eichel-Sau costs something here too, and would have been the better card if Toni had the Gras-Ober. */
const WITH_A_CASE = ({ costs, often }) => ({ like: 'far', costs: { ...costs, [c('EA')]: 21 }, often: { ...often, [c('EA')]: [164, 63] }, only: { place: 3, card: c('GO'), suit: null } });
/** As many decisions as fit into the strip, and in every place the longest words that it has to take, though they do not come together. */
function longest() {
  const [say] = LONG.steps, shown = LONG.steps[inTrick(4)(LONG)], [own, its] = cards('SO EU'), ends = { [own]: { points: 66, paid: 600 }, [its]: { points: 58, paid: -600 } };
  const step = {
    ...shown, move: own, like: 'far', costs: { ...shown.costs, [own]: 120 }, often: { ...shown.often, [own]: [49, 50] }, only: { place: 2, card: c('S7'), suit: null }, advice: ki([its, 56], [own, 24], [c('HU'), 10], [c('EA'), 5], [c('E8'), 5]), reason: { rule: 'takes', count: 14 }, reached: shown.reached.map(one => ({ ...one, ...ends[one.card] })),
    facts: { ...shown.facts, [own]: facts('ruffed', 3, { who: [1, 2, 3], does: [does('frees', 0, 3)] }), [its]: facts('takes', 2, { does: [does('lowest')] }) },
  };
  const dear = { 1: 528, 2: 480 }, steps = [say, say, say, ...LONG.steps.map(other => (other === shown ? step : dear[other.trick] ? { ...other, like: 'far', costs: { ...other.costs, [other.move]: dear[other.trick] }, often: { ...other.often, [other.move]: [600, 0] } } : other))];
  return lookBack({ ...LONG, kept: { ...LONG.kept, deal: 1128 }, over: { ...LONG.over, declarer: 3, stake: 4 }, steps }, () => steps.indexOf(step));
}

/** A list of earlier deals over the bill. */
const list = (earlier, more = {}) => made({ ...over, bill: BILL, held: { ...over.held, sheet: 'earlier', earlier }, costs: 0, ...more });

/** What the review brings, by the component that draws it: these pictures come into the gallery with it, once it stands in THERE. */
export const LOOKED_BACK = {
  BillSheet: {
    'bill-open': opened('bill', 0),
    'bill-schneider': opened('bill-lost', 1),
    'bill-laufende': opened('bill-lost', 2),
    'bill-schwarz': opened('longest-bill', 1),
    'longest-bill-open': opened('longest-bill', 2),
  },
  ReviewSheet: {
    review: lookBack(TWELVE, inTrick(2)),
    'review-other': lookBack(TWELVE, inTrick(3)),
    'review-same': lookBack(TWELVE, inTrick(1)),
    'review-equal': lookBack(TWELVE, inTrick(4)),
    'review-kontra': lookBack(TWELVE, at('kontra')),
    'review-card': lookBack(TWELVE, inTrick(3), { asked: c('GU') }),
    'review-opening': lookBack(TWELVE, () => null, { known: () => ({ ...ASKED, ...TO_COUNT }) }),
    'review-asked': lookBack(TWELVE, inTrick(2), { known: (n, on) => ({ ...(n >= on && ASKED), ...(n !== on && TO_COUNT) }) }),
    'review-counting': lookBack(TWELVE, inTrick(2), { known: () => TO_COUNT }),
    'review-uncounted': lookBack(TWELVE, inTrick(1), { known: (n, on) => (n === on ? UNCOUNTED : {}) }),
    'review-weighing': lookBack(TWELVE, inTrick(4), { known: (n, on) => ({ ...(n > on && ASKED), ...(n === on && TO_WEIGH(TWELVE.steps[n])) }) }),
    'review-seeking': lookBack(TWELVE, inTrick(4), { known: (n, on) => (n === on ? { seeking: true, room: 'only' } : {}) }),
    'review-found': lookBack(TWELVE, inTrick(4), { known: (n, on) => (n === on ? { only: { place: 2, card: c('GA'), suit: null }, room: 'only' } : {}) }),
    'review-weighed': lookBack(TWELVE, inTrick(4), { known: (n, on) => (n === on ? { ...FOR_NOTHING(TWELVE.steps[n]), room: 'costs' } : {}) }),
    'review-only': lookBack(LOST, inTrick(4), { known: (n, on) => (n === on ? WITH_A_CASE(LOST.steps[n]) : {}) }),
    'review-only-suit': lookBack(NEITHER, inTrick(4), { known: (n, on) => (n === on ? { only: { place: 1, card: null, suit: 3 } } : {}) }),
    'review-both-ways': lookBack(NEITHER, inTrick(5), { asked: c('HA') }),
    'review-few': lookBack(LOST, inTrick(5), { asked: c('E8') }),
    'review-nearly-all': lookBack(SAVED, inTrick(3), { asked: c('E9'), known: (n, on) => (n === on ? { often: { ...SAVED.steps[n].often, [c('E9')]: [961, 0] } } : {}) }),
    'review-first': lookBack(LED, inTrick(1)),
    'review-nothing': lookBack(TWELVE, inTrick(4), { known: n => FOR_NOTHING(TWELVE.steps[n]) }),
    'review-card-costs': lookBack(TWELVE, inTrick(5), { asked: c('H10') }),
    'review-loading': lookBack(TWELVE, inTrick(2), { known: () => ASKED, ki: { state: 'loading', part: .41, isAsked: true } }),
    'review-failed': lookBack(TWELVE, inTrick(2), { known: () => NO_ANSWER, ki: { state: 'failed', part: 0 } }),
    'review-off': lookBack(TWELVE, inTrick(2), { known: () => NO_ANSWER, ki: { state: 'off', part: 0, size: FILES.large.bytes }, settings: { opponent: 'einfach' } }),
    'review-say': lookBack(SAVED, at('say'), { ends: { earlier: false } }),
    'review-name': lookBack(LOST, at('name')),
    'review-lost': lookBack(LOST, inTrick(3)),
    'review-worse': lookBack(LOST, inTrick(4)),
    'review-not-best': lookBack(SAVED, inTrick(3)),
    'review-saved': lookBack(SAVED, inTrick(2)),
    'review-passed': lookBack(SAVED, at('name')),
    'review-counted': lookBack(RECKONED, inTrick(6)),
    'review-tout': lookBack(TOUT, inTrick(2)),
    'review-thrown': lookBack(THROWN),
    'review-agreed': lookBack(AGREED),
    'review-re': lookBack(LONG, at('re')),
    'review-earlier': lookBack(EARLIER, again),
    'review-led': lookBack(LED, again),
    'review-alike': lookBack(TOUT, inTrick(1)),
    'review-neither': lookBack(NEITHER, inTrick(2)),
    'review-tout-named': lookBack(TOUT, at('name')),
    'review-guide': lookBack(TWELVE, inTrick(2), { explains: true }),
    'longest-review': longest(),
  },
  EarlierSheet: {
    earlier: list(LISTS.some),
    'earlier-first': list(LISTS.first, { costs: FILES.large.bytes }),
    'earlier-none': list(LISTS.none, { costs: FILES.large.bytes }),
    'earlier-given': list(LISTS.given),
    'earlier-given-none': list(LISTS['given-none']),
    'earlier-given-left': list(LISTS['given-left'], { costs: FILES.large.bytes }),
    'earlier-few': list(LISTS.few),
    'earlier-counting': list(LISTS.counting, { costs: FILES.large.bytes }),
    'earlier-loading': list(LISTS.loading, { costs: FILES.large.bytes }),
    'earlier-failed': list(LISTS.failed, { costs: FILES.large.bytes }),
    'earlier-tips': list(LISTS.tips, { settings: ON }),
    'longest-earlier': list(LISTS.longest),
  },
};
const THERE = ['HelpSheet', 'Flag', 'MoreSheet', 'GuideSheet', 'BillSheet', 'ReviewSheet', 'EarlierSheet'];

export const pictures = { ...PLAIN, ...Object.assign({}, ...THERE.map(component => HELPED[component] ?? LOOKED_BACK[component])), ...REAL };
