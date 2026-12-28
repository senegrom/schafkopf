import assert from 'node:assert/strict';
import test from 'node:test';
import { ERRS, LONG, LOST, THIN, THROWN, TWELVE } from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { card, cards } from './fixtures/cards.js';

// What is drawn of a review, where the gallery has no picture for it. The deals are those of the gallery.
const [NO, YES, NAME, KONTRA] = [32, 33, 34, 57], READY = { state: 'ready', part: 1 };
const inTrick = nth => ({ steps }) => steps.findIndex(({ trick }) => trick === nth - 1), at = kind => ({ steps }) => steps.findIndex(step => step.kind === kind);
/** The review of a deal at one of its steps, with something else known of that or of all. */
function look(deal, where, { asked = null, network = READY, known = {}, all = {}, ...more } = {}) {
  const on = where(deal), steps = deal.steps.map((step, nth) => ({ ...step, ...all, ...(nth === on && known) }));
  return pastOf({ ...deal, on, steps, ...more }, asked, network);
}
const flagsOf = picture => picture.hand.filter(({ flag }) => flag).map(({ card, flag }) => [card, flag.kind, flag.words, flag.spoken]);
const says = picture => picture.says.map(({ about, words }) => `${about} ${words}`.trim().replaceAll('\u00a0', ' '));
const ki = (move, ...parts) => ({ move, shares: parts.map(([one, part]) => ({ move: one, part })), by: 'ki', alone: parts[0][0] });

test('all four hands lie open as they lay just before your card, each card once, with those of the trick apart', () => {
  for (const [name, deal] of Object.entries({ ERRS, LONG, LOST, THROWN, TWELVE })) deal.steps.forEach((step, nth) => {
    const { others, hand } = look(deal, () => nth), trick = step.after ?? step.view.trick, lying = trick?.cards ?? [null, null, null, null];
    assert.deepEqual(hand.map(own => own.card), step.view.hand, name);
    for (const { place, lies, hand } of others) assert.deepEqual([lies, [...hand, lies].filter(one => one !== null).toSorted()], [lying[place], [...new Set([...step.hands[place], lying[place]])].filter(one => one !== null).toSorted()], `${name}, step ${nth}, place ${place}`);
    // Whoever is still to play has his card in his hand, as far as you could know then.
    assert.equal(new Set([...hand.map(own => own.card), ...others.flatMap(({ lies, hand }) => [lies, ...hand])].filter(one => one !== null)).size, step.hands.flat().length + (step.view.trick?.cards.filter(one => one !== null).length ?? 0), name);
  });
});

test('of the trick one sees who led, who took it, and whose card came only after yours', () => {
  const marks = ({ others }) => others.map(({ name, led, takes, later }) => [name, led, takes, later]);
  assert.deepEqual(marks(look(TWELVE, inTrick(2))), [['Resi', false, false, true], ['Sepp', false, true, true], ['Toni', false, false, true]], 'you led');
  assert.deepEqual(marks(look(TWELVE, inTrick(3))), [['Resi', false, false, true], ['Sepp', true, false, false], ['Toni', false, false, false]], 'you took it yourself');
  assert.deepEqual(marks(look(TWELVE, inTrick(5))), [['Resi', true, true, false], ['Sepp', false, false, false], ['Toni', false, false, false]], 'you were the last');
  assert.deepEqual(marks(look(TWELVE, at('kontra'))), [['Resi', false, false, false], ['Sepp', false, false, false], ['Toni', false, false, false]]);
});

test('where Re is asked for once more the first card lies on the table already', () => {
  const [before, after] = LONG.steps.flatMap(({ kind }, nth) => (kind === 're' ? [look(LONG, () => nth).others[0]] : [])), G8 = card('G8');
  assert.deepEqual([before.lies, before.hand.length, before.hand.includes(G8)], [null, 8, true]);
  assert.deepEqual([after.lies, after.led, after.takes, after.later, after.hand], [G8, true, false, false, before.hand.filter(one => one !== G8)]);
});

test('what somebody was in the deal is told at every step, and trumps and plain suits lie apart in every hand', () => {
  const [say, card] = [look(TWELVE, at('say')), look(TWELVE, inTrick(2))];
  for (const { others } of [say, card]) assert.deepEqual(others.map(({ tag }) => tag), ['spielt', 'spielt mit', '']);
  assert.deepEqual(look(THROWN, at('say')).others.map(({ tag }) => tag), ['gibt', '', '']);
  assert.deepEqual([say, card].map(({ others }) => others.map(({ gap }) => gap)), [[5, 2, 1], [4, 1, 0]], 'before there is a game as in a Rufspiel');
  assert.deepEqual([say.trumps, card.trumps.length, say.gap, card.gap], [[], 14, 6, 5]);
});

test('the KI\'s choice has a light flag, every other move that it thinks of a dark one, and where the engine has decided there are no numbers', () => {
  const [GU, SU, H10] = cards('GU SU H10');
  assert.deepEqual(flagsOf(look(TWELVE, inTrick(3))), [[GU, 'tip', '57 %', 'KI, 57 Prozent'], [SU, 'share', '7 %', '7 Prozent'], [H10, 'share', '35 %', '35 Prozent']]);
  const advice = { ...TWELVE.steps[inTrick(3)(TWELVE)].advice, move: SU, by: 'counted' };
  assert.deepEqual(flagsOf(look(TWELVE, inTrick(3), { known: { advice } })), [[SU, 'tip', 'KI', 'KI']]);
  assert.deepEqual([flagsOf(look(ERRS, inTrick(4))), look(ERRS, at('name')).answers.map(({ flag }) => flag)], [[], [null]], 'and none where it errs too often');
});

test('of a card that you ask about everything is said as if it had been played, and the one that was stays lifted', () => {
  const [HO, GU, SU, S9] = cards('HO GU SU S9'), marked = asked => look(TWELVE, inTrick(3), { asked }).hand.map(({ card, open, closed, played, asked }) => [card, [open && 'open', closed && 'closed', played && 'played', asked && 'asked'].filter(Boolean).join(' ')]);
  assert.deepEqual(marked(null), [[HO, 'open played asked'], [GU, 'open'], [SU, 'open'], [card('H10'), 'open'], [card('H8'), 'open'], [S9, 'closed']]);
  assert.deepEqual(marked(SU).filter(([, marks]) => / /.test(marks)), [[HO, 'open played'], [SU, 'open asked']]);
  assert.deepEqual(marked(S9), marked(null), 'a card that could not go cannot be asked about');
  // About the KI's own card there is nothing to be set beside it but the best of all.
  assert.deepEqual(says(look(TWELVE, inTrick(3), { asked: GU })), ['Gras-Unter: Resi kann drüber.', 'Die KI hätte Gras-Unter gespielt.', 'Mit offenen Karten waren 69 Augen drin, so sind es 66: gewonnen so oder so.']);
  // Whoever played like the KI hears what it would have played as soon as he asks about another.
  assert.deepEqual(says(look(TWELVE, inTrick(1), { asked: card('H8') })).slice(-2), ['Die KI hätte Eichel-Ober gespielt.', 'Mit offenen Karten 60 statt 67 Augen, gewonnen so oder so.']);
  assert.deepEqual(says(look(ERRS, inTrick(4), { asked: card('EO') })).slice(-2), ['Da irrt die KI zu oft.', 'Mit offenen Karten waren 71 Augen drin, so sind es 63: gewonnen so oder so.']);
});

test('of two answers both stand there, and of many games at most four: yours, the KI\'s, and those that it is most for', () => {
  const told = picture => picture.answers.map(({ words, short, suit, said, flag }) => [words, short, suit, said, flag?.words ?? null]);
  assert.deepEqual(told(look(THROWN, at('say'))), [['Weiter', 'Weiter', null, true, null], ['Ich spiele', 'Ich spiele', null, false, '99 %']]);
  assert.deepEqual(told(look(THIN, at('say'))), [['Weiter', 'Weiter', null, true, 'KI'], ['Ich spiele', 'Ich spiele', null, false, null]]);
  assert.deepEqual(told(look(LONG, at('tout'))).map(([words]) => words), ['Nein', 'Tout']);
  const named = (move, ...parts) => told(look(LOST, at('name'), { known: { move, advice: ki(NAME + parts[0][0], ...parts.map(([game, part]) => [NAME + game, part])) } }));
  const [SCHELLEN, WENZ, EICHEL_SOLO, SCHELLEN_SOLO, TOUT] = [2, 3, 9, 12, 22];
  assert.deepEqual(named(NAME + SCHELLEN, [SCHELLEN_SOLO, .5], [WENZ, .2], [EICHEL_SOLO, .15], [TOUT, .14], [SCHELLEN, .01]), [
    ['Mit der Schellen-Sau', 'Sau', 3, true, '1 %'], ['Wenz', 'Wenz', null, false, '20 %'], ['Eichel-Solo', 'Solo', 0, false, '15 %'], ['Schellen-Solo', 'Solo', 3, false, '50 %']], 'in the order of the panel');
  assert.deepEqual(named(NAME + SCHELLEN_SOLO, [SCHELLEN_SOLO, .995], [WENZ, .004], [SCHELLEN, .001]), [['Schellen-Solo', 'Solo', 3, true, '99 %']]);
  assert.deepEqual(told(look(LOST, at('name'), { known: { like: null, advice: null, game: null } })), [['Schellen-Solo', 'Solo', 3, true, null]], 'without the KI yours alone');
  // Whoever has said yes against its advice sees the game that it would have named then, but no numbers, for it never had to choose.
  const advice = { ...ki(NAME + TOUT, [NAME + TOUT, .6], [NAME + WENZ, .3], [NAME + SCHELLEN_SOLO, .1]), move: NAME + WENZ, by: 'passed' }, passed = look(LOST, at('name'), { known: { like: 'other', advice } });
  assert.deepEqual(told(passed), [['Wenz', 'Wenz', null, false, 'KI'], ['Schellen-Solo', 'Solo', 3, true, null]]);
  assert.equal(says(passed)[1], 'Die KI hätte „Weiter“ gesagt, sonst „Wenz“.');
  assert.deepEqual(look(TWELVE, inTrick(2)).answers, []);
});

test('where the KI would have played and you did not, it says with what, but no Sau where it errs too often in that', () => {
  const said = known => says(look(THROWN, at('say'), { known }))[1];
  assert.equal(said({}), 'Die KI war klar für „Ich spiele“. Am liebsten mit der Gras-Sau.');
  assert.equal(said({ hidesSau: true }), 'Die KI war klar für „Ich spiele“. Am liebsten ein Rufspiel.');
  assert.equal(said({ move: YES, like: 'same' }), 'Wie die KI.');
  assert.equal(said({ move: YES, like: 'other', advice: ki(NO, [NO, .7], [YES, .3]) }), 'Die KI hätte „Weiter“ gesagt.');
});

test('the KI is brought by a button only while an answer is missing, and that says how much has to be loaded', () => {
  const nothing = { like: null, advice: null, game: null }, button = (network, all = nothing) => look(TWELVE, inTrick(2), { network, all }).loads;
  assert.deepEqual([{ state: 'off', part: 0, size: 8 }, { state: 'off', part: 0, size: 0 }, { state: 'off', part: 0 }, { state: 'failed', part: 0 }, { state: 'loading', part: .4, size: 8 }, READY].map(network => button(network)),
    ['KI laden, 8\u00a0MB', '', '', 'Nochmal versuchen', '', '']);
  assert.deepEqual([button({ state: 'off', part: 0, size: 8 }, {}), button({ state: 'failed', part: 0 }, {})], ['', ''], 'what was found earlier is there without it');
  const line = (network, asking) => look(TWELVE, inTrick(2), { network, all: { ...nothing, asking } }).says.slice(-2)[0];
  assert.deepEqual([line({ state: 'loading', part: .419 }, true), line(READY, true), line(READY, false)].map(({ words, known }) => [words, known]), [['Lädt noch: 41 %', false], ['KI …', false], ['Ohne KI: nur die offenen Karten', true]]);
});

test('until it is known where to begin nothing but the deal is drawn, for the strip may still become shorter', () => {
  const { title, played, stake, count, columns, at: place, others, hand, answers, says: said } = look(TWELVE, () => null);
  assert.deepEqual([title, played, stake, count], ['Rückblick, Spiel 12', 'Resi spielt mit der Gras-Sau', '×2', 'Spiel 12 · 5 von 8 wie die KI']);
  assert.deepEqual([columns, place, others, hand, answers, said], [[], -1, [], [], [], []]);
});

test('the strip leaves out what nobody gets wrong, but never the step on show, and has a line under the cards alone', () => {
  const steps = picture => picture.columns.map(({ step }) => step), first = at('say')(TWELVE);
  assert.deepEqual([TWELVE.steps[first].counts, steps(look(TWELVE, inTrick(2)))], [false, [1, 2, 3, 4, 5, 6, 7, 8]]);
  assert.deepEqual([steps(look(TWELVE, at('say'))), look(TWELVE, at('say')).at, look(TWELVE, inTrick(2)).at], [[0, 1, 2, 3, 4, 5, 6, 7, 8], 0, 2]);
  const won = picture => picture.columns.map(({ words, won }) => [words || 'word', won?.join('|') ?? null]);
  assert.deepEqual(won(look(LOST, inTrick(3))), [['word', null], ['word', null], ['1.', 'true|true'], ['2.', 'true|false'], ['3.', 'true|false'], ['4.', 'false|false'], ['5.', 'false|false'], ['7.', 'false|false']]);
  assert.deepEqual(won(look(TWELVE, inTrick(2), { all: { reached: null, counting: true } })).slice(0, 2), [['×2', null], ['1.', '|']], 'and nothing is said before it was counted');
  assert.equal(look(LONG, at('re')).columns.filter(({ words }) => words === '×4').length, 2);
});

test('Kontra and Re have the words of their question', () => {
  assert.deepEqual([look(TWELVE, at('kontra')), look(LONG, at('re'))].map(({ answers, spoken }) => [answers.map(({ words, said }) => `${words}${said ? '*' : ''}`), spoken]), [
    [['Nein', 'Kontra*'], 'Kontra? Kontra, wie die KI, 1 von 8'], [['Nein*', 'Re'], 'Re? Nein, die KI klar anders, 3 von 11']]);
  assert.ok(TWELVE.steps[at('kontra')(TWELVE)].open.includes(KONTRA));
});
