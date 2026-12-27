/** The sets of cards to choose from. Each is one entry here: what it is called, who drew it, its pictures and their measures. The first is the one of
 * whoever has not chosen. All else reads this list, so another set is another entry, and a folder beside this file with its pictures, SOURCE.md and
 * the script that makes them.
 *
 * The pictures are on white paper, and the page prints them on the ground of the card. There are three, each loaded and decoded once: `whole` has
 * every card, the suits from above (Eichel, Gras, Herz, Schellen) and the ranks from the left (7 8 9 U O K 10 A); `figures` has for small cards the
 * upper part of each U, O, K and A in the same order; `signs` has the four signs, each in a box with a rim of paper around it. `gap` is what else
 * stands around each picture of a sheet. On the card, which is 100 by 180, `tab` is how wide and high the corner with the letter is on a whole card (a
 * set with letters of its own would have none), and `strip` how high the letter and the sign stand on a small one. `pips` is how far below the top of
 * its picture the highest sign beside the corner begins on the 7 to 10, as a share of the height. `red` is for the letters of Herz.
 *
 * A set without pictures is drawn by the page itself.
 *
 * @type {import('../lib/types.ts').CardSet[]} */
export const SETS = [
  {
    id: 'fraenkisch-1860', name: 'Fränkisch 1860', by: 'Georg Martin Neumann, Würzburg 1860',
    pictures: {
      whole: { url: new URL('./fraenkisch-1860/whole.webp', import.meta.url).href, size: [2368, 2056], wide: 288, high: 506, gap: 4 },
      figures: { url: new URL('./fraenkisch-1860/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./fraenkisch-1860/signs.webp', import.meta.url).href, size: [613, 197], rim: 6,
        boxes: [[6, 6, 114, 185], [132, 6, 163, 167], [307, 6, 142, 138], [461, 6, 146, 153]] },
      tab: [30, 34], pips: .042, strip: 72, red: '#b5123a',
    },
  },
  { id: 'klar', name: 'Klar', by: 'Für diese App gezeichnet', pictures: null },
];

/** The set of this name, or the first where the list has none. @param {unknown} id */
export const setOf = id => SETS.find(set => set.id === id) ?? SETS[0];
