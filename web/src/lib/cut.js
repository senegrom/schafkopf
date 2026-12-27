/** Where a picture is on its sheet, and where it fits. A box is [left, top, wide, high]. */

/** @typedef {[number, number, number, number]} Box */

/** The largest box of this shape within another: in its middle, at its top with `down` 0, and at its foot with 1.
 * @param {Box} box @param {number} wide @param {number} high @param {number} [down] @returns {Box} */
export function fit([x, y, width, height], wide, high, down = .5) {
  const share = Math.min(width / wide, height / high);
  return [x + (width - wide * share) / 2, y + (height - high * share) * down, wide * share, high * share];
}

/** The picture in this column and row of a sheet.
 * @param {import('./types.ts').Sheet} sheet @param {number} column @param {number} row @returns {Box} */
export const pictureAt = ({ wide, high, gap }, column, row) => [column * (wide + 2 * gap) + gap, row * (high + 2 * gap) + gap, wide, high];
