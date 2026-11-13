import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  readdirSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CARDS_DIR, generarDeck } from '../scripts/generate-deck.mjs';

// Estas pruebas ejercitan el generador sobre directorios temporales: nunca
// tocan el deck/cards/ real, que es el que usa el streamer.

const PLACEHOLDER = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

// Crea un directorio temporal con los archivos indicados y lo devuelve.
function crearDirTemporal(archivos) {
  const dir = mkdtempSync(join(tmpdir(), 'tarot-deck-'));
  for (const [nombre, contenido] of Object.entries(archivos)) {
    writeFileSync(join(dir, nombre), contenido || PLACEHOLDER, 'utf8');
  }
  return dir;
}

// Ejecuta el generador sobre un directorio temporal y devuelve el deck y lo
// que el script escribio en stdout/stderr.
function ejecutar(dir, extraArgs) {
  const out = join(dir, 'deck.json');
  const resultado = generarDeck({
    cards: dir,
    out: out,
    baseUrl: 'https://TU-USUARIO.github.io/tarot-widget/deck/',
    argv: extraArgs || [],
    stdout: [],
    stderr: []
  });
  return { deck: resultado.deck, salida: resultado.stdout, errores: resultado.stderr, out };
}

test('el generador no emite dos cartas con el mismo id', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-00-fool.jpg': PLACEHOLDER,
    'minor-ace-cups.svg': PLACEHOLDER
  });
  try {
    const { deck } = ejecutar(dir);
    const ids = deck.cards.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, 'hay ids duplicados: ' + ids.join(', '));
    assert.equal(deck.cards.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('gana la imagen real frente al placeholder svg cuando ambos existen', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-00-fool.jpg': PLACEHOLDER
  });
  try {
    const { deck } = ejecutar(dir);
    assert.equal(deck.cards.length, 1);
    assert.equal(deck.cards[0].id, 'fool');
    assert.ok(
      deck.cards[0].image.endsWith('major-00-fool.jpg'),
      'deberia ganar el jpg, no ' + deck.cards[0].image
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el generador avisa por stderr cuando descarta un archivo duplicado', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-00-fool.jpg': PLACEHOLDER
  });
  try {
    const { errores } = ejecutar(dir);
    assert.ok(errores.length > 0, 'deberia haber un aviso por stderr');
    const aviso = errores.join('\n');
    assert.match(aviso, /major-00-fool\.jpg/);
    assert.match(aviso, /major-00-fool\.svg/);
    assert.match(aviso, /fool/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el aviso de duplicado nombra el archivo que gana y el que se descarta', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-00-fool.png': PLACEHOLDER
  });
  try {
    const { errores } = ejecutar(dir);
    const aviso = errores.join('\n');
    assert.match(aviso, /major-00-fool\.png/, 'no nombra el archivo ganador');
    assert.match(aviso, /major-00-fool\.svg/, 'no nombra el archivo descartado');
    assert.match(aviso, /imagen real/, 'no explica por que gana el png');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el aviso de duplicado entre dos imagenes reales explica el desempate alfabetico', () => {
  // .jpg y .jpeg son las dos imagenes reales: gana la primera en orden
  // alfabetico, que es "major-00-fool.jpeg" antes que "major-00-fool.jpg".
  const dir = crearDirTemporal({
    'major-00-fool.jpg': PLACEHOLDER,
    'major-00-fool.jpeg': PLACEHOLDER
  });
  try {
    const { errores, deck } = ejecutar(dir);
    const aviso = errores.join('\n');
    assert.match(aviso, /orden alfabetico/, 'no explica el criterio del desempate');
    assert.equal(deck.cards.length, 1);
    assert.ok(deck.cards[0].image.endsWith('major-00-fool.jpeg'), 'gana el jpeg');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el desempate entre dos imagenes reales es determinista', () => {
  const dir = crearDirTemporal({
    'major-00-fool.jpg': PLACEHOLDER,
    'major-00-fool.png': PLACEHOLDER
  });
  try {
    const primera = ejecutar(dir).deck;
    const segunda = ejecutar(dir).deck;
    assert.deepEqual(primera, segunda);
    assert.equal(primera.cards.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el generador avisa por stderr cuando no reconoce un argumento', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores, deck } = ejecutar(dir, ['--baseurl', 'https://mia.github.io/mazo/']);
    assert.ok(errores.length > 0, 'deberia avisar del argumento desconocido');
    assert.match(errores.join('\n'), /--baseurl/);
    // El deck se genera igual: un flag desconocido no debe bloquear.
    assert.equal(deck.cards.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un argumento desconocido no cambia el baseUrl por defecto', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { deck } = ejecutar(dir, ['--baseurl', 'https://mia.github.io/mazo/']);
    assert.equal(deck.baseUrl, 'https://TU-USUARIO.github.io/tarot-widget/deck/');
    assert.ok(deck.cards[0].image.startsWith('https://TU-USUARIO.github.io/tarot-widget/deck/'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un flag conocido sin valor avisa que le falta el valor', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores, deck } = ejecutar(dir, ['--base-url']);
    assert.ok(errores.length > 0, 'deberia avisar del valor que falta');
    assert.match(errores.join('\n'), /--base-url/);
    assert.match(errores.join('\n'), /valor/);
    // El deck se genera igual con el baseUrl por defecto.
    assert.equal(deck.baseUrl, 'https://TU-USUARIO.github.io/tarot-widget/deck/');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los argumentos conocidos no se reportan como desconocidos', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores } = ejecutar(dir, ['--base-url', 'https://mia.github.io/mazo/']);
    assert.equal(errores.length, 0, 'no deberia haber avisos: ' + errores.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el valor de un argumento conocido no se reporta como desconocido', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores } = ejecutar(dir, [
      '--base-url', 'https://mia.github.io/mazo/',
      '--out', join(dir, 'otro.json'),
      '--cards', dir
    ]);
    assert.equal(errores.length, 0, 'no deberia haber avisos: ' + errores.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// El caso normal: el mazo completo de placeholders se genera sin problemas.

test('el mazo completo de placeholders genera 78 cartas sin avisos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tarot-deck-'));
  const cardsDir = join(dir, 'cards');
  try {
    mkdirSync(cardsDir, { recursive: true });
    const archivos = readdirSync(CARDS_DIR);
    for (const f of archivos) {
      copyFileSync(join(CARDS_DIR, f), join(cardsDir, f));
    }
    assert.equal(archivos.length, 78);

    const { deck, errores } = ejecutar(cardsDir);
    assert.equal(deck.cards.length, 78);
    assert.equal(new Set(deck.cards.map((c) => c.id)).size, 78);
    assert.equal(errores.length, 0, 'no deberia haber avisos: ' + errores.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
