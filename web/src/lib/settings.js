/** What the player has set, for this browser. */
import { setOf } from '../cards/sets.js';

/** @typedef {import('./types.ts').Settings} Settings */

export const SETTINGS_KEY = 'schafkopf.settings.v1';

/** The rules of this table: the engine's own (`Rules::default()`), and nothing of them can be chosen.
 * @type {import('./types.ts').Rules} */
export const RULES = { farbwenz: false, geier: false, kontra: true, partnerRe: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };

/** @param {Storage | null} storage @returns {Record<string, unknown>} the record as it stands, empty if there is none that can be read */
function stored(storage) {
  try {
    const record = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? '{}');
    return record && typeof record === 'object' ? record : {};
  } catch {
    return {};
  }
}

/** Each setting is looked at by itself, so that one that cannot be read costs only itself.
 * @param {Storage | null} storage @returns {Settings} */
export function readSettings(storage) {
  const { pace, twice, cards, opponent } = stored(storage);
  return { pace: pace === 'ruhig' || pace === 'flott' ? pace : 'normal', twice: twice !== false, cards: setOf(cards).id, opponent: opponent === 'einfach' ? opponent : 'stark', rules: RULES };
}

/** Writes only what this window has changed since `last`, its last write, into the record as it stands now: a whole record would take back what
 * another window has set meanwhile. The first write, with null, is of everything.
 * @param {Storage | null} storage @param {Settings} settings @param {string | null} last
 * @returns {string | null} what it wrote, for the next call */
export function writeSettings(storage, { pace, twice, cards, opponent }, last) {
  const text = JSON.stringify({ pace, twice, cards, opponent });
  if (text === last) return last;
  const before = JSON.parse(last ?? '{}');
  const changed = Object.entries({ pace, twice, cards, opponent }).filter(([name, value]) => value !== before[name]);
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ ...stored(storage), ...Object.fromEntries(changed) }));
  } catch {
    return last;
  }
  return text;
}
