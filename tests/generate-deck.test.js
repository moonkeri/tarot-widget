import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
  existsSync,
  readFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { CARDS_DIR, generarDeck } from '../scripts/generate-deck.mjs';
import { CARDS } from '../scripts/card-names.mjs';

// Raiz del repositorio, para lanzar el script como proceso real.
function raiz() {
  return fileURLToPath(new URL('..', import.meta.url));
}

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

// Crea un directorio temporal con las 78 cartas de la tabla (nombres de la
// tabla compartida, extension .svg) y lo devuelve.
//
// Se usa en las pruebas que necesitan un mazo completo para que la unica
// salida posible sea la del script y no el aviso de mazo incompleto.
function crearMazoCompleto() {
  const dir = mkdtempSync(join(tmpdir(), 'tarot-deck-'));
  for (const card of CARDS) {
    writeFileSync(join(dir, card.file), PLACEHOLDER, 'utf8');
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
  // Mazo completo: asi el unico aviso posible seria el de los argumentos.
  const dir = crearMazoCompleto();
  try {
    const { errores } = ejecutar(dir, ['--base-url', 'https://mia.github.io/mazo/']);
    assert.equal(errores.length, 0, 'no deberia haber avisos: ' + errores.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el valor de un argumento conocido no se reporta como desconocido', () => {
  // Mazo completo: asi el unico aviso posible seria el de los argumentos.
  const dir = crearMazoCompleto();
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

// El resumen final: "78 cartas - 78 imagenes - 0 omitidas".

test('el resumen final indica cartas, imagenes y omitidas', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'minor-ace-cups.svg': PLACEHOLDER
  });
  try {
    const { salida } = ejecutar(dir);
    const resumen = salida.join('\n');
    assert.match(resumen, /2 cartas - 2 imagenes - 0 omitidas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el resumen final cuenta como omitidas las imagenes sin nombre valido', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-00-fool.jpg': PLACEHOLDER,
    'nota.txt': 'esto no es una carta'
  });
  try {
    const { salida, deck } = ejecutar(dir);
    const resumen = salida.join('\n');
    // El duplicado no cuenta como imagen, solo el archivo ganador.
    assert.match(resumen, /1 cartas - 1 imagenes - 1 omitidas/);
    assert.equal(deck.cards.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// El mazo incompleto: avisa por stderr pero genera el archivo igualmente.

test('un mazo incompleto avisa por stderr de las cartas que faltan', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores } = ejecutar(dir);
    const aviso = errores.join('\n');
    assert.match(aviso, /faltan 77/);
    // El aviso nombra los NOMBRES DE ARCHIVO que faltan, no los nombres
    // visibles de las cartas: el usuario tiene que saber como llamarlas.
    assert.match(aviso, /major-01-magician/);
    assert.match(aviso, /minor-ace-cups/);
    assert.match(aviso, /major-21-world/);
    // El Loco SI esta: no puede aparecer entre las que faltan.
    assert.ok(!/Faltan[^\n]*major-00-fool/.test(aviso), 'major-00-fool no deberia estar entre las que faltan');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el aviso de cartas que faltan lista TODOS los nombres de archivo, sin truncar', () => {
  // Con un subconjunto conocido se puede comprobar la lista exacta.
  const presentes = ['major-00-fool', 'major-01-magician', 'minor-ace-cups'];
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'major-01-magician.svg': PLACEHOLDER,
    'minor-ace-cups.svg': PLACEHOLDER
  });
  try {
    const { errores } = ejecutar(dir);
    const aviso = errores.join('\n');
    const esperados = CARDS
      .map((c) => c.file.replace(/\.svg$/, ''))
      .filter((base) => !presentes.includes(base));

    assert.equal(esperados.length, 75);
    // La lista completa: sin truncar y sin elipsis.
    assert.ok(!/\.\.\./.test(aviso), 'el aviso no deberia truncar la lista: ' + aviso);
    assert.ok(!/el resto se puede ver/.test(aviso), 'el aviso no deberia remitir a otro fichero');
    for (const base of esperados) {
      assert.ok(aviso.includes(base), 'el aviso no nombra "' + base + '"');
    }
    // Ninguna de las que SI estan puede aparecer entre las que faltan.
    const lineaFaltan = aviso.split('\n').find((l) => l.includes('(sin extension): ')) || '';
    for (const base of presentes) {
      assert.ok(
        !lineaFaltan.includes(base),
        'la carta "' + base + '" no deberia estar entre las que faltan'
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el aviso de cartas que faltan usa los mismos nombres base que el README', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { errores } = ejecutar(dir);
    const aviso = errores.join('\n');
    const readme = readFileSync(join(raiz(), 'README.md'), 'utf8');
    // Cada nombre de archivo que nombra el aviso tiene que poder copiarse
    // tal cual del README.
    const nombrados = aviso
      .split('\n')
      .filter((linea) => linea.includes('(sin extension): '))
      .join(' ')
      .replace(/^.*\(sin extension\): /, '')
      .replace(/\.$/, '')
      .split(/,\s*/)
      .filter(Boolean);
    assert.ok(nombrados.length > 0, 'el aviso deberia listar los nombres que faltan');
    for (const base of nombrados) {
      assert.ok(
        readme.includes(base),
        'el README no lista "' + base + '": el aviso y el README deben usar el mismo nombre'
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un mazo incompleto nombra la diferencia y genera el archivo de todos modos', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { deck, salida, out } = ejecutar(dir);
    assert.equal(deck.cards.length, 1);
    assert.ok(existsSync(out), 'el deck.json deberia haberse escrito');
    const escrito = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(escrito.cards.length, 1);
    // El resumen sale por stdout: el deck incompleto es un dato, no un error.
    assert.match(salida.join('\n'), /1 cartas - 1 imagenes - 0 omitidas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un mazo incompleto con archivos sobrantes avisa de las dos diferencias', () => {
  const dir = crearDirTemporal({
    'major-00-fool.svg': PLACEHOLDER,
    'basura.png': PLACEHOLDER
  });
  try {
    const { errores, salida } = ejecutar(dir);
    const aviso = errores.join('\n');
    assert.match(aviso, /faltan 77/);
    assert.match(salida.join('\n'), /1 cartas - 1 imagenes - 1 omitidas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un mazo incompleto avisa de la diferencia por stderr y no por stdout', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const { salida, errores } = ejecutar(dir);
    assert.match(errores.join('\n'), /faltan 77/, 'stderr no avisa de las que faltan');
    // stdout es el resumen del resultado: no se ensucia con avisos.
    assert.ok(
      !/faltan/i.test(salida.join('\n')),
      'stdout deberia traer solo el resumen: ' + salida.join('\n')
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// El caso limite: 0 cartas validas.

test('sin cartas validas el generador avisa por stderr y devuelve codigo 1', () => {
  const dir = crearDirTemporal({});
  try {
    const resultado = generarDeck({
      cards: dir,
      out: join(dir, 'deck.json'),
      baseUrl: 'https://TU-USUARIO.github.io/tarot-widget/deck/',
      argv: [],
      stdout: [],
      stderr: []
    });
    assert.equal(resultado.exitCode, 1, 'deberia devolver codigo de salida 1');
    assert.match(resultado.stderr.join('\n'), /0 cartas/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sin cartas validas no se escribe ningun deck.json', () => {
  const dir = crearDirTemporal({});
  const out = join(dir, 'deck.json');
  try {
    generarDeck({
      cards: dir,
      out: out,
      baseUrl: 'https://TU-USUARIO.github.io/tarot-widget/deck/',
      argv: [],
      stdout: [],
      stderr: []
    });
    assert.ok(!existsSync(out), 'no deberia haberse escrito el deck.json');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sin cartas validas no se borra el deck.json que ya existia', () => {
  const dir = crearDirTemporal({});
  const out = join(dir, 'deck.json');
  const contenido = '{"version":1,"cards":[{"id":"fool"}]}\n';
  writeFileSync(out, contenido, 'utf8');
  try {
    generarDeck({
      cards: dir,
      out: out,
      baseUrl: 'https://TU-USUARIO.github.io/tarot-widget/deck/',
      argv: [],
      stdout: [],
      stderr: []
    });
    assert.ok(existsSync(out), 'el deck.json anterior deberia seguir en su sitio');
    assert.equal(readFileSync(out, 'utf8'), contenido, 'el deck.json anterior no deberia cambiar');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('con 0 cartas validas el codigo de salida del script es 1', () => {
  const dir = crearDirTemporal({});
  try {
    const resultado = spawnSync(
      process.execPath,
      [join(raiz(), 'scripts', 'generate-deck.mjs'), '--cards', dir, '--out', join(dir, 'deck.json')],
      { encoding: 'utf8' }
    );
    assert.equal(resultado.status, 1, 'el proceso deberia terminar con codigo 1');
    assert.match(resultado.stderr, /0 cartas/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('con un mazo parcial el codigo de salida del script es 0', () => {
  const dir = crearDirTemporal({ 'major-00-fool.svg': PLACEHOLDER });
  try {
    const resultado = spawnSync(
      process.execPath,
      [join(raiz(), 'scripts', 'generate-deck.mjs'), '--cards', dir, '--out', join(dir, 'deck.json')],
      { encoding: 'utf8' }
    );
    assert.equal(resultado.status, 0, 'el proceso deberia terminar con codigo 0');
    assert.ok(existsSync(join(dir, 'deck.json')), 'el deck.json deberia existir');
    assert.match(resultado.stderr, /faltan 77/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// La documentacion del flujo de carga: el README tiene que listar los 78
// nombres de archivo esperados para que el usuario no tenga que adivinar.

test('el README lista los 78 nombres de archivo esperados', () => {
  const readme = readFileSync(join(raiz(), 'README.md'), 'utf8');
  const faltan = [];
  for (const card of CARDS) {
    const base = card.file.replace(/\.svg$/, '');
    if (!readme.includes(base)) faltan.push(base);
  }
  assert.deepEqual(faltan, [], 'el README no lista estos nombres: ' + faltan.join(', '));
});

test('el README explica que hay que actualizar el baseUrl si cambia el repositorio', () => {
  const readme = readFileSync(join(raiz(), 'README.md'), 'utf8');
  assert.match(readme, /baseUrl/);
  assert.match(readme, /npm run deck/);
  assert.match(readme, /TU-USUARIO/);
});
