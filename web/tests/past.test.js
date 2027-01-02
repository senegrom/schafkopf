import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { AGREED, EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, THROWN, TOUT, TWELVE } from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { asTheKi, column, costMark, endedWith, gaveAway } from '../src/lib/words.de.js';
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
  assert.deepEqual(says(look(RECKONED, inTrick(5), { asked: card('EU') })).slice(-2), ['Die KI hat durchgerechnet: Eichel-Ober. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären es 63 statt 71 Augen: gewonnen so oder so.']);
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
    const { columns, at: place, count } = look(deal, where, { all: { costs: null } }), judged = deal.steps.filter(({ like }) => ['same', 'other', 'far'].includes(like));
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
  for (const status of [OFFER, { state: 'failed', part: 0 }]) assert.deepEqual(line(status, {}), ['Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied.', true, null], 'what was found earlier is there without it');
});

test('until it is known where to begin nothing but the deal is drawn, for the strip may still become shorter', () => {
  const { title, played, stake, count, columns, at: place, others, hand, answers, says: said } = look(TWELVE, () => null);
  assert.deepEqual([title, played, stake, count], ['Rückblick, Spiel 12', 'Resi spielt mit der Gras-Sau', '×2', 'Spiel 12 · gewonnen mit 71 · 6\u00a0Punkte verschenkt']);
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

// ---- What a card has cost.

const line = (picture, nth = -2) => picture.says.at(nth).words.replaceAll('\u00a0', ' '), sumOf = picture => picture.count.replaceAll('\u00a0', ' ').split(' · ').slice(picture.ended.split(' · ').length).join();
test('behind what the KI would have done stands how much more its card brings than yours or another one that you ask about, and in the strip and the line on top what yours have cost', () => {
  const fourth = more => look(TWELVE, inTrick(4), more), [S9, H8, H10, GU] = cards('S9 H8 H10 GU');
  assert.deepEqual([null, S9, H10, GU, H8].map(asked => line(fourth({ asked }))), ['6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich.', '6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich.', '18 Punkte mehr: besser in 2 von 10 Verteilungen, sonst gleich.', 'kaum ein Unterschied.', null].map(words => (words ? `Im Schnitt ${words}` : '')).map(words => `Die KI hätte Herz-Acht gespielt. ${words}`.trim()), 'always beside the card of the KI');
  const { columns, spoken } = fourth();
  assert.deepEqual([columns.map(({ mark, less }) => less ?? mark), spoken], [['same', 'same', 'other', 'other', 6, 'same', 'same', 'same'], '4. Stich, Schellen-Neun, im Schnitt 6\u00a0Punkte weniger, zu gewinnen vorher und nachher, 5 von 8']);
  // Where you played as the KI would have, or a card that is as good as the same, there is no such thing for yours, but for any other.
  assert.deepEqual([null, H10].map(asked => line(look(TWELVE, inTrick(5), { asked }))).map(words => /Im Schnitt/.test(words)), [false, true]);
  const second = look(TOUT, inTrick(5));
  assert.deepEqual([line(second).startsWith('Wie die KI'), line(look(TOUT, inTrick(5), { asked: card('SO') }))].map(words => /Im Schnitt/.test(words)), [false, false]);
});

test('nothing of it is said of a word, of the first trick, and where it was not counted, and how sure the KI was of its card only there where nothing else is known', () => {
  let told = 0;
  for (const deal of [EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, TOUT, TWELVE]) for (const [nth, { trick, open, kind }] of deal.steps.entries()) {
    const about = known => (kind === 'card' ? open : [null]).map(asked => JSON.stringify(look(deal, () => nth, { asked, known }).says));
    if (!trick) assert.ok(!about({}).some(words => /Im Schnitt/.test(words)), `${deal.kept.deal}, step ${nth}`);
    else assert.ok(!about({}).some(words => /war klar/.test(words)) && !about({ costs: null }).some(words => /Im Schnitt|war klar/.test(words)), `${deal.kept.deal}, step ${nth}`);
    told += about({}).filter(words => /Im Schnitt/.test(words)).length;
  }
  assert.ok(told > 100, `${told} cards`);
  assert.equal(line(look(LED, inTrick(1))), 'Die KI war klar für Herz-König.');
});

test('as long as it is being counted the sentence about the KI has begun, with the room for the most that it may say, and is not known yet; and where there is nothing to be counted for it, it is there', () => {
  const weighing = { like: 'other', costs: null, often: null, weighing: true, room: 'costs' }, reason = { rule: 'little' }, its = 'Die KI hätte Herz-Acht gespielt.', why = 'Warum: Der Stich ist den Gegnern sicher, also keine Augen dazu.', whole = 'Im Schnitt 6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich.';
  const told = (known, asked = null) => { const { words, known: isKnown, room, more } = look(TWELVE, inTrick(4), { known, asked }).says.at(-2); return [words, isKnown, room, more?.words].map(words => (typeof words === 'string' ? words.replaceAll('\u00a0', ' ') : words)); };
  const MOST = 'Im Schnitt 120 Punkte mehr: besser in wenigen Verteilungen, schlechter in 1 von 10.', CASE = 'Deine nur, wenn Sepp die Schellen-Sieben hat.';
  assert.deepEqual(told(weighing), [`${its} Im Schnitt …`, false, `${its} ${MOST} ${CASE}`, undefined]);
  assert.deepEqual(told({ ...weighing, reason }), [`${its} ${why} Im Schnitt …`, false, `${its} ${why} ${MOST} ${CASE}`, undefined], 'why it would have done so is known by then, and stands before that');
  assert.deepEqual(told(weighing, card('H10')), [`${its} Im Schnitt …`, false, `${its} ${MOST}`, undefined], 'of a card that you have not played there will be no case');
  assert.deepEqual(told({}), [`${its} ${whole}`, true, undefined, undefined]);
  // The room stays as long as the step is on show, whatever has come of it: for all of that, or where it was known what the card costs, for the case alone.
  const only = { place: 1, card: null, suit: null };
  assert.deepEqual(told({ room: 'costs' }), [`${its} ${whole}`, true, `${its} ${MOST} ${CASE}`, undefined]);
  assert.deepEqual(told({ room: 'only', seeking: true }), [`${its} ${whole}`, true, `${its} ${whole} ${CASE}`, undefined]);
  assert.deepEqual(told({ room: 'only', only }), [`${its} ${whole}`, true, `${its} ${whole} ${CASE}`, 'Deine nur, wenn Resi keinen Trumpf mehr hat.']);
  assert.deepEqual(told({ only, reason }), [`${its} ${why} ${whole}`, true, undefined, 'Deine nur, wenn Resi keinen Trumpf mehr hat.']);
  assert.deepEqual(told({ room: 'only', only }, card('H10')), [`${its} Im Schnitt 18 Punkte mehr: besser in 2 von 10 Verteilungen, sonst gleich.`, true, undefined, undefined], 'and it is told of your own card alone');
  // What an older version has kept does not say where the points come from.
  assert.deepEqual(told({ often: null }), [`${its} Im Schnitt 6 Punkte mehr.`, true, undefined, undefined]);
  const same = { costs: null, weighing: true };
  assert.deepEqual([null, card('H10')].map(asked => look(TWELVE, inTrick(5), { asked, known: same }).says.at(-2).known), [true, false], 'of the card that you played as the KI would have all is known');
  assert.deepEqual(look(TWELVE, inTrick(4), { known: weighing }).columns.map(({ mark }) => mark).slice(3, 6), ['other', 'asked', 'same']);
  assert.equal(look(TWELVE, inTrick(4), { known: weighing }).spoken, '4. Stich, Schellen-Neun, zu gewinnen vorher und nachher, 5 von 8');
});

test('the sum comes at once, when every card from the second trick on is judged; where it cannot be known the line says how often you did as the KI', () => {
  const sum = (deal, known = () => ({})) => sumOf(pastOf({ ...deal, steps: deal.steps.map((step, nth) => ({ ...step, ...known(step, nth) })) }, null, READY));
  assert.deepEqual([TWELVE, LOST, TOUT, NEITHER].map(deal => sum(deal)), ['6 Punkte verschenkt', '113 Punkte verschenkt', '295 Punkte verschenkt', '5 Punkte verschenkt']);
  // It is that of the numbers in the strip.
  for (const deal of [TWELVE, LOST, TOUT, NEITHER]) { const { columns, count } = look(deal, inTrick(2)); assert.ok(count.includes(` ${columns.reduce((sum, { less }) => sum + (less ?? 0), 0)}\u00a0Punkte`)); }
  // As long as one of them is still to come nothing stands there, whichever it is; but it does not wait for a word, for the first trick or for what other cards would have cost where you played as the KI.
  const asked = { like: null, advice: null, costs: null, asking: true }, weighing = { like: 'other', costs: null, weighing: true };
  for (const [nth, { trick, like }] of TWELVE.steps.entries()) {
    assert.equal(sum(TWELVE, (_, at) => (at === nth ? asked : {})), trick ? '' : '6 Punkte verschenkt', `step ${nth}`);
    if (trick) assert.equal(sum(TWELVE, (_, at) => (at === nth ? { ...weighing, like: like === 'same' ? like : 'other' } : {})), like === 'same' ? '6 Punkte verschenkt' : '', `step ${nth}`);
  }
  // A card that could not be counted, one of which the KI has said nothing, and no KI at all.
  assert.equal(sum(TWELVE, ({ like, trick }) => (trick === 1 ? { costs: null, like } : {})), '4 von 8 wie die KI'.replace('4', String(TWELVE.steps.filter(({ like, tells }) => tells && like === 'same').length)));
  assert.match(sum(TWELVE, ({ trick }) => (trick === 3 ? { ...asked, asking: false } : {})), /^\d von 7 wie die KI$/);
  assert.equal(sum(TWELVE, () => ({ ...asked, asking: false })), '');
  // No card at all, as nobody has played, or none after the first trick, as it ended there.
  assert.equal(sum(THROWN), '0 von 1 wie die KI');
  const short = { ...TWELVE, on: 2, steps: TWELVE.steps.filter(({ trick }) => !trick) };
  assert.equal(sum(short), '2 von 2 wie die KI');
});

test('nothing was given away only where the words and the first card were the KI\'s own too: of another one nobody knows what it has cost, and that may have been the whole deal', () => {
  const asked = { like: null, advice: null, costs: null, asking: true }, early = TWELVE.steps.flatMap(({ trick }, nth) => (trick ? [] : [nth]));
  /** The deal with nothing that a card has cost, and with one step that is otherwise. */
  const sum = (known = {}, place = -1) => sumOf(pastOf({ ...TWELVE, steps: TWELVE.steps.map((step, nth) => ({ ...step, ...(step.trick && { costs: {} }), ...(step.like === 'far' && { like: 'other' }), ...(nth === place && known) })) }, null, READY));
  const { length } = TWELVE.steps.filter(({ tells }) => tells), alike = TWELVE.steps.filter(({ tells, like }) => tells && like === 'same').length;
  assert.equal(sum(), 'nichts verschenkt');
  assert.equal(early.length, 3);
  for (const nth of early) {
    const { tells } = TWELVE.steps[nth], left = alike - (tells ? 1 : 0);
    for (const like of ['other', 'far']) assert.equal(sum({ like, tells: true }, nth), `${left} von ${tells ? length : length + 1} wie die KI`, `step ${nth}, ${like}`);
    for (const like of ['passed', 'tout', null]) assert.equal(sum({ like }, nth), `${left} von ${tells ? length - 1 : length} wie die KI`, `step ${nth}, ${like}`);
    assert.equal(sum(asked, nth), '', 'and as long as that may still be so nothing stands there');
  }
  // So it is in the deals of the gallery in which a word or the first card was another one.
  assert.deepEqual([SAVED, EARLIER, LED, LONG].map(deal => /^\d+ von \d+ wie die KI$/.test(sumOf(look(deal, inTrick(2))))), [true, true, true, true]);
});

// How wide the letters of Helvetica, Arial and, but for a hair, Roboto are, in thousandths of their height.
const WIDE = { ' ': 278, '\u00a0': 278, '.': 278, ',': 278, ':': 278, '-': 333, '·': 333, S: 667, P: 667, K: 667, E: 667, V: 667, A: 667, B: 667, D: 722, R: 722, N: 722, H: 722, U: 722, G: 778, O: 778, Z: 611, T: 611, W: 944, I: 278, i: 222, j: 222, l: 222, t: 278, f: 278, r: 333, c: 500, k: 500, s: 500, v: 500, z: 500, w: 722, m: 833, '−': 584 };
const wide = (words, size = 1) => [...words].reduce((sum, letter) => sum + (WIDE[letter] ?? 556), 0) / 1000 * size;
/** So many lines they take in this width, as a browser breaks them: never inside a word, and so neither in a name such as Gras-Sau. */
const linesOf = (words, across, size) => words.split(' ').reduce(({ lines, left }, word) => { const own = wide(word, size); return left < own ? { lines: lines + 1, left: across - own - wide(' ', size) } : { lines, left: left - own - wide(' ', size) }; }, { lines: 0, left: 0 }).lines;

test('whatever comes to stand behind what the KI would have done takes no more lines than were kept for it, in every window, and on the smallest phone all of it is in sight at once', () => {
  const css = readFileSync(new URL('../src/lib/ReviewSheet.svelte', import.meta.url), 'utf8');
  assert.match(css, /\.roomy \{ display: grid; \}\s*\.roomy > span \{ grid-area: 1 \/ 1; \}/, 'the sentence lies over its room, and does not stand behind it');
  const EA = card('EA'), { costs: were, often: was } = LOST.steps[inTrick(4)(LOST)], cases = [1, 2, 3].flatMap(place => [...Array.from({ length: 32 }, (_, card) => ({ place, card, suit: null })), ...[0, 1, 2, 3, null].map(suit => ({ place, card: null, suit }))]);
  const saying = (known, reason) => { const { words, more, room } = look(LOST, inTrick(4), { known: { like: 'far', reason, ...known } }).says.at(-2); return { says: [words, more?.words].filter(Boolean).join(' '), room }; };
  let most = 0;
  // 15 points high in 304 on the smallest phone, 16 in the others, and beside the cards on one that lies on its side.
  for (const [across, size, high] of [[304, 15, 151], [344, 15, 139], [359, 16, 165], [374, 16, 197], [203, 14, Infinity]]) for (const reason of [null, { rule: 'draws' }, { rule: 'takes', count: 14 }, { rule: 'little' }]) {
    const { room } = saying({ costs: null, often: null, weighing: true, room: 'costs' }, reason), kept = linesOf(room, across, size);
    for (const points of [0, 7, 99]) for (const often of points ? [[20, 0], [300, 0], [300, 200], [30, 100], [970, 0]] : [[0, 0]]) for (const only of points ? [null, ...cases] : [null]) {
      const known = { costs: { ...were, [EA]: points }, often: { ...was, [EA]: often }, only }, { says } = saying(known, reason), its = linesOf(says, across, size);
      assert.ok(its <= kept, `${across} wide, ${its} lines for ${kept}: ${says}`);
      if (only) { const own = saying({ ...known, room: 'only' }, reason); assert.ok(its <= linesOf(own.room, across, size), `${across} wide: ${says} for ${own.room}`); }
    }
    assert.ok(kept * size * 1.3 < high, `${kept} lines in ${high}: ${room}`);
    most = Math.max(most, kept);
  }
  assert.ok(most > 5, `and that is not nothing: ${most} lines`);
});

test('the longest line on top and the fullest strip have their room on a small phone', () => {
  const css = name => readFileSync(new URL(`../src/lib/${name}.svelte`, import.meta.url), 'utf8'), [, across] = /\.count \{ font-size: min\([^;]*\/ ([\d.]+)\);/.exec(css('ReviewSheet'));
  const lines = [gaveAway(1128, endedWith(true, 120), 1128), gaveAway(1128, endedWith(true, 120), 0), asTheKi(1128, endedWith(true, 120), 10, 14)];
  for (const words of lines) assert.ok(wide(words) < Number(across), `${words}: ${wide(words)}`);
  assert.ok(wide(lines[0]) > 24, 'and it is as long as it can be');
  // In the strip of 304 points five words, ×4 and 1.×4, and seven cards, of which all but the first have cost something: each of them has two points beside it.
  const [, most, long] = /\.less \{ font-size: ([.\d]+)em[^}]*\}\s*\.long \{ font-size: ([.\d]+)em/.exec(css('Strip')), BOLD = 1.06, size = 14;
  const words = 5 * size + [column({ kind: 're', trick: null }), column({ kind: 're', trick: null, repeats: true }), '1.'].reduce((sum, head) => sum + wide(head, BOLD * size), 0), cost = points => wide(costMark(points), BOLD * size * (points > 99 ? long : most));
  for (const points of [99, 999]) assert.ok(words + 6 * cost(points) + 14 * 2 < 304, `${points}: ${words + 6 * cost(points) + 28}`);
});
