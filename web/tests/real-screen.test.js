/** What is seen of a game with real cards, in every picture of the gallery and wherever a deal comes to. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from 'svelte/server';
import { laid, THERE } from '../gallery/real-table.js';
import { SETS } from '../src/cards/sets.js';
import { showReal } from '../src/lib/real-screen.js';
import { price, Real } from '../src/wasm/schafkopf.js';
import './fixtures/engine.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';

const face = await svelteModule('<script>let { card = null, suit = null, trump = false } = $props();</script><u data-card={card} data-suit={suit} data-trump={trump}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const RealScreen = await load('RealScreen.svelte');
const on = new Proxy({}, { get: () => () => {} });
const drawn = name => { const { settings, ...shown } = laid(name, { Real, price }); return render(RealScreen, { props: { ...shown, settings: { ...settings, cards: SETS[0].id }, on } }).body; };

test('show', () => {
  for (const name of Object.keys(THERE)) {
    const { state, held } = laid(name, { Real, price }), { line } = showReal(state, held), html = drawn(name);
    assert.ok(html.includes(line), name);
    if (process.env.PRINT) console.log(name, html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 600));
  }
});
