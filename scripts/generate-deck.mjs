// Regenera el deck.json a partir de los archivos que hay en deck/cards/.
//
// Es el script que se usa cuando el usuario coloca sus imagenes reales: los
// placeholders SVG se sustituyen por .jpg/.png/.webp (o .svg) y este script
// vuelve a indexarlos.
//
// Uso:
//   node scripts/generate-deck.mjs [--base-url <url>] [--out <ruta>] [--cards <dir>]
//
// Comportamiento:
//   - Con 78 cartas validas: escribe el deck.json y sale con codigo 0.
//   - Con menos de 78: escribe el deck.json igualmente (para poder subir las
//     imagenes de a poco), avisa por stderr de cuantas faltan y por cuales, y
//     sale con codigo 0.
//   - Con 0 cartas validas: NO escribe el deck.json (no se pisa el que ya
//     existia), avisa por stderr y sale con codigo 1.

import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CARDS, CARDS_BY_ID, DEFAULT_BASE_URL, RANKS } from './card-names.mjs';
import { buildDeck, writeDeck } from './deck-format.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const CARDS_DIR = join(RAIZ, 'deck', 'cards');
const DECK_PATH = join(RAIZ, 'deck', 'deck.json');

// Extensiones de imagen admitidas.
const EXTENSIONES = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];

// Flags que el script entiende. Los que llevan valor consumen el argumento
// siguiente, de modo que ese valor no se reporte como flag desconocido.
const FLAGS_CON_VALOR = ['--base-url', '--out', '--cards'];

// Parsea los argumentos opcionales: --base-url <url>, --out <ruta> y --cards <dir>.
// Los argumentos desconocidos se avisan por stderr pero no bloquean: el deck
// se genera igual.
export function parseArgs(argv, avisos) {
  const opts = { baseUrl: DEFAULT_BASE_URL, out: DECK_PATH, cards: CARDS_DIR };
  const ignore = avisos || [];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (FLAGS_CON_VALOR.includes(flag)) {
      if (!argv[i + 1]) {
        // Flag conocido pero sin valor: se avisa y no se consume nada.
        ignore.push('El flag "' + flag + '" necesita un valor; se ha ignorado.');
        continue;
      }
      const valor = argv[++i];
      if (flag === '--base-url') {
        opts.baseUrl = valor;
      } else if (flag === '--out') {
        opts.out = resolve(RAIZ, valor);
      } else {
        opts.cards = resolve(RAIZ, valor);
      }
    } else if (flag.startsWith('--')) {
      ignore.push('Argumento desconocido "' + flag + '": se ha ignorado.');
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

// Desempate entre dos archivos que describen la MISMA carta.
//
// Regla: gana el archivo con extension de imagen real (.jpg, .jpeg, .png,
// .webp) frente al .svg, porque el .svg es el placeholder de desarrollo y la
// imagen raster es la ilustracion final del usuario. Si los dos son del mismo
// tipo, gana el primero en orden alfabetico de nombre de archivo.
//
// La comparacion devuelve un numero positivo si "a" debe ganar, negativo si
// gana "b" y 0 si son equivalentes (nunca ocurre: los nombres son distintos).
export function compararPorPreferencia(a, b) {
  const extA = a.slice(a.lastIndexOf('.')).toLowerCase();
  const extB = b.slice(b.lastIndexOf('.')).toLowerCase();
  const realA = extA !== '.svg';
  const realB = extB !== '.svg';
  if (realA !== realB) return realA ? 1 : -1;
  // Mismo tipo: orden alfabetico, siempre igual para la misma entrada.
  return a < b ? 1 : a > b ? -1 : 0;
}

// Motivo por el que un archivo gana el desempate contra otro.
function motivoGanador(ganador, perdedor) {
  const extGanador = ganador.slice(ganador.lastIndexOf('.')).toLowerCase();
  const extPerdedor = perdedor.slice(perdedor.lastIndexOf('.')).toLowerCase();
  if (extGanador !== '.svg' && extPerdedor === '.svg') {
    return 'imagen real, tiene prioridad sobre el placeholder .svg';
  }
  return 'mismo tipo de imagen, gana el primero en orden alfabetico';
}

// Genera el deck a partir de los archivos de un directorio.
// Devuelve el deck escrito y los avisos de stdout y stderr.
//
// `argv` son los argumentos de linea de comandos: se parsean aqui para que
// las llamadas de prueba y las del CLI compartan exactamente el mismo
// camino (avisos de flags desconocidos incluidos).
export function generarDeck(opts) {
  const errores = opts.stderr || [];
  const salida = opts.stdout || [];
  const avisos = [];

  const args = parseArgs(opts.argv || [], avisos);
  const cardsDir = opts.cards || args.cards;
  const outPath = opts.out || args.out;
  const baseUrl = opts.baseUrl || args.baseUrl;

  // Los avisos de argumentos desconocidos van a stderr.
  for (const aviso of avisos) {
    errores.push(aviso);
  }

  // Se listan TODOS los archivos del directorio: los que no encajan en el
  // patron se reportan y se omiten, para que el usuario vea el problema.
  const archivos = readdirSync(cardsDir).sort();

  const porId = new Map();
  const omitidas = [];

  for (const file of archivos) {
    const parsed = parseFileName(file);
    if (!parsed) {
      omitidas.push(file);
      continue;
    }
    const carta = CARDS_BY_ID.get(parsed.id);
    const card = {
      id: parsed.id,
      // Id desconocido: se deriva el nombre del archivo y se avisa por stdout.
      name: carta ? carta.name : nombreDerivado(parsed.id, file),
      arcana: parsed.arcana,
      suit: parsed.suit,
      number: parsed.number,
      file: file
    };
    if (!carta) {
      salida.push('Aviso: "' + file + '" no esta en la tabla de cartas; se uso un nombre derivado.');
    }

    // Un id no puede repetirse en el deck.json. Si dos archivos describen la
    // misma carta, gana el preferido y el otro se descarta avisando.
    const anterior = porId.get(parsed.id);
    if (!anterior) {
      porId.set(parsed.id, card);
      continue;
    }
    const ganaElNuevo = compararPorPreferencia(file, anterior.file) > 0;
    const ganador = ganaElNuevo ? file : anterior.file;
    const perdedor = ganaElNuevo ? anterior.file : file;
    if (ganaElNuevo) {
      porId.set(parsed.id, card);
    }
    errores.push(
      'Duplicado: "' + anterior.file + '" y "' + file + '" describen la carta "' +
      parsed.id + '". Se usa "' + ganador + '" (' + motivoGanador(ganador, perdedor) +
      ') y se descarta "' + perdedor + '".'
    );
  }

  for (const file of omitidas) {
    salida.push('Omitido "' + file + '": el nombre no encaja en el patron esperado.');
  }

  const cards = Array.from(porId.values());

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

  // Sin ninguna carta valida no se escribe nada: un deck.json vacio dejaria
  // el widget sin mazo y, peor, destrozaria el deck.json bueno que ya
  // existiera. Se avisa y el script termina con codigo de error.
  if (cards.length === 0) {
    const mensaje =
      '0 cartas validas en "' + cardsDir + '": no se ha escrito "' + outPath + '". ' +
      'Comprueba que los archivos se llamen como la tabla de cartas ' +
      '(major-NN-slug, minor-<rank>-<palo>).';
    errores.push(mensaje);
    return { deck: null, stdout: salida, stderr: errores, exitCode: 1 };
  }

  const deck = buildDeck(cards, baseUrl);
  writeDeck(outPath, deck);

  // Resumen: cuantas cartas, cuantas imagenes y cuantos archivos se omitieron.
  const resumen =
    cards.length + ' cartas - ' + cards.length + ' imagenes - ' +
    omitidas.length + ' omitidas';
  salida.push(resumen);

  // El mazo incompleto no es un error: el archivo se genera igualmente para
  // que el usuario pueda subir las imagenes de a poco. Pero se avisa por
  // stderr de la diferencia y de las cartas que faltan.
  //
  // El aviso va solo a stderr: stdout es el resumen del resultado y los
  // avisos de "argumento desconocido" que ya vivian ahi.
  //
  // Se listan los NOMBRES DE ARCHIVO que faltan (sin extension), no los
  // nombres visibles de las cartas: lo que el usuario tiene que saber es como
  // llamar a los archivos que va a subir. Son los mismos nombres que usa la
  // lista del README, para poder copiar de un sitio a otro sin editar nada.
  // La lista no se trunca: como mucho son 78 nombres y el aviso tiene que
  // ser accionable por si mismo, sin remitir a otro fichero.
  const faltantes = cartasFaltantes(cards);
  if (faltantes.length > 0) {
    errores.push(
      'El mazo esta incompleto: ' + cards.length + ' de ' + CARDS.length +
      ' cartas; faltan ' + faltantes.length + '.'
    );
    errores.push(
      'Faltan estos ' + faltantes.length + ' archivos en "' + cardsDir + '" ' +
      '(sin extension): ' + faltantes.join(', ') + '.'
    );
  }

  return { deck: deck, stdout: salida, stderr: errores, exitCode: 0 };
}

// Cartas de la tabla canonica que no tienen ninguna imagen en el directorio.
// Devuelve el nombre base del archivo esperado (sin extension), que es lo
// que el usuario tiene que escribir en disco.
function cartasFaltantes(cards) {
  const presentes = new Set(cards.map((c) => c.id));
  return CARDS
    .filter((c) => !presentes.has(c.id))
    .map((c) => c.file.replace(/\.svg$/, ''));
}

function main() {
  const resultado = generarDeck({
    argv: process.argv.slice(2),
    stdout: [],
    stderr: []
  });

  for (const linea of resultado.stdout) {
    console.log(linea);
  }
  for (const linea of resultado.stderr) {
    console.error(linea);
  }
  return resultado.exitCode || 0;
}

// main() solo se ejecuta cuando el script se invoca directamente: importar el
// modulo (por ejemplo desde una prueba) no debe generar nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
