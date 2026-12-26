/** Made-up pictures of every state a deal can be in, for the gallery. One deal runs through most of them: you deal, Resi plays with the
 * Gras-Sau, which Sepp has, and you say Kontra and win with Toni. The ones called `longest` hold the longest words each place has to take. */
const SUIT = 'EGHS', RANK = ['7', '8', '9', 'U', 'O', 'K', '10', 'A'];
const c = name => SUIT.indexOf(name[0]) * 8 + RANK.indexOf(name.slice(1));
const cards = names => names.split(' ').map(name => (name === '-' ? null : c(name)));

const RUF = cards('EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7');
const SOLO = cards('EO GO HO SO EU GU HU SU SA S10 SK S9 S8 S7');
const WENZ = cards('EU GU HU SU');
const MINE = cards('EO HO GU SU H10 H8 G10 S9');
const GRAS = { kind: 'ruf', suit: 1, tout: false };
const trick = (names, led, best, points) => ({ cards: cards(names), led, best, points });
const TRICKS = [trick('EO GO H7 HA', 1, 0, 17), trick('G10 G8 GA G9', 0, 2, 21), trick('HO H9 HK S10', 2, 0, 17), trick('S9 HU SK S8', 0, 1, 6),
  trick('H8 EU EA E9', 1, 1, 13), trick('SU SO G7 EK', 1, 1, 9), trick('H10 E10 E8 SA', 1, 0, 31), trick('GU E7 S7 GK', 0, 0, 6)];
const SAID = [[1, 'spiele', 1], [2, 'weiter'], [3, 'weiter'], [0, 'weiter'], [1, 'game', 1, GRAS], [0, 'kontra']].map(([place, word, level = 0, game = null]) => ({ place, word, class: level, game }));

const seat = (name, total, more = {}) => ({ name, total, tag: '', won: 0, next: false, words: '', card: null, led: false, takes: false, ...more });
/** The four from their extras, you first. */
const seats = (you = {}, left = {}, opposite = {}, right = {}) => [seat('Du', '−80', you), seat('Resi', '+120', left), seat('Sepp', '−220', opposite), seat('Toni', '+180', right)];
const button = (id, words, small = '', faint = false) => ({ id, words, small, faint });
const KONTRA = { left: button('no', 'Nein'), right: button('kontra', 'Kontra'), wide: true };
const LAST = { left: button('last', 'Letzter Stich') };

/** One picture from what is special about it. `hand` is all of your cards, or your hand sorted for a game that is being named. */
function made({ stage = 'say', view = {}, choices = [], hand = null, held = {}, bill = null, totals = [-80, 120, -220, 180], window = null, picture = {}, ...rest }) {
  const whole = { phase: 'say', dealer: 0, turn: null, hand: MINE, gap: 6, hidden: 0, trumps: [], said: SAID, holder: null, promised: 0, yes: null, game: null, declarer: null, partner: null, stake: 1,
    trick: null, last: null, won: [0, 0, 0, 0], sie: null, ...view };
  return { state: { stage, view: whole, choices, bill, deal: 12, totals, window, anew: false }, hand: hand ?? whole,
    held: { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, ...held }, settings: { pace: 'normal', twice: true }, saved: true,
    picture: { bar: 'Resi spielt mit der Gras-Sau', stake: '', line: '', large: '', largeCard: null, largeSign: null, seats: seats(), outline: false, left: null, right: null, wide: false, dot: false, ...picture }, ...rest };
}
const playing = { phase: 'play', trumps: RUF, game: GRAS, declarer: 1, stake: 2, holder: 1, promised: 1 };
const open = (...games) => games.map(game => 34 + game);
/** The third trick, when the card that led and one more lie there. */
const third = { stage: 'play', view: { ...playing, turn: 0, partner: 2, hand: cards('HO GU SU H10 H8 S9'), gap: 5, won: [1, 0, 1, 0], trick: trick('- - HK S10', 2, 2) }, choices: cards('HO GU SU H10 H8') };
const thirdSeats = (more = {}) => seats({ tag: 'Kontra', won: 1, ...more }, { tag: 'spielt' }, { tag: 'spielt mit', won: 1, card: c('HK'), led: true, takes: true }, { card: c('S10') });
const billed = { stage: 'bill', view: { ...playing, phase: 'over', hand: [], gap: 0, won: [4, 3, 1, 0], last: TRICKS[7] } };
const part = (what, value, times = 1, count = 0) => ({ what, count, value, times });
const BILL = { side: [1, 2], won: false, points: [49, 71], tricks: [4, 4], parts: [part('game', 20), part('kontra', 0, 2)], value: 40, paid: [40, -40, -40, 40], all: TRICKS };
const far = { total: '−1.340' };

export const pictures = {
  dealt: made({ stage: 'dealt', view: { said: [], turn: 1 }, picture: { bar: 'Spiel 12 · Du gibst', seats: seats({ tag: 'gibst' }, { next: true }) } }),
  others: made({ view: { turn: 2 }, picture: { bar: 'Resi spielt', seats: seats({ tag: 'gibst' }, { words: 'Ich spiele' }, { next: true }) } }),
  speak: made({ view: { turn: 0 }, choices: [32, 33], picture: { bar: 'Resi spielt', line: 'Spielst du?', seats: seats({}, { words: 'Ich spiele' }, { words: 'Weiter' }, { words: 'Weiter' }),
    left: button('pass', 'Weiter'), right: button('yes', 'Ich spiele auch', 'mindestens Wenz'), wide: true } }),
  name: made({ view: { phase: 'name', turn: 0, trumps: [] }, choices: open(1, 2, 3, 10, 11, 12, 13, 20, 21, 22), hand: { hand: MINE, gap: 6, trumps: RUF }, held: { picked: 1 },
    picture: { bar: 'Du spielst', line: 'Was spielst du?', right: button('name', 'Mit der Gras-Sau'), wide: true } }),
  'name-first': made({ view: { phase: 'name', turn: 0 }, choices: open(1, 2, 3, 10, 11, 12, 13, 20, 21, 22), picture: { bar: 'Du spielst', line: 'Was spielst du?', right: button('name', 'Was spielst du?', '', true), wide: true } }),
  'name-tout': made({ view: { phase: 'name', turn: 0 }, choices: open(3, 9, 11, 12, 13, 19, 21, 22), hand: { hand: cards('EO HO GU SU S9 H10 H8 G10'), gap: 5, trumps: SOLO }, held: { picked: 12, tout: true },
    picture: { bar: 'Du spielst, mindestens Wenz', line: 'Dir fehlt Gras', right: button('name', 'Schellen-Solo-Tout'), wide: true } }),
  named: made({ stage: 'named', view: { ...playing, phase: 'kontra', stake: 1, turn: 1 }, choices: [32, 57], window: 2100, picture: { large: 'Mit der Gras-Sau', largeCard: c('GA'),
    seats: seats({}, { tag: 'spielt', next: true, words: 'Mit der Gras-Sau' }), ...KONTRA } }),
  'named-solo': made({ stage: 'named', view: { ...playing, phase: 'kontra', stake: 1, turn: 1, declarer: 3, trumps: SOLO, hand: cards('EO HO GU SU S9 H10 H8 G10'), gap: 5, game: { kind: 'solo', suit: 3, tout: false } }, picture: { bar: 'Toni spielt Schellen-Solo',
    large: 'Schellen-Solo', largeSign: 3, seats: seats({}, { next: true }, {}, { tag: 'spielt', words: 'Schellen-Solo' }) } }),
  'named-wenz': made({ stage: 'named', view: { ...playing, phase: 'play', stake: 1, turn: 1, declarer: 0, trumps: WENZ, hand: cards('GU SU EO G10 H10 HO H8 S9'), gap: 2, game: { kind: 'wenz', suit: null, tout: false } }, picture: { bar: 'Du spielst Wenz',
    large: 'Wenz', seats: seats({ tag: 'spielst' }, { next: true }) } }),
  first: made({ stage: 'play', view: { ...playing, phase: 'kontra', stake: 1, turn: 2, trick: trick('- GO - -', 1, 1) }, choices: [32, 57], window: 1200, picture: { seats: seats({}, { tag: 'spielt', card: c('GO'), led: true, takes: true }, { next: true }), ...KONTRA } }),
  turn: made({ ...third, picture: { stake: '×2', line: 'Du bist dran', seats: thirdSeats(), outline: true, ...LAST } }),
  lifted: made({ ...third, held: { lifted: c('HO') }, picture: { stake: '×2', line: 'Nochmal tippen: Herz-Ober', seats: thirdSeats(), outline: true, ...LAST } }),
  closed: made({ ...third, held: { why: { reason: 'trump', suit: null } }, picture: { stake: '×2', line: 'Trumpf zugeben!', seats: thirdSeats(), outline: true, ...LAST } }),
  full: made({ stage: 'full', view: { ...playing, turn: 0, partner: 2, hand: cards('GU SU H10 H8 S9'), gap: 4, won: [1, 0, 1, 0], last: TRICKS[2] }, picture: { stake: '×2', line: 'Dein Stich',
    seats: seats({ tag: 'Kontra', won: 1, card: c('HO'), takes: true }, { tag: 'spielt', card: c('H9') }, { tag: 'spielt mit', won: 1, card: c('HK'), led: true }, { card: c('S10') }), ...LAST } }),
  last: made({ stage: 'play', view: { ...playing, turn: 1, partner: 2, hand: cards('GU SU H10 H8'), gap: 4, won: [2, 1, 1, 0], last: TRICKS[3] }, held: { last: true }, picture: { stake: '×2', line: 'Stich für Resi',
    seats: seats({ tag: 'Kontra', won: 2, card: c('S9'), led: true }, { tag: 'spielt', won: 1, card: c('HU'), takes: true }, { tag: 'spielt mit', won: 1, card: c('SK') }, { card: c('S8') }), left: button('back', 'Zurück') } }),
  bill: made({ ...billed, bill: BILL, held: { sheet: 'bill' }, picture: { stake: '×2', seats: seats({ tag: 'Kontra', won: 4 }, { tag: 'spielt', won: 3 }, { tag: 'spielt mit', won: 1 }) } }),
  'bill-lost': made({ ...billed, bill: { ...BILL, side: [0, 3], points: [28, 92], tricks: [2, 6], parts: [part('game', 20), part('schneider', 10), part('laufende', 30, 1, 3)], value: 60, paid: [-60, 60, 60, -60] }, held: { sheet: 'bill' },
    picture: { bar: 'Du spielst mit der Eichel-Sau', seats: seats({ tag: 'spielst', won: 2 }, { won: 3 }, { won: 3 }, { tag: 'spielt mit' }) } }),
  'bill-tout': made({ ...billed, view: { ...billed.view, trumps: WENZ, game: { kind: 'wenz', suit: null, tout: true }, declarer: 0 }, bill: { ...BILL, side: [0], won: false, points: [109, 11], tricks: [7, 1],
    parts: [part('game', 50), part('laufende', 20, 1, 2), part('tout', 0, 2)], value: 140, paid: [-420, 140, 140, 140] }, held: { sheet: 'bill' }, picture: { bar: 'Du spielst Wenz-Tout', seats: seats({ tag: 'spielst', won: 7 }, { won: 1 }) } }),
  'bill-sie': made({ ...billed, view: { ...billed.view, game: { kind: 'sie', suit: null, tout: false }, declarer: 1, won: [0, 0, 0, 0], last: null }, bill: { ...BILL, side: [1], won: true, points: [120, 0], tricks: [8, 0],
    parts: [part('game', 50), part('laufende', 80, 1, 8), part('sie', 0, 4)], value: 520, paid: [-520, 1560, -520, -520], all: [] }, held: { sheet: 'bill' }, picture: { bar: 'Resi hat einen Sie' } }),
  tricks: made({ ...billed, bill: BILL, held: { sheet: 'tricks' }, picture: { stake: '×2' } }),
  thrown: made({ stage: 'thrown', view: { dealer: 1, phase: 'over' }, picture: { bar: 'Spiel 13 · Resi gibt', large: 'Zusammengeworfen', seats: seats({ total: '−40', words: 'Weiter' }, { total: '+80', tag: 'gibt', words: 'Weiter' }, { total: '−260', words: 'Weiter' }, { total: '+220', words: 'Weiter' }) } }),
  sie: made({ stage: 'sie', view: { dealer: 3, phase: 'over', declarer: 1, game: { kind: 'sie', suit: null, tout: false }, hand: cards('HA H10 EA E9 GK G7 SA S8'), gap: 2, sie: RUF.slice(0, 8) }, picture: { bar: 'Resi hat einen Sie', large: 'Resi hat einen Sie!', seats: seats({}, {}, {}, { tag: 'gibt' }) } }),
  said: made({ ...third, held: { sheet: 'said' }, picture: { stake: '×2', line: 'Du bist dran', seats: thirdSeats(), outline: true, ...LAST } }),
  settings: made({ ...third, held: { sheet: 'settings' }, picture: { stake: '×2', line: 'Du bist dran', seats: thirdSeats(), outline: true, ...LAST } }),
  'settings-update': made({ ...third, held: { sheet: 'settings', waits: true }, saved: false, picture: { stake: '×2', line: 'Du bist dran', seats: thirdSeats(), outline: true, dot: true, ...LAST } }),
  'longest-say': made({ view: { turn: 0 }, choices: [32, 33], picture: { bar: 'Resi spielt, mindestens Solo-Tout', stake: '×16', line: 'Neu gegeben, der Stand bleibt', dot: true,
    seats: seats({ words: 'Ich hätte einen Wenz-Tout', ...far }, { words: 'Ich hätte einen Wenz-Tout', next: true, tag: 'spielt mit', won: 8, ...far }, { words: 'Ich spiele selbst', tag: 'spielt mit', won: 8, ...far }, { words: 'Mit der Schellen-Sau', tag: 'spielt mit', won: 8, ...far }),
    left: button('pass', 'Weiter'), right: button('yes', 'Ich spiele selbst', 'mindestens Wenz-Tout'), wide: true } }),
  'longest-have': made({ view: { turn: 0 }, choices: [32, 33], picture: { bar: 'Du spielst, mindestens Solo-Tout', stake: '×16', line: 'Die Schellen-Sau ist gesucht!',
    left: button('pass', 'Weiter'), right: button('yes', 'Ich hätte einen Wenz-Tout'), wide: true } }),
  'longest-play': made({ ...third, held: { lifted: c('HO') }, picture: { bar: 'Toni spielt mit der Schellen-Sau', stake: '×16', line: 'Nochmal tippen: Schellen-König',
    seats: [seat('Du', '−1.340', { tag: 'spielst', won: 8 }), ...[1, 2, 3].map(place => seat(['', 'Resi', 'Sepp', 'Toni'][place], '−1.340', { tag: 'spielt mit', won: 8, card: c(['', 'S10', 'HK', 'E10'][place]), led: place === 1, takes: place === 1 }))],
    outline: true, ...LAST, right: button('hint', 'Tipp') } }),
  'longest-bill': made({ ...billed, view: { ...billed.view, trumps: SOLO, game: { kind: 'solo', suit: 3, tout: false }, declarer: 0 }, totals: [-1340, -1340, -1340, -1340], bill: { ...BILL, side: [0], won: true, points: [120, 0], tricks: [8, 0],
    parts: [part('game', 50), part('schwarz', 20), part('laufende', 40, 1, 14), part('re', 0, 4)], value: 440, paid: [1320, -440, -440, -440] }, held: { sheet: 'bill' }, picture: { bar: 'Du spielst Schellen-Solo', stake: '×4' } }),
  'longest-said': made({ ...third, view: { ...third.view, said: [[1, 'spiele', 1], [2, 'auch', 4], [1, 'selbst', 4], [2, 'haette', 5], [1, 'selbst', 5], [2, 'haette', 8], [1, 'selbst', 8], [2, 'weiter'], [3, 'weiter'], [0, 'weiter'],
    [1, 'game', 9, { kind: 'solo', suit: 3, tout: true }], [0, 'kontra'], [1, 're']].map(([place, word, level = 0, game = null]) => ({ place, word, class: level, game })) }, held: { sheet: 'said' }, picture: { bar: 'Resi spielt Schellen-Solo-Tout', stake: '×4', seats: thirdSeats() } }),
  elsewhere: made({ ...third, picture: { stake: '×2', seats: thirdSeats() }, notice: { words: 'Das Spiel läuft in einem anderen Fenster.', button: 'Hier weiterspielen' } }),
};
