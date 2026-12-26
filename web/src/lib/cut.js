/** One part of a sheet of pictures, shown at its place in a field. A box is [left, top, wide, high]. */

/** @typedef {[number, number, number, number]} Box */

/** The largest box of this shape within another, in its middle; or at its top.
 * @param {Box} box @param {number} wide @param {number} high @param {boolean} [atTop] @returns {Box} */
export function fit([x, y, width, height], wide, high, atTop = false) {
  const share = Math.min(width / wide, height / high);
  return [x + (width - wide * share) / 2, atTop ? y : y + (height - high * share) / 2, wide * share, high * share];
}

/** The picture in this column and row of a sheet.
 * @param {import('./types.ts').Sheet} sheet @param {number} column @param {number} row @returns {Box} */
export const pictureAt = ({ wide, high, gap }, column, row) => [column * (wide + 2 * gap) + gap, row * (high + 2 * gap) + gap, wide, high];

/** The style of what lies in a box in a field so wide and high.
 * @param {Box} box @param {[number, number]} field */
export const at = (box, field) => ['left', 'top', 'width', 'height'].map((side, index) => `${side}:${+(100 * box[index] / field[index % 2]).toFixed(3)}%`).join(';');
