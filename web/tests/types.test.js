import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

test('the modules of the game keep to types.ts, inside and towards the page', () => {
  const fixtures = new URL('./fixtures/', import.meta.url), contracts = readdirSync(fixtures).filter(name => /^contract.*\.ts$/.test(name));
  assert.ok(contracts.includes('contract.ts'));
  const files = ['../../src/lib/words.de.js', ...contracts].map(path => fileURLToPath(new URL(path, fixtures)));
  const program = ts.createProgram(files, {
    allowJs: true, checkJs: true, strict: true, noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, types: [],
    target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  });
  const found = ts.getPreEmitDiagnostics(program).map(({ file, start, messageText }) => {
    const line = file && start !== undefined ? file.getLineAndCharacterOfPosition(start).line + 1 : 0;
    return `${file?.fileName.replace(/.*\/web\//, '')}:${line}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`;
  });
  assert.deepEqual(found, []);
});
