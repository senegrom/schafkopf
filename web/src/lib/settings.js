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

/** Each setting is looked at by itself, so that one that cannot be read costs only itself. The opponents that earlier versions called 'stark' are the small
 * network, as they were, and nobody who has not chosen the large one is sent it.
 * @param {Storage | null} storage @returns {Settings} */
export function readSettings(storage) {
  const { pace, twice, cards, opponent, tips, shares, tally, offered, offeredIn, realTips } = stored(storage);
  return {
    pace: pace === 'ruhig' || pace === 'flott' ? pace : 'normal', twice: twice !== false, cards: setOf(cards).id,
    opponent: opponent === 'gross' || opponent === 'einfach' ? opponent : 'klein',
    // All help is off until it is chosen.
    tips: tips === 'warnen' || tips === 'wunsch' || tips === 'immer' ? tips : 'aus', shares: shares === true, tally: tally === true,
    offered: Number.isSafeInteger(offered) ? Math.max(0, Number(offered)) : 0, offeredIn: Number.isSafeInteger(offeredIn) ? Number(offeredIn) : null,
    realTips: typeof realTips === 'boolean' ? realTips : null,
    rules: RULES,
  };
}

/** Writes what the player has chosen into the record as it stands now, and nothing else: another window may have set the rest meanwhile, and what
 * nobody has chosen, as the first set of cards, may be another in a later version.
 * @param {Storage | null} storage @param {Partial<Omit<Settings, 'rules'>>} chosen @returns {boolean} whether it could be written */
export function writeSettings(storage, chosen) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ ...stored(storage), ...chosen }));
    return true;
  } catch {
    return false;
  }
}
