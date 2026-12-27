/** The sets of cards to choose from. Each is one entry here: what it is called, who made it and whom its pictures ask to be named, its pictures and their
 * measures. The first is the one of whoever has not chosen. All else reads this list, so another set is another entry, and a folder beside this file with
 * its pictures and SOURCE.md.
 *
 * The pictures are on white paper, and the page prints them on the ground of the card. There are three, each loaded once: `whole` has
 * every card, the suits from above (Eichel, Gras, Herz, Schellen) and the ranks from the left (7 8 9 U O K 10 A); `figures` has for small cards the
 * upper part of each U, O, K and A in the same order; `signs` has the four signs, each in a box with a rim of paper around it. `gap` is what else
 * stands around each picture of a sheet. On the card, which is 100 by 180, `tab` is how wide and high the corner with the letter is on a whole card, and
 * `strip` how high the letter and the sign stand on a small one. `pips` is how far below the top of its picture the highest sign beside the corner begins
 * on the 7 to 10, as a share of the height. `red` is for the letters of Herz.
 *
 * They are loaded only for whoever chooses the set; the first one's come with the game. For the choice there is `preview`, the Eichel-Ober, the Gras-Unter and the Herz-Sau side by side as
 * they lie in the hand. A set without pictures is drawn by the page itself.
 *
 * @type {import('../lib/types.ts').CardSet[]} */
export const SETS = [
  {
    id: 'bayerisch-altenburg', name: 'Bayerisch', by: 'Altenburg, 1920er · Bruno Pellier, CC BY 4.0',
    preview: new URL('./bayerisch-altenburg/preview.webp', import.meta.url).href,
    pictures: {
      whole: { url: new URL('./bayerisch-altenburg/whole.webp', import.meta.url).href, size: [2368, 2104], wide: 288, high: 518, gap: 4 },
      figures: { url: new URL('./bayerisch-altenburg/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./bayerisch-altenburg/signs.webp', import.meta.url).href, size: [671, 210], rim: 6,
        boxes: [[6, 6, 99, 197], [117, 6, 151, 198], [280, 6, 195, 195], [487, 6, 178, 196]] },
      tab: [28, 34], pips: .03, strip: 72, red: '#b5121b',
    },
  },
  {
    id: 'dondorf', name: 'Dondorf', by: 'Frankfurt, um 1900 · Bibliothèque nationale de France',
    preview: new URL('./dondorf/preview.webp', import.meta.url).href,
    pictures: {
      whole: { url: new URL('./dondorf/whole.webp', import.meta.url).href, size: [2368, 2144], wide: 288, high: 528, gap: 4 },
      figures: { url: new URL('./dondorf/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./dondorf/signs.webp', import.meta.url).href, size: [677, 207], rim: 6,
        boxes: [[6, 6, 112, 195], [130, 6, 169, 194], [311, 6, 183, 192], [506, 6, 165, 193]] },
      tab: [28, 34], pips: .11, strip: 72, red: '#a8281f',
    },
  },
  {
    id: 'schmid', name: 'Schmid', by: 'München, 1903–1918 · Bruno Pellier, CC BY 4.0',
    preview: new URL('./schmid/preview.webp', import.meta.url).href,
    pictures: {
      whole: { url: new URL('./schmid/whole.webp', import.meta.url).href, size: [2368, 2104], wide: 288, high: 518, gap: 4 },
      figures: { url: new URL('./schmid/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./schmid/signs.webp', import.meta.url).href, size: [666, 208], rim: 6,
        boxes: [[6, 6, 89, 196], [107, 6, 158, 195], [277, 6, 189, 193], [478, 6, 182, 194]] },
      tab: [28, 34], pips: .051, strip: 72, red: '#b5121b',
    },
  },
  {
    id: 'dietz', name: 'Nürnberg', by: 'J. L. Dietz, Nürnberg, vor 1876',
    preview: new URL('./dietz/preview.webp', import.meta.url).href,
    pictures: {
      whole: { url: new URL('./dietz/whole.webp', import.meta.url).href, size: [2368, 2144], wide: 288, high: 528, gap: 4 },
      figures: { url: new URL('./dietz/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./dietz/signs.webp', import.meta.url).href, size: [743, 206], rim: 6,
        boxes: [[6, 6, 139, 194], [157, 6, 182, 193], [351, 6, 180, 194], [543, 6, 194, 183]] },
      tab: [28, 34], pips: .198, strip: 72, red: '#b3202f',
    },
  },
  {
    id: 'fraenkisch-1846', name: 'Fränkisch', by: 'Georg Martin Neumann, Würzburg 1846',
    preview: new URL('./fraenkisch-1846/preview.webp', import.meta.url).href,
    pictures: {
      whole: { url: new URL('./fraenkisch-1846/whole.webp', import.meta.url).href, size: [2368, 2144], wide: 288, high: 528, gap: 4 },
      figures: { url: new URL('./fraenkisch-1846/figures.webp', import.meta.url).href, size: [784, 848], wide: 188, high: 204, gap: 4 },
      signs: { url: new URL('./fraenkisch-1846/signs.webp', import.meta.url).href, size: [710, 206], rim: 6,
        boxes: [[6, 6, 129, 194], [147, 6, 177, 193], [336, 6, 186, 192], [534, 6, 170, 192]] },
      tab: [28, 34], pips: .196, strip: 72, red: '#a8283c',
    },
  },
  { id: 'klar', name: 'Klar', by: 'Für diese App gezeichnet', preview: null, pictures: null },
];

/** The set of this name, or the first where the list has none. @param {unknown} id */
export const setOf = id => SETS.find(set => set.id === id) ?? SETS[0];
