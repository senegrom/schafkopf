/** Faces and signs from pictures: what lies where, on a card of 100 by 180, and how it is drawn. A card is one drawing with all that is on it, so
 * that it is there whole or not at all: a browser that runs out of room leaves out some of the layers of a page. */
import { held } from './card-pictures.js';
import { fit, pictureAt } from './cut.js';
import { RANKS } from './ranks.js';

/** @typedef {import('./cut.js').Box} Box */
/** @typedef {import('./types.ts').Face} Face */
/** @typedef {import('./types.ts').Pictures} Pictures */

const UNTER = 3, OBER = 4, HERZ = 2, FIGURES = [UNTER, OBER, 5, 7];
const INK = '#1d1a16', IVORY = '#fbf6e8', GOLD = '#f3d58a', BAR = '#e0a526', DARK = '#23303f';
/** From how many points on a card has room for its whole picture. */
export const WHOLE = 60;

/** What is printed on a card so many points wide. As on the drawn cards an O or U stands on dark ground, and a trump has gold ground and a bar along
 * its foot.
 * @param {number} card @param {boolean} trump @param {Pictures} pictures @param {number} points @returns {Face} */
export function faceOf(card, trump, pictures, points) {
  const suit = card >> 3, rank = card & 7, isDark = rank === UNTER || rank === OBER, foot = trump ? 161 : 178, ground = trump ? GOLD : IVORY;
  const { edge, prints, fields, box } = (points >= WHOLE ? wholeCard : smallCard)({ suit, rank, isDark, figure: FIGURES.indexOf(rank), foot, ground }, pictures);
  return {
    ground, edge, prints, fields: trump ? [...fields, { box: [0, 163, 100, 17], colour: BAR }, { box: [0, 161, 100, 4], colour: INK }] : fields,
    letter: { rank, colour: isDark ? IVORY : suit === HERZ ? pictures.red : INK, box },
  };
}

/** @typedef {{ suit: number, rank: number, isDark: boolean, figure: number, foot: number, ground: string }} Card what it is, and where its bar or edge begins
 * @typedef {Pick<Face, 'edge' | 'prints' | 'fields'> & { box: Box }} Form with the place of the letter */

/** Where there is room, the whole picture with the letter on a tab in the corner.
 * @param {Card} card @param {Pictures} pictures @returns {Form} */
function wholeCard({ suit, rank, isDark, figure, foot, ground }, { whole, tab: [wide, high], pips }) {
  const url = whole.url, from = pictureAt(whole, rank, suit), edge = 2;
  if (figure < 0) {
    // A number would hide a sign of its card: so the picture is a little smaller there and stands at the foot, with its first sign below the number.
    const floor = Math.min(foot, 175), tall = Math.min(floor - 2, (floor - high - 1) / (1 - pips)), across = 24 * RANKS[rank].wide / 66;
    return { edge, box: [95 - across, high / 2 - 11, across, 24], fields: [], prints: [{ url, from, to: fit([2, floor - tall, 96, tall], whole.wide, whole.high, 1) }] };
  }
  // A letter alone needs less of the corner than one on dark ground.
  const left = 100 - wide + (isDark ? 0 : 3);
  return {
    edge, box: [(left + 98) / 2 - 11, high / 2 - 11, 22, 24], fields: [{ box: [left, 0, 100 - left, high], colour: isDark ? DARK : ground, round: 7 }],
    prints: [{ url, from, to: fit([2, 2, 96, foot - 2], whole.wide, whole.high, 0) }],
  };
}

/** Where there is little, as in the hand on a phone, a strip with letter and sign over the upper part of the figure, on an Unter below it, and from the
 * 7 to the 10 a large number over the sign.
 * @param {Card} card @param {Pictures} pictures @returns {Form} */
function smallCard({ suit, rank, isDark, figure, foot }, { figures, signs, strip }) {
  const sign = signs.boxes[suit], low = rank === UNTER, top = low ? foot - strip : 3, line = low ? top : top + strip;
  /** @param {Box} box */
  const signIn = box => ({ url: signs.url, from: sign, to: fit(box, sign[2], sign[3]) });
  if (figure < 0) return { edge: 3, prints: [signIn([14, 89, 72, foot - 92])], fields: [], box: [50 - RANKS[rank].wide / 2, 14, RANKS[rank].wide, 66] };
  // As much of the figure as there is room for.
  const seen = Math.min(94 * figures.high / figures.wide, foot - strip - 3), [x, y, wide] = pictureAt(figures, figure, suit);
  return {
    edge: 3, box: [6.5, top + strip / 2 - 27, 37, 54],
    prints: [{ url: figures.url, from: [x, y, wide, seen * wide / 94], to: [3, low ? 3 : line, 94, seen] }, signIn([49, top + 4, 46, strip - 8])],
    // The dark ground goes on under the edge and the line, so that no paper shows between them.
    fields: [...isDark ? [{ box: /** @type {Box} */ ([0, low ? top : 0, 47, low ? strip : line]), colour: DARK }] : [], { box: [0, line - .7, 100, 1.4], colour: INK }],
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
export function draw(context, { ground, edge = 0, prints, fields = [], letter }, field) {
  const { width, height } = context.canvas, across = width / field[0], down = height / field[1];
  /** A box in whole points of the screen, so that neighbours meet and no picture is moved by half a point. @param {Box} box */
  const points = ([x, y, wide, high]) => {
    const [left, top] = [Math.round(x * across), Math.round(y * down)];
    return [left, top, Math.round((x + wide) * across) - left, Math.round((y + high) * down) - top];
  };
  context.imageSmoothingQuality = 'high';
  context.save();
  // Paper and all that is on it ends within the edge, which goes over them.
  const line = edge * across, shape = new Path2D();
  shape.roundRect(line / 2, line / 2, width - line, height - line, 11 * across - line / 2);
  if (ground) {
    context.clip(shape);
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
  if (!line) return;
  context.strokeStyle = INK;
  context.lineWidth = line;
  context.stroke(shape);
}
