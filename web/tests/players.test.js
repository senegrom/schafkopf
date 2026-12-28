import assert from 'node:assert/strict';
import test from 'node:test';
import { opponents } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { Deal } from './fixtures/engine.js';

const PASS = 32, PLAY = 33, WENZ = 37, SOLO = 45;

// What the strong ones do is told in advise.test.js, and how they do at a table, with a network that is late or gone, in strong-opponents.test.js.
test('each network is asked for its own opponents\' moves, and none for those of the simple ones', () => {
  const { signal } = new AbortController(), deal = Deal.fresh(RULES, 0, 1, 2);
  for (const [chosen, moves] of [['gross', [WENZ]], ['klein', [SOLO]], ['einfach', [PASS, PLAY]]]) {
    const move = opponents(() => chosen, { gross: () => WENZ, klein: () => SOLO })(deal, signal);
    assert.ok(moves.includes(move), `${chosen}: ${move}`);
  }
  deal.free();
});
