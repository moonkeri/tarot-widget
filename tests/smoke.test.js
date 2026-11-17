import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('la estructura del repo tiene los directorios esperados', () => {
  const raiz = fileURLToPath(new URL('..', import.meta.url));
  for (const dir of ['deck', 'deck/cards', 'widget', 'scripts', 'tests', 'docs']) {
    assert.ok(existsSync(join(raiz, dir)), `falta ${dir}`);
  }
});
