/** One part of a sheet of pictures as the ground of an element. A box is [left, top, wide, high]. */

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

/** The style of an element that stands at `place` in a field so wide and high, and shows this part of the sheet.
 * @param {{ url: string, size: [number, number] }} sheet @param {Box} part @param {Box} place @param {[number, number]} field */
export function cut({ url, size }, [x, y, wide, high], [left, top, width, height], field) {
  const share = (/** @type {number} */ some, /** @type {number} */ all) => `${+(100 * some / all).toFixed(3)}%`;
  return `left:${share(left, field[0])};top:${share(top, field[1])};width:${share(width, field[0])};height:${share(height, field[1])};background-image:url("${url}");`
    + `background-size:${share(size[0], wide)} ${share(size[1], high)};background-position:${share(x, size[0] - wide)} ${share(y, size[1] - high)}`;
}
