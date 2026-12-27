import { SETS } from '../src/cards/sets.js';
import { show } from '../src/lib/screen.js';
import { only, OTHER_WINDOW, PAGE, PLAY_HERE, plays } from '../src/lib/words.de.js';

/** How wide the game draws its cards, in the hand, in a trick, in all tricks and on either side of what a small card is (lib/print.js). */
export const SIZES = [28, 34, 36, 44, 46, 52, 59, 60, 78, 86, 96, 104];

/** Made-up pictures of every state a deal can be in, for the gallery: what the session would show and what the screen holds, from which the game's
 * own `show` makes the picture. One deal runs through most of them: you deal, Resi plays with the Gras-Sau, which Sepp has, and you say Kontra and
 * win with Toni. Those called `longest` have the longest words put into them that each place has to take. */
const SUIT = 'EGHS', RANK = ['7', '8', '9', 'U', 'O', 'K', '10', 'A'];
const c = name => SUIT.indexOf(name[0]) * 8 + RANK.indexOf(name.slice(1));
const cards = names => names.split(' ').map(name => (name === '-' ? null : c(name)));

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

const SET = { pace: 'normal', twice: true, cards: SETS[0].id };

/** One picture from what is special about it. `hand` is yours sorted for a game that is being named; `words` are put over what `show` says, by the
 * parts of a picture, and `seats` over what it says of each place. */
function made({ stage = 'say', view = {}, choices = [], hand, held = {}, bill = null, totals = [-80, 120, -220, 180], window = null, deal = 12, words = {}, seats = [], ...rest }) {
  const state = { stage, choices, bill, deal, totals, window, anew: false, view: { phase: 'say', repeats: false, dealer: 0, turn: null, ...MINE, hidden: 0, trumps: [], said: [], holder: null, promised: 0, yes: null,
    game: null, declarer: null, partner: null, stake: 1, trick: null, last: null, won: [0, 0, 0, 0], sie: null, ...view } };
  const all = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, ...held }, picture = { ...show(state, all), ...words };
  picture.seats = picture.seats.map((seat, place) => ({ ...seat, ...seats[place] }));
  return { state, held: all, hand: hand ?? state.view, picture, settings: { ...SET, opponent: 'klein' }, network: { state: 'ready', part: 1 }, saved: true, note: '', ...rest };
}

const called = { phase: 'kontra', trumps: RUF, game: GRAS, declarer: 1, holder: 1, promised: 1, turn: 1, said: said(RESI, ...PASSED, CALLED) };
const playing = { ...called, phase: 'play', partner: 2, stake: 2, said: said(RESI, ...PASSED, CALLED, [0, 'kontra']) };
/** The third trick: Sepp has led and Toni has thrown a card away, and it is your turn. */
const third = { stage: 'play', view: { ...playing, turn: 0, hand: cards('HO GU SU H10 H8 S9'), gap: 5, won: [1, 0, 1, 0], last: TRICKS[1], trick: trick('- - HK S10', 2, 2) }, choices: cards('HO GU SU H10 H8') };
const over = { stage: 'bill', view: { ...playing, phase: 'over', turn: null, hand: [], gap: 0, won: [4, 3, 1, 0], last: TRICKS[7] }, held: { sheet: 'bill' } };
const part = (what, value, times = 1, count = 1) => ({ what, count, value, times });
const BILL = { side: [1, 2], won: false, points: [49, 71], tricks: [4, 4], parts: [part('game', 20), part('kontra', 0, 2)], value: 40, paid: [40, -40, -40, 40], all: TRICKS };
/** A bill of another game: who played it, and how it went. */
const billed = (view, bill, more) => made({ ...over, view: { ...over.view, stake: 1, said: [], partner: null, ...view }, bill: { ...BILL, ...bill }, ...more });
const FAR = '−1.340';

export const pictures = {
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
    { side: [1], won: true, points: [120, 0], tricks: [8, 0], parts: [part('game', 50), part('laufende', 80, 1, 8), part('sie', 0, 4)], value: 520, paid: [-520, 1560, -520, -520], all: [] }),
  tricks: made({ ...over, bill: BILL, held: { sheet: 'tricks' } }),
  thrown: made({ stage: 'thrown', deal: 13, totals: [-40, 80, -260, 220], view: { dealer: 1, phase: 'over', said: said([2, 'weiter'], [3, 'weiter'], [0, 'weiter'], [1, 'weiter']) } }),
  sie: made({ stage: 'sie', view: { dealer: 3, phase: 'over', declarer: 1, game: A_SIE, hand: cards('HA H10 EA E9 GK G7 SA S8'), gap: 2, sie: RUF.slice(0, 8) } }),
  said: made({ ...third, held: { sheet: 'said' } }),
  settings: made({ ...third, held: { sheet: 'settings' } }),
  'settings-update': made({ ...third, held: { sheet: 'settings', waits: true }, note: PAGE.otherWindows }),
  'settings-unsaved': made({ ...third, held: { sheet: 'settings' }, saved: false }),
  'settings-large': made({ ...third, held: { sheet: 'settings' }, settings: { ...SET, opponent: 'gross' } }),
  'settings-loading': made({ ...third, held: { sheet: 'settings' }, settings: { ...SET, opponent: 'gross' }, network: { state: 'loading', part: 0.4 } }),
  'settings-failed': made({ ...third, held: { sheet: 'settings' }, network: { state: 'failed', part: 0 } }),
  'settings-simple': made({ ...third, held: { sheet: 'settings' }, settings: { ...SET, opponent: 'einfach' }, network: { state: 'off', part: 0 } }),
  elsewhere: made({ ...third, notice: { words: OTHER_WINDOW, button: PLAY_HERE } }),
  failed: made({ stage: 'dealt', notice: { words: PAGE.failed, button: PAGE.reload } }),

  'longest-say': made({ view: { turn: 0, holder: 1, promised: 9, said: said([1, 'haette', 8], [2, 'selbst', 8], [3, 'game', 1, { ...GRAS, suit: 3 }], [0, 'haette', 8]), yes: { word: 'selbst', class: 8, least: 8 } },
    choices: [NO, YES], held: { waits: true }, words: { line: 'Neu gegeben, der Stand bleibt' }, seats: [{ total: FAR }, { total: FAR, tag: 'spielt mit', won: 8, next: true }, { total: FAR, tag: 'spielt mit', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8 }] }),
  'longest-have': made({ view: { turn: 0, holder: 0, promised: 9, yes: { word: 'haette', class: 8, least: 8 } }, choices: [NO, YES], held: { why: { reason: 'sought', suit: 3 } } }),
  'longest-play': made({ ...third, held: { lifted: c('HO') }, words: { bar: plays(3, { ...SCHELLEN_SOLO, tout: true }), stake: '×4', line: only('follow', c('S7')), right: { id: 'hint', words: 'Tipp', small: '', faint: false } },
    seats: [{ total: FAR, tag: 'spielst', won: 8 }, { total: FAR, tag: 'spielt mit', won: 8, card: c('S10'), led: true, takes: true }, { total: FAR, tag: 'spielt mit', won: 8, led: false, takes: false }, { total: FAR, tag: 'spielt mit', won: 8, card: c('E10') }] }),
  'longest-bill': billed({ declarer: 0, trumps: SOLO, stake: 4, won: [8, 0, 0, 0], game: SCHELLEN_SOLO },
    { side: [0], won: true, points: [120, 0], tricks: [8, 0], parts: [part('game', 50), part('schwarz', 20), part('laufende', 140, 1, 14), part('re', 0, 4)], value: 840, paid: [2520, -840, -840, -840] }, { totals: [-1340, -1340, -1340, -1340] }),
  'longest-said': made({ ...third, view: { ...third.view, stake: 4, game: { ...SCHELLEN_SOLO, tout: true }, said: said(RESI, [2, 'auch', 4], [1, 'selbst', 4], [2, 'haette', 5], [1, 'selbst', 5], [2, 'haette', 8], [1, 'selbst', 8], [2, 'weiter'], [3, 'weiter'],
    [0, 'weiter'], [1, 'game', 9, { ...SCHELLEN_SOLO, tout: true }], [0, 'kontra'], [1, 're']) }, held: { sheet: 'said' } }),
};
