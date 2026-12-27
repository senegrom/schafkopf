/** Faces and signs from pictures: what lies where, on a card of 100 by 180, and how it is drawn. A card is one drawing with all that is on it, so
 * that it is there whole or not at all: a browser that runs out of room leaves out some of the layers of a page. */
import { held } from './card-pictures.js';
import { fit, pictureAt } from './cut.js';
import { RANKS } from './ranks.js';

/** @typedef {import('./cut.js').Box} Box */
/** @typedef {import('./types.ts').Face} Face */
/** @typedef {import('./types.ts').Pictures} Pictures */

const UNTER = 3, OBER = 4, HERZ = 2, FIGURES = [UNTER, OBER, 5, 7];
const INK = '#1d1a16', IVORY = '#fbf6e8', GOLD = '#e0a526', DARK = '#23303f';
/** From how many points on a card has room for its whole picture. */
export const WHOLE = 60;

/** What is printed on a card so many points wide. As on the drawn cards an O or U stands on dark ground, and a trump has a gold border, as the marked tiles
 * have in Riichi Mahjong: two points wide on the smallest card, and a little more on a larger one (Drawn.svelte). All else stands within it.
 * @param {number} card @param {boolean} trump @param {Pictures} pictures @param {number} points @returns {Face} */
export function faceOf(card, trump, pictures, points) {
  const suit = card >> 3, rank = card & 7, isDark = rank === UNTER || rank === OBER, isWhole = points >= WHOLE;
  const gold = trump ? 150 / points + 2 : 0, edge = trump || isWhole ? 2 : 3;
  const { prints, fields, box } = (isWhole ? wholeCard : smallCard)({ suit, rank, isDark, figure: FIGURES.indexOf(rank), rim: gold + edge }, pictures);
  return { ground: IVORY, edge, gold, prints, fields, letter: { rank, colour: isDark ? IVORY : suit === HERZ ? pictures.red : INK, box } };
}

/** @typedef {{ suit: number, rank: number, isDark: boolean, figure: number, rim: number }} Card what it is, and how much its edge and border take on each side
 * @typedef {Pick<Face, 'prints' | 'fields'> & { box: Box }} Form with the place of the letter */

/** Where there is room, the whole picture with the letter on a tab in the corner.
 * @param {Card} card @param {Pictures} pictures @returns {Form} */
function wholeCard({ suit, rank, isDark, figure, rim }, { whole, tab: [wide, high], pips }) {
  const url = whole.url, from = pictureAt(whole, rank, suit), right = 100 - rim, across = 100 - 2 * rim;
  if (figure < 0) {
    // A number would hide a sign of its card: so the picture is a little smaller there and stands at the foot, with its first sign below the number.
    const floor = 177 - rim, tall = Math.min(floor - rim, (floor - high - 1) / (1 - pips)), number = 24 * RANKS[rank].wide / 66;
    return { box: [right - 3 - number, (rim + high) / 2 - 12, number, 24], fields: [], prints: [{ url, from, to: fit([rim, floor - tall, across, tall], whole.wide, whole.high, 1) }] };
  }
  // A letter alone needs less of the corner than one on dark ground.
  const left = right + 2 - wide + (isDark ? 0 : 3);
  return {
    box: [(left + right) / 2 - 11, (rim + high) / 2 - 12, 22, 24], fields: [{ box: [left, 0, 100 - left, high], colour: isDark ? DARK : IVORY, round: 7 }],
    prints: [{ url, from, to: fit([rim, rim, across, 180 - 2 * rim], whole.wide, whole.high, 0) }],
  };
}

/** Where there is little, as in the hand on a phone, a strip with letter and sign over the upper part of the figure, on an Unter below it, and from the
 * 7 to the 10 a large number over the sign.
 * @param {Card} card @param {Pictures} pictures @returns {Form} */
function smallCard({ suit, rank, isDark, figure, rim }, { figures, signs, strip }) {
  const sign = signs.boxes[suit], low = rank === UNTER, foot = 181 - rim, top = low ? foot - strip : rim, line = low ? top : top + strip, across = 100 - 2 * rim;
  /** @param {Box} box */
  const signIn = box => ({ url: signs.url, from: sign, to: fit(box, sign[2], sign[3]) });
  if (figure < 0) {
    const wide = Math.min(RANKS[rank].wide, across - 4);
    return { prints: [signIn([14, 89, 72, foot - 92])], fields: [], box: [50 - wide / 2, 14, wide, 66] };
  }
  // As much of the figure as there is room for. The dark ground and the letter have the half up to 47.
  const seen = Math.min(across * figures.high / figures.wide, foot - strip - rim), [x, y, wide] = pictureAt(figures, figure, suit), letter = Math.min(37, 42 - rim);
  return {
    box: [(rim + 47 - letter) / 2, top + strip / 2 - 27, letter, 54],
    prints: [{ url: figures.url, from: [x, y, wide, seen * wide / across], to: [rim, low ? rim : line, across, seen] }, signIn([49, top + 4, 49 - rim, strip - 8])],
    // The dark ground goes on under the edge and the line, so that no paper shows between them.
    fields: [...isDark ? [{ box: /** @type {Box} */ ([0, low ? top : 0, 47, low ? 180 - top : line]), colour: DARK }] : [], { box: [0, line - .7, 100, 1.4], colour: INK }],
  };
}

/** For pictures that are drawn much smaller. */
let sketch;
/** One part of a picture at a place, both in whole points. A browser looks at a few points of a picture alone where it gets less than half as large,
 * so that one is drawn twice as large first, and then halved. */
function print(context, picture, from, [x, y, wide, high]) {
  if (from[2] < 2 * wide) return context.drawImage(picture, ...from, x, y, wide, high);
  sketch ??= document.createElement('canvas');
  sketch.width = 2 * wide;
  sketch.height = 2 * high;
  const larger = sketch.getContext('2d', { willReadFrequently: true });
  larger.imageSmoothingQuality = 'high';
  larger.drawImage(picture, ...from, 0, 0, 2 * wide, 2 * high);
  context.drawImage(sketch, 0, 0, 2 * wide, 2 * high, x, y, wide, high);
}

/** Draws a face over all of a canvas, which stands for a field so wide and high; or, without a ground, parts of pictures alone.
 * @param {CanvasRenderingContext2D} context @param {Pick<Face, 'prints'> & Partial<Face>} face @param {[number, number]} field */
export function draw(context, { ground, edge = 0, gold = 0, prints, fields = [], letter }, field) {
  const { width, height } = context.canvas, across = width / field[0], down = height / field[1];
  /** A box in whole points of the screen, so that neighbours meet and no picture is moved by half a point. @param {Box} box */
  const points = ([x, y, wide, high]) => {
    const [left, top] = [Math.round(x * across), Math.round(y * down)];
    return [left, top, Math.round((x + wide) * across) - left, Math.round((y + high) * down) - top];
  };
  context.imageSmoothingQuality = 'high';
  context.save();
  // Paper and all that is on it ends within the edge, which goes over them.
  const border = Math.round(gold * across), line = edge * across;
  /** The outline of the card so far within its own. @param {number} within */
  const outline = within => {
    const shape = new Path2D();
    shape.roundRect(within, within, width - 2 * within, height - 2 * within, Math.max(0, 11 * across - within));
    return shape;
  };
  if (ground) {
    context.clip(outline(border + line / 2));
    context.fillStyle = ground;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'multiply';
  }
  for (const { url, from, to } of prints) print(context, held.get(url), from, points(to));
  context.globalCompositeOperation = 'source-over';
  for (const { box, colour, round = 0 } of fields) {
    context.fillStyle = colour;
    context.beginPath();
    context.roundRect(...points(box), [0, 0, 0, round * across]);
    context.fill();
  }
  if (letter) {
    const { wide, path } = RANKS[letter.rank], [x, y, size] = fit(letter.box, wide, 66), scale = size / wide;
    context.setTransform(across * scale, 0, 0, down * scale, (x + 6 * scale) * across, (y + 6 * scale) * down);
    Object.assign(context, { strokeStyle: letter.colour, lineWidth: 12, lineCap: 'round', lineJoin: 'round' });
    context.stroke(new Path2D(path));
  }
  context.restore();
  // The dark line lies a little under the border, so that nothing shows between them.
  for (const [colour, wide] of /** @type {[string, number][]} */ ([[INK, line && border + line], [GOLD, border]])) {
    if (!wide) continue;
    context.strokeStyle = colour;
    context.lineWidth = wide;
    context.stroke(outline(wide / 2));
  }
}
