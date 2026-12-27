/** The built engine in Node. As long as it lacks what help asks of it, that is made up here: `ifYes` out of what the engine can do already, and of a card and a
 * hand there is nothing to say. What the engine has itself is never replaced. */
import { readFileSync } from 'node:fs';
import { RULES } from '../../src/lib/settings.js';
import init, { Deal } from '../../src/wasm/schafkopf.js';

await init({ module_or_path: readFileSync(new URL('../../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const [NO, YES] = [32, 33];
const MADE_UP = {
  ifYes() {
    if (!this.question().mask[YES]) return null;
    const { cards, moves } = this.record(), after = Deal.restore(RULES, 3 - this.view().dealer, cards, [...moves, YES]);
    while (after.view().phase === 'say') after.play(NO);
    const asked = { ...after.question(), thin: this.doubt() !== null };
    after.free();
    return asked;
  },
  facts(card) {
    return card < NO && this.choices().includes(card) ? { about: null, who: [], count: 0, there: 0, does: [] } : null;
  },
  strength: () => ({ trumps: 0, ober: 0, unter: 0, saus: 0, free: [] }),
};
for (const [name, act] of Object.entries(MADE_UP)) Deal.prototype[name] ??= act;

export { Deal };
