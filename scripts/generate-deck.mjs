// Regenera el deck.json a partir de los archivos que hay en deck/cards/.
//
// Es el script que se usa cuando el usuario coloca sus imagenes reales: los
// placeholders SVG se sustituyen por .jpg/.png/.webp (o .svg) y este script
// vuelve a indexarlos.
//
// Uso:
//   node scripts/generate-deck.mjs [--base-url <url>] [--out <ruta>] [--cards <dir>]

import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CARDS, CARDS_BY_ID, DEFAULT_BASE_URL, RANKS } from './card-names.mjs';
import { buildDeck, writeDeck } from './deck-format.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CARDS_DIR = join(RAIZ, 'deck', 'cards');
const DECK_PATH = join(RAIZ, 'deck', 'deck.json');

// Extensiones de imagen admitidas.
const EXTENSIONES = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];

// Parsea los argumentos opcionales: --base-url <url>, --out <ruta> y --cards <dir>.
export function parseArgs(argv) {
  const opts = { baseUrl: DEFAULT_BASE_URL, out: DECK_PATH, cards: CARDS_DIR };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base-url' && argv[i + 1]) {
      opts.baseUrl = argv[++i];
    } else if (argv[i] === '--out' && argv[i + 1]) {
      opts.out = resolve(RAIZ, argv[++i]);
    } else if (argv[i] === '--cards' && argv[i + 1]) {
      opts.cards = resolve(RAIZ, argv[++i]);
    }
  }
  return opts;
}

// Deduce arcana, suit, number e id del nombre del archivo.
// Devuelve null si el nombre no encaja en ninguno de los dos patrones.
export function parseFileName(file) {
  const punto = file.lastIndexOf('.');
  if (punto <= 0) return null;
  const ext = file.slice(punto).toLowerCase();
  if (!EXTENSIONES.includes(ext)) return null;
  const base = file.slice(0, punto);

  // major-NN-slug -> arcana major, number = NN, id = slug.
  const mayor = /^major-(\d{2})-(.+)$/.exec(base);
  if (mayor) {
    return {
      arcana: 'major',
      suit: null,
      number: Number(mayor[1]),
      id: mayor[2]
    };
  }

  // minor-<rank>-<suit> -> arcana minor, suit, number = indice del rank (1..14).
  const menor = /^minor-(.+)-([a-z]+)$/.exec(base);
  if (menor) {
    const rank = RANKS.findIndex((r) => r.id === menor[1]);
    if (rank === -1) return null;
    return {
      arcana: 'minor',
      suit: menor[2],
      number: rank + 1,
      id: menor[1] + '-' + menor[2]
    };
  }

  return null;
}

// Nombre visible derivado del id, para cartas que no estan en la tabla.
export function nombreDerivado(id, file) {
  const partes = id.split('-');
  const texto = partes
    .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
    .join(' ');
  return texto || file;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  // Se listan TODOS los archivos del directorio: los que no encajan en el
  // patron se reportan y se omiten, para que el usuario vea el problema.
  const archivos = readdirSync(opts.cards).sort();

  const cards = [];
  const omitidas = [];

  for (const file of archivos) {
    const parsed = parseFileName(file);
    if (!parsed) {
      omitidas.push(file);
      continue;
    }
    const carta = CARDS_BY_ID.get(parsed.id);
    cards.push({
      id: parsed.id,
      // Id desconocido: se deriva el nombre del archivo y se avisa por stdout.
      name: carta ? carta.name : nombreDerivado(parsed.id, file),
      arcana: parsed.arcana,
      suit: parsed.suit,
      number: parsed.number,
      file: file
    });
    if (!carta) {
      console.log('Aviso: "' + file + '" no esta en la tabla de cartas; se uso un nombre derivado.');
    }
  }

  for (const file of omitidas) {
    console.log('Omitido "' + file + '": el nombre no encaja en el patron esperado.');
  }

  // Orden canonico de la tabla compartida, para que el deck.json sea
  // identico lo escriba quien lo escriba. Las cartas que no estan en la tabla
  // van al final, por id.
  cards.sort((a, b) => {
    const ia = CARDS.findIndex((c) => c.id === a.id);
    const ib = CARDS.findIndex((c) => c.id === b.id);
    if (ia === -1 && ib === -1) return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  writeDeck(opts.out, buildDeck(cards, opts.baseUrl));

  console.log(cards.length + ' cartas escritas en ' + opts.out);
  if (omitidas.length) {
    console.log(omitidas.length + ' archivo(s) omitido(s).');
  }
}

// main() solo se ejecuta cuando el script se invoca directamente: importar el
// modulo (por ejemplo desde una prueba) no debe generar nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
