import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fillHtml } from '../scripts/page-words.mjs';
import { PAGE } from '../src/lib/words.de.js';

const page = fillHtml(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
const script = page.split('<script>')[1].split('</script>')[0];

/** The shell's own script on a page as small as it needs, its clock moved by hand. The style is linked and has `come`, or was `lost`, or is not linked at all. */
function shell({ registration = null, modules = true, workers = true, style = 'come', units = true } = {}) {
  const heard = {}, timers = [], app = { isDrawn: false, matches: selector => selector === ':empty' && !app.isDrawn }, words = { textContent: PAGE.loading }, button = { hidden: true };
  const marks = [], boot = { getAttribute: name => new RegExp(` ${name}="([^"]*)"`).exec(page)?.[1] ?? null, setAttribute: name => marks.push(name) };
  const serviceWorker = { getRegistration: async () => registration, addEventListener: (type, body) => { heard[type] = body; } };
  let reloads = 0;
  const CSS = units === null ? undefined : { supports: (property, value) => units && `${property} ${value}` === 'width 1cqw' };
  const window = { CSS, addEventListener: (type, body) => { heard[type] = body; } };
  vm.runInNewContext(script, { window, CSS, getComputedStyle: () => ({ getPropertyValue: name => (name === '--felt' && style === 'come' ? '#24583f' : '') }), navigator: { serviceWorker: workers ? serviceWorker : undefined }, location: { reload() { reloads++; } }, setTimeout: (body, ms) => timers.push([ms, body]),
    MessageChannel: class { port1 = {}; port2 = { port1: this.port1 }; },
    document: { documentElement: {}, querySelector: () => (style === null ? null : {}), getElementById: id => ({ app, boot, 'boot-words': words, 'boot-reload': button })[id], createElement: () => (modules ? { noModule: false } : {}) } });
  return { app, words, button, heard, window, get isStopped() { return marks.includes('data-stopped'); }, reloads: () => reloads, async pass(ms) { for (const [at, body] of timers.splice(0)) if (at <= ms) body(); else timers.push([at, body]); await new Promise(done => setImmediate(done)); } };
}

test('a game whose script does not come says so and offers to load again', () => {
  const s = shell(); assert.equal(s.button.hidden, true);
  s.heard.error({ target: { tagName: 'IMG' } }); assert.equal(s.button.hidden, true, 'a picture is not the game');
  s.heard.error({ target: { tagName: 'SCRIPT' } });
  assert.equal(s.words.textContent, PAGE.failed); assert.equal(s.button.hidden, false);
  s.button.onclick(); assert.equal(s.reloads(), 1);
});

test('a browser that does not understand the script is told that it cannot open the game', () => {
  const s = shell(); s.heard.error({ target: s.window });
  assert.equal(s.words.textContent, PAGE.unable);
  assert.equal(shell({ modules: false }).words.textContent, PAGE.unable, 'nor one that passes it over');
});

test('where the game could not be drawn it is not begun: without its style, and in a browser that cannot measure the table', () => {
  assert.equal(shell().isStopped, false);
  assert.equal(shell({ style: null }).isStopped, false, 'while it is built the style comes with the script');
  const lost = shell({ style: 'lost' });
  assert.deepEqual([lost.isStopped, lost.words.textContent, lost.button.hidden], [true, PAGE.failed, false]);
  for (const units of [false, null]) {
    const old = shell({ units });
    assert.deepEqual([old.isStopped, old.words.textContent], [true, PAGE.unable]);
  }
});

test('a script that stalls gets the button after ten seconds, and a game that is there gets nothing', async () => {
  const s = shell(); await s.pass(10000); assert.equal(s.words.textContent, PAGE.loading); assert.equal(s.button.hidden, false);
  const fine = shell(); fine.app.isDrawn = true; await fine.pass(15000); fine.heard.error({ target: fine.window });
  assert.equal(fine.button.hidden, true);
});

test('a version that does not start asks the one that waits to take over, once', async () => {
  const asked = [], waiting = { postMessage: (message, ports) => asked.push([message.type, ports[0]]) };
  const s = shell({ registration: { waiting } }); await s.pass(15000);
  assert.deepEqual(asked.map(([type]) => type), ['SCHAFKOPF_TAKE_OVER']);
  s.heard.controllerchange(); s.heard.controllerchange(); assert.equal(s.reloads(), 1);
  asked[0][1].port1.onmessage({ data: { value: false } }); assert.equal(s.words.textContent, PAGE.otherWindows);
  await shell({ workers: false }).pass(15000);
  const none = shell({ registration: { waiting: null } }); await none.pass(15000); assert.equal(none.heard.controllerchange, undefined);
  const drawn = shell({ registration: { waiting } }); drawn.app.isDrawn = true; await drawn.pass(15000); assert.equal(asked.length, 1);
});
