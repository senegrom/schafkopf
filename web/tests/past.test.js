import assert from 'node:assert/strict';
import test from 'node:test';
import { AGREED, EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, THROWN, TOUT, TWELVE } from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { card, cards } from './fixtures/cards.js';

// What is drawn of a review, where the gallery has no picture for it. The deals are those of the gallery.
const [NO, YES, NAME, KONTRA] = [32, 33, 34, 57], READY = { state: 'ready', part: 1 };
const inTrick = nth => ({ steps }) => steps.findIndex(({ trick }) => trick === nth - 1), at = kind => ({ steps }) => steps.findIndex(step => step.kind === kind), again = ({ steps }) => steps.findIndex(({ view }) => view.repeats);
/** The review of a deal at one of its steps, with something else known of that or of all. */
function look(deal, where, { asked = null, status = READY, known = {}, all = {}, ...more } = {}) {
  const on = where(deal), steps = deal.steps.map((step, nth) => ({ ...step, ...all, ...(nth === on && known) }));
  return pastOf({ ...deal, on, steps, ...more }, asked, status);
}
const flagsOf = picture => picture.hand.filter(({ flag }) => flag).map(({ card, flag }) => [card, flag.kind, flag.words, flag.spoken]);
const says = picture => picture.says.map(({ about, words }) => `${about} ${words}`.trim().replaceAll('\u00a0', ' '));
const ki = (move, ...parts) => ({ move, shares: parts.map(([one, part]) => ({ move: one, part })), by: 'ki', alone: parts[0][0] });

test('all four hands lie open as they lay just before your card, each card once, with those of the trick apart, and until a trick is whole there are 32 cards', () => {
  for (const [name, deal] of Object.entries({ EARLIER, LED, LONG, LOST, NEITHER, RECKONED, THROWN, TWELVE })) deal.steps.forEach((step, nth) => {
    const { others, hand } = look(deal, () => nth), trick = step.after ?? step.view.trick, lying = trick?.cards ?? [null, null, null, null];
    assert.deepEqual(hand.filter(({ lies }) => !lies).map(own => own.card), step.view.hand, name);
    for (const { place, lies, hand } of others) assert.deepEqual([lies, [...hand, lies].filter(one => one !== null).toSorted()], [lying[place], [...new Set([...step.hands[place], lying[place]])].filter(one => one !== null).toSorted()], `${name}, step ${nth}, place ${place}`);
    // Whoever is still to play has his card in his hand, as far as you could know then.
    const there = [...hand.map(own => own.card), ...others.flatMap(({ lies, hand }) => [lies, ...hand])].filter(one => one !== null);
    assert.deepEqual([new Set(there).size, there.length], Array(2).fill(32 - 4 * step.view.won.reduce((sum, won) => sum + won, 0)), `${name}, step ${nth}`);
  });
});

test('as you are asked for Re after your own lead, that card lies in its place among yours, marked as the one that led, and is told of as one of them', () => {
  const before = look(LED, inTrick(1)), { hand, gap, answers } = look(LED, again), GO = card('GO');
  assert.deepEqual([hand.map(({ card }) => card), gap], [before.hand.map(({ card }) => card), before.gap], 'the hand that you led from');
  assert.deepEqual(hand.filter(({ lies }) => lies), [{ card: GO, open: false, closed: false, played: false, lies: true, asked: false, flag: null }]);
  assert.ok(answers.length === 2 && !before.hand.some(({ lies }) => lies));
  assert.match(says(look(LED, again))[0], /^Dein Blatt: 5 Trümpfe, davon 1 Ober/);
  // Where somebody else has led, it is his.
  assert.ok(!look(EARLIER, again).hand.some(({ lies }) => lies));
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

test('the KI\'s choice has a light flag, every other move that it thinks of a dark one, and where a card was counted out there are no numbers', () => {
  const [HO, GU, SU] = cards('HO GU SU');
  assert.deepEqual(flagsOf(look(TWELVE, inTrick(3))), [[HO, 'share', '33 %', '33 Prozent'], [GU, 'share', '28 %', '28 Prozent'], [SU, 'tip', '39 %', 'KI, 39 Prozent']]);
  assert.deepEqual(flagsOf(look(RECKONED, inTrick(6))), [[card('EU'), 'tip', 'KI', 'KI']]);
  assert.deepEqual(look(SAVED, at('name')).answers.map(({ words, flag }) => [words, flag]), [['Wenz', null]], 'and no flag at all where it has nothing to say');
});

test('of a card that you ask about everything is said as if it had been played, and the one that was stays lifted', () => {
  const [HO, SU, S9] = cards('HO SU S9'), marked = asked => look(TWELVE, inTrick(3), { asked }).hand.map(({ card, open, closed, played, asked }) => [card, [open && 'open', closed && 'closed', played && 'played', asked && 'asked'].filter(Boolean).join(' ')]);
  assert.deepEqual(marked(null), [[HO, 'open played asked'], [card('GU'), 'open'], [SU, 'open'], [card('H10'), 'open'], [card('H8'), 'open'], [S9, 'closed']]);
  assert.deepEqual(marked(SU).filter(([, marks]) => / /.test(marks)), [[HO, 'open played'], [SU, 'open asked']]);
  assert.deepEqual(marked(S9), marked(null), 'a card that could not go cannot be asked about');
  // About the KI's own card there is nothing to be set beside it but the best of all.
  assert.deepEqual(says(look(TWELVE, inTrick(3), { asked: SU })), ['Schellen-Unter: sticht, Resi kommt noch.', 'Die KI hätte Schellen-Unter gespielt.', 'Mit offenen Karten brächte Herz-Ober 69 statt 66 Augen: gewonnen so oder so.']);
  // Whoever played like the KI hears what it would have played as soon as he asks about another.
  assert.deepEqual(says(look(TWELVE, inTrick(1), { asked: card('H8') })).slice(-2), ['Die KI hätte Eichel-Ober gespielt. Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr.', 'Mit offenen Karten wären es 60 statt 67 Augen: gewonnen so oder so.']);
  assert.deepEqual(says(look(RECKONED, inTrick(5), { asked: card('EU') })).slice(-2), ['Die KI hat durchgerechnet: Eichel-Ober.', 'Mit offenen Karten wären es 63 statt 71 Augen: gewonnen so oder so.']);
});

test('a card that makes no difference beside the KI\'s counts as its own, whether you played it or only ask about it', () => {
  const [GO, SO, HA] = cards('GO SO HA'), first = asked => says(look(TOUT, inTrick(1), { asked }));
  assert.deepEqual([null, GO, SO].map(asked => first(asked)[1]), ['Wie die KI: Schellen-Ober wäre hier dasselbe.', 'Wie die KI: Schellen-Ober wäre hier dasselbe.', 'Die KI hätte Schellen-Ober gespielt.'].map(words => `${words} Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.`));
  assert.deepEqual(first(HA), ['Herz-Sau: 4 höhere draußen.', 'Schellen-Ober: kein Gegner kann drüber.', 'Die KI hätte Schellen-Ober gespielt. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.', 'Mit offenen Karten hätte diese Karte das Spiel gekostet.']);
  assert.equal(look(TOUT, inTrick(1)).columns.find(({ words }) => words === '1.').mark, 'same');
});

test('where your card and the KI\'s would both have lost the deal, the one that would not is named, the first of several in your hand', () => {
  assert.equal(says(look(NEITHER, inTrick(3))).at(-1), 'Mit offenen Karten wäre es mit beiden verloren: 59 Augen. Gewonnen hätte Gras-König: 75.');
  assert.equal(says(look(NEITHER, inTrick(3), { asked: card('GK') })).at(-1), 'Mit offenen Karten hätte diese Karte das Spiel gerettet: 75 statt 59 Augen.');
  // Without the KI it stands beside the best alone.
  const alone = { like: null, advice: null, game: null };
  assert.equal(says(look(NEITHER, inTrick(3), { known: alone })).at(-1), 'Mit offenen Karten hätte deine Karte das Spiel gekostet: Gras-König brächte 75 statt 59 Augen.');
});

test('the KI has no mark where it is no measure, and that step is none of those by which is told how often you did as it did', () => {
  for (const [deal, where, like] of [[SAVED, at('name'), 'passed'], [TOUT, at('name'), 'tout']]) {
    const { columns, at: place, count } = look(deal, where), judged = deal.steps.filter(({ like }) => ['same', 'other', 'far'].includes(like));
    assert.deepEqual([deal.steps[where(deal)].like, columns[place].mark], [like, null]);
    assert.ok(count.endsWith(`· ${judged.filter(({ like }) => like === 'same').length} von ${judged.length} wie die KI`), `${like}: ${count}`);
  }
  // Of the Tout there is one thing more to be said, once its first card is counted out.
  const tout = all => look(TOUT, at('name'), { all }).says.slice(2).map(({ words, known }) => [words, known]);
  assert.deepEqual([tout({}), tout({ reached: null, counting: true }), tout({ reached: null })], [[['Mit offenen Karten wäre er gewonnen.', true]], [['Mit offenen Karten …', false]], []]);
  // A "Weiter" that goes without saying may still stand in the strip.
  const stays = look(TWELVE, inTrick(2), { all: { counts: true } });
  assert.deepEqual([stays.columns.length, stays.count], [9, look(TWELVE, inTrick(2)).count]);
});

test('of two answers both stand there, and of many games at most four: yours, the KI\'s, and those that it is most for', () => {
  const told = picture => picture.answers.map(({ words, short, suit, said, flag }) => [words, short, suit, said, flag?.words ?? null]);
  assert.deepEqual(told(look(THROWN, at('say'))), [['Weiter', 'Weiter', null, true, null], ['Ich spiele', 'Ich spiele', null, false, '99 %']]);
  assert.deepEqual(told(look(AGREED, at('say'))), [['Weiter', 'Weiter', null, true, '99 %'], ['Ich spiele', 'Ich spiele', null, false, null]]);
  assert.deepEqual(told(look(LONG, at('tout'))).map(([words]) => words), ['Nein', 'Tout']);
  const named = (move, ...parts) => told(look(LOST, at('name'), { known: { move, advice: ki(NAME + parts[0][0], ...parts.map(([game, part]) => [NAME + game, part])) } }));
  const [SCHELLEN, WENZ, EICHEL_SOLO, SCHELLEN_SOLO, TOUT] = [2, 3, 9, 12, 22];
  assert.deepEqual(named(NAME + SCHELLEN, [SCHELLEN_SOLO, .5], [WENZ, .2], [EICHEL_SOLO, .15], [TOUT, .14], [SCHELLEN, .01]), [
    ['Mit der Schellen-Sau', 'Sau', 3, true, '1 %'], ['Wenz', 'Wenz', null, false, '20 %'], ['Eichel-Solo', 'Solo', 0, false, '15 %'], ['Schellen-Solo', 'Solo', 3, false, '50 %']], 'in the order of the panel');
  assert.deepEqual(named(NAME + SCHELLEN_SOLO, [SCHELLEN_SOLO, .995], [WENZ, .004], [SCHELLEN, .001]), [['Schellen-Solo', 'Solo', 3, true, '99 %']]);
  assert.deepEqual(told(look(LOST, at('name'), { known: { like: null, advice: null, game: null } })), [['Schellen-Solo', 'Solo', 3, true, null]], 'without the KI yours alone');
  assert.equal(says(look(SAVED, at('name')))[1], 'Die KI hätte „Weiter“ gesagt und nennt darum kein Spiel.');
  assert.deepEqual(look(TWELVE, inTrick(2)).answers, []);
});

test('where the KI would have played and you did not, it says with what', () => {
  const said = known => says(look(THROWN, at('say'), { known }))[1];
  assert.equal(said({}), 'Die KI war klar für „Ich spiele“. Am liebsten mit der Gras-Sau. Warum: Das ist Trumpf genug für ein Rufspiel.');
  assert.equal(said({ move: YES, like: 'same' }), 'Wie die KI. Warum: Das ist Trumpf genug für ein Rufspiel.');
  assert.equal(said({ reason: null }), 'Die KI war klar für „Ich spiele“. Am liebsten mit der Gras-Sau.', 'where no rule of thumb says it there is no such sentence');
  assert.equal(said({ move: YES, like: 'other', advice: ki(NO, [NO, .7], [YES, .3]), reason: null }), 'Die KI hätte „Weiter“ gesagt.');
});

test('the KI is brought by a button in place of what it would say, only where that is missing; the button says what has to be loaded, and calls it off while that comes as you wished', () => {
  const nothing = { like: null, advice: null, game: null }, OFFER = { state: 'off', part: 0, size: 53_441_371 };
  const line = (status, all = nothing) => { const { words, known, press } = look(TWELVE, inTrick(2), { status, all }).says.at(-2); return [words, known, press && `${press.does}: ${press.words}`]; };
  assert.deepEqual([OFFER, { state: 'off', part: 0 }, { state: 'failed', part: 0 }, READY].map(status => line(status)), [['', true, 'bring: KI laden, 53\u00a0MB'], ['Ohne KI.', true, null], ['Ohne KI.', true, 'bring: Nochmal versuchen'], ['Ohne KI.', true, null]]);
  const loading = more => line({ state: 'loading', part: .419, ...more }, { ...nothing, asking: true });
  assert.deepEqual([loading(), loading({ isAsked: true }), loading({ part: 1, isAsked: true }), line(READY, { ...nothing, asking: true })],
    [['Lädt noch: 41\u00a0%', false, null], ['Lädt noch: 41\u00a0%', false, 'stop: Abbrechen'], ['KI …', false, 'stop: Abbrechen'], ['KI …', false, null]]);
  for (const status of [OFFER, { state: 'failed', part: 0 }]) assert.deepEqual(line(status, {}), ['Die KI war klar für Herz-Acht.', true, null], 'what was found earlier is there without it');
});

test('until it is known where to begin nothing but the deal is drawn, for the strip may still become shorter', () => {
  const { title, played, stake, count, columns, at: place, others, hand, answers, says: said } = look(TWELVE, () => null);
  assert.deepEqual([title, played, stake, count], ['Rückblick, Spiel 12', 'Resi spielt mit der Gras-Sau', '×2', 'Spiel 12 · gewonnen mit 71 · 5 von 8 wie die KI']);
  assert.deepEqual([columns, place, others, hand, answers, said], [[], -1, [], [], [], []]);
});

test('the strip leaves out what nobody gets wrong, but never the step on show, and has a line under the cards alone', () => {
  const steps = picture => picture.columns.map(({ step }) => step), first = at('say')(TWELVE);
  assert.deepEqual([TWELVE.steps[first].counts, steps(look(TWELVE, inTrick(2)))], [false, [1, 2, 3, 4, 5, 6, 7, 8]]);
  assert.deepEqual([steps(look(TWELVE, at('say'))), look(TWELVE, at('say')).at, look(TWELVE, inTrick(2)).at], [[0, 1, 2, 3, 4, 5, 6, 7, 8], 0, 2]);
  const won = picture => picture.columns.map(({ words, won }) => [words || 'word', won?.join('|') ?? null]);
  assert.deepEqual(won(look(LOST, inTrick(3))), [['word', null], ['word', null], ['1.', 'true|true'], ['2.', 'true|false'], ['3.', 'true|false'], ['4.', 'false|false'], ['5.', 'false|false'], ['7.', 'false|false']]);
  assert.deepEqual(won(look(TWELVE, inTrick(2), { all: { reached: null, counting: true } })).slice(0, 2), [['×2', null], ['1.', '|']], 'and nothing is said before it was counted');
  assert.deepEqual(look(LONG, at('re')).columns.filter(({ words }) => words.includes('×')).map(({ words }) => words), ['×4', '1.×4'], 'asked twice, before the lead and as the first card lay');
});

test('of a word one sees the question to which it was the answer, as it stood at the table', () => {
  const asked = [[TWELVE, at('kontra')], [LONG, at('re')], [LONG, again], [EARLIER, again], [LONG, at('tout')], [LONG, at('name')], [LONG, at('say')]].map(([deal, where]) => look(deal, where));
  assert.deepEqual(asked.map(({ had, took }) => [had, took]), ['Kontra?', 'Re?', 'Doch Re?', 'Doch Kontra?', 'Doch Tout?', 'Was spielst du?', 'Spielst du?'].map(question => [question, '']));
  assert.deepEqual(asked.slice(0, 2).map(({ answers, spoken }) => [answers.map(({ words, said }) => `${words}${said ? '*' : ''}`), spoken]), [
    [['Nein', 'Kontra*'], 'Kontra? Kontra, wie die KI, 1 von 8'], [['Nein*', 'Re'], 'Re? Nein, die KI klar anders, 3 von 11']]);
  assert.ok(TWELVE.steps[at('kontra')(TWELVE)].open.includes(KONTRA));
});
