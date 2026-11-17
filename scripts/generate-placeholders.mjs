// Genera los 78 placeholders SVG de las cartas y el deck.json de desarrollo.
//
// Los placeholders son SOLO de desarrollo: sirven para calibrar tamanhos,
// contraste y posiciones en OBS. Se sustituyen por las ilustraciones reales
// en la Task 9.
//
// Uso:
//   node scripts/generate-placeholders.mjs [--base-url <url>] [--out <ruta>]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CARDS, DEFAULT_BASE_URL } from './card-names.mjs';
import { buildDeck, writeDeck } from './deck-format.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CARDS_DIR = join(RAIZ, 'deck', 'cards');
const DECK_PATH = join(RAIZ, 'deck', 'deck.json');

// Color de fondo por arcano y palo: el placeholder tiene que ser distinguible
// de un vistazo mientras se calibra el diseño.
const COLORES_FONDO = {
  major: '#1a1a2e',
  minor: '#14263d'
};

const COLORES_PALO = {
  cups: '#2e6f7e',
  coins: '#7a6320',
  swords: '#3d4d63',
  wands: '#7a3d24'
};

const COLOR_BORDE = '#c9a227';
const COLOR_TEXTO = '#f5f5f5';
const COLOR_SUBTITULO = '#c9a227';

const FUENTE = 'Georgia, serif';

// Parsea los argumentos opcionales: --base-url <url> y --out <ruta>.
export function parseArgs(argv) {
  const opts = { baseUrl: DEFAULT_BASE_URL, out: DECK_PATH };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base-url' && argv[i + 1]) {
      opts.baseUrl = argv[++i];
    } else if (argv[i] === '--out' && argv[i + 1]) {
      opts.out = resolve(RAIZ, argv[++i]);
    }
  }
  return opts;
}

// Escapa los caracteres que rompen el XML dentro de un nodo de texto.
function escaparXml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Devuelve el SVG placeholder de una carta.
export function buildSvg(card) {
  const fondo = card.arcana === 'minor' && card.suit
    ? COLORES_PALO[card.suit] || COLORES_FONDO.minor
    : COLORES_FONDO[card.arcana] || COLORES_FONDO.major;

  const titulo = escaparXml(card.name.toUpperCase());
  const subtitulo = card.arcana === 'major'
    ? 'MAYOR'
    : 'MENOR';

  // Los nombres largos no caben con el tamano estandar.
  const tamano = card.name.length > 14 ? 32 : 42;

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1000" viewBox="0 0 600 1000">',
    '  <rect width="600" height="1000" fill="' + fondo + '" stroke="' + COLOR_BORDE + '" stroke-width="8"/>',
    '  <text x="300" y="480" font-family="' + FUENTE + '" font-size="' + tamano + '" fill="' + COLOR_TEXTO + '" text-anchor="middle">' + titulo + '</text>',
    '  <text x="300" y="540" font-family="' + FUENTE + '" font-size="28" fill="' + COLOR_SUBTITULO + '" text-anchor="middle">' + subtitulo + '</text>',
    '</svg>',
    ''
  ].join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  mkdirSync(CARDS_DIR, { recursive: true });
  for (const card of CARDS) {
    writeFileSync(join(CARDS_DIR, card.file), buildSvg(card), 'utf8');
  }

  writeDeck(opts.out, buildDeck(CARDS, opts.baseUrl));

  console.log(CARDS.length + ' placeholders generados en deck/cards/');
  console.log('deck/deck.json escrito');
  if (opts.out !== DECK_PATH) {
    console.log('Deck.json escrito en ' + opts.out);
  }
}

// main() solo se ejecuta cuando el script se invoca directamente: importar el
// modulo (por ejemplo desde una prueba) no debe generar nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
