import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Tests de la capa DOM del panel (control-app.js) y del display (display.js).
// No es codigo de presentacion testeable en Node de forma directa: se
// evalua dentro de un stub minimo de DOM y de SE_API que permite ejercitar
// los caminos de error (store que rechaza, deck que falla), que en el
// navegador se manifestarian como un panel en blanco o silencioso.

// ---------- stub de DOM ----------

function crearEl() {
  return {
    innerHTML: '',
    textContent: '',
    hidden: false,
    style: {},
    attributes: {},
    // Listeners registrados, para poder dispararlos desde el test.
    _listeners: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(tipo, fn) { (this._listeners[tipo] ||= []).push(fn); },
    removeEventListener() {},
    // Dispara un evento como si el usuario interactuase con el elemento.
    disparar(tipo, ev = {}) {
      const objetivo = { target: this, ...ev };
      for (const fn of this._listeners[tipo] || []) fn(objetivo);
    },
    getAttribute(k) { return this.attributes[k] === undefined ? null : this.attributes[k]; },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    closest() { return null; }
  };
}

const IDS = [
  'tarot-root', 'control-panel', 'layout-tabs', 'slots-row', 'deck-search',
  'search-count', 'deck-grid', 'debug-panel', 'tarot-debug', 'display-root',
  'display-layout', 'display-placeholder', 'btn-shuffle', 'btn-clear'
];

// Promesa instrumentada: registra si alguna vez se le engancha un handler
// de rechazo (un segundo argumento de .then, o un .catch). Asi se puede
// comprobar el CONTRATO de manejo de errores de forma determinista, sin
// depender del evento global 'unhandledRejection' ni de su ventana de entrega.
//
// La marca se propaga a las promesas derivadas: un encadenado tipico es
// `p.then(ok).catch(ko)`, donde el handler va a la promesa DERIVADA, no a la
// original. Si solo se mirase la original, un encadenado perfectamente
// manejado pareceria no estarlo.
function promesaRastreada(estado, error) {
  const p = Promise.reject(error);
  const instrumentar = (promesa) => {
    const originalThen = promesa.then.bind(promesa);
    const originalCatch = promesa.catch.bind(promesa);
    promesa.then = (onCumple, onRechaza) => {
      if (typeof onRechaza === 'function') estado.manejo = true;
      return instrumentar(originalThen(onCumple, onRechaza));
    };
    promesa.catch = (onRechaza) => {
      estado.manejo = true;
      return instrumentar(originalCatch(onRechaza));
    };
    return promesa;
  };
  return instrumentar(p);
}

// Crea un contexto de widget con un DOM stub y un SE_API configurable.
function crearContexto(opts = {}) {
  const {
    getRechaza = false,
    setRechaza = false,
    setNoDevuelvePromesa = false,
    deckJson = { cards: [] },
    fetchFalla = false
  } = opts;

  // Rastrea el manejo de los rechazos del store, si se pide.
  const rastreo = { get: { manejo: false }, set: { manejo: false } };

  const ids = {};
  for (const id of IDS) ids[id] = crearEl();
  // El HTML declara control-panel y display-root con el atributo hidden.
  ids['control-panel'].hidden = true;
  ids['display-root'].hidden = true;

  const document = {
    getElementById: (id) => ids[id] || null,
    addEventListener() {},
    createElement: () => crearEl()
  };

  const store = { tarotState: null };
  const llamadas = [];

  const window = {
    SE_API: {
      store: {
        get(k) {
          llamadas.push(['get', k]);
          if (getRechaza) {
            return promesaRastreada(rastreo.get, new Error('store no disponible'));
          }
          return Promise.resolve(store[k]);
        },
        set(k, v) {
          llamadas.push(['set', k, v]);
          if (setRechaza) {
            return promesaRastreada(rastreo.set, new Error('quota exceeded'));
          }
          if (setNoDevuelvePromesa) { store[k] = v; return undefined; }
          store[k] = v;
          return Promise.resolve(v);
        }
      },
      setField(n, v) { llamadas.push(['setField', n, v]); }
    },
    fetch(u) {
      llamadas.push(['fetch', u]);
      if (fetchFalla) return Promise.reject(new Error('network down'));
      return Promise.resolve({ ok: true, json: () => Promise.resolve(deckJson) });
    },
    addEventListener() {}
  };
  window.window = window;

  // Los scripts se cargan en el mismo orden que en el tab JS de SE.
  for (const archivo of [
    'deck-logic.js', 'control-logic.js', 'display-logic.js',
    'display.js', 'control-app.js', 'bootstrap.js'
  ]) {
    const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
    new Function('window', 'document', 'fetch', src)(window, document, window.fetch);
  }

  return { window, document, ids, store, llamadas, rastreo };
}

// Deja correr las microtareas pendientes.
const tick = () => new Promise((r) => setTimeout(r, 0));

const DECK = {
  cards: [
    { id: 'fool', name: 'El Loco', arcana: 'major', suit: null, number: 0, image: 'https://x/fool.svg' },
    { id: 'moon', name: 'La Luna', arcana: 'major', suit: null, number: 17, image: 'https://x/moon.svg' }
  ]
};

// ---------- Finding 1: store.get que rechaza ----------

test('el panel sigue mostrando el deck cuando store.get rechaza', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  // El mazo se descarga y se pinta: el panel NO queda en blanco.
  assert.ok(
    ctx.llamadas.some((c) => c[0] === 'fetch' && c[1] === 'https://x/deck.json'),
    'el deck debe descargarse aunque el store falle'
  );
  assert.ok(
    ctx.ids['deck-grid'].innerHTML.includes('data-card="fool"'),
    'el grid de cartas debe pintarse aunque el store falle'
  );
  assert.ok(ctx.ids['layout-tabs'].innerHTML.includes('data-layout="cruz"'), 'los tabs de layout deben pintarse');
});

test('el panel avisa cuando no puede recuperar la tirada del store', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  const aviso = ctx.ids['search-count'].textContent;
  assert.match(aviso, /No se pudo recuperar la tirada/, 'debe explicar que la tirada no se recupero');
  assert.match(aviso, /store no disponible/, 'debe incluir el motivo del fallo');
  assert.ok(
    ctx.window.__tarotDebug.some((m) => m.includes('No se pudo recuperar la tirada')),
    'el aviso debe quedar en el log de diagnostico'
  );
});

test('el aviso de store caido no lo pisa la carga posterior del mazo', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  // El aviso del store caido debe seguir visible aunque el mazo se haya
  // cargado despues (con cartas omitidas o sin avisos).
  assert.match(
    ctx.ids['search-count'].textContent,
    /No se pudo recuperar la tirada/,
    'el aviso de la tirada no recuperada debe sobrevivir a la carga del mazo'
  );
});

test('un store.get que rechaza deja el estado local en blanco, no corrupto', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  const state = ctx.window.TarotControlApp._state();
  assert.equal(state.layout, 'cruz', 'debe quedarse en el layout activo');
  assert.deepEqual(state.slots, {}, 'los slots deben quedar vacios, no corruptos');
});

test('el panel engancha un handler de rechazo al store.get que falla', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  // Contrato, comprobado de forma determinista: la promesa que devuelve
  // store.get tiene un handler de rechazo enganchado. Si no lo tuviera, el
  // rejection escaparia sin manejar.
  assert.equal(
    ctx.rastreo.get.manejo,
    true,
    'la promesa de store.get debe tener un handler de rechazo enganchado'
  );
});

test('el panel engancha un handler de rechazo al store.set que falla', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();

  assert.equal(
    ctx.rastreo.set.manejo,
    true,
    'la promesa de store.set debe tener un handler de rechazo enganchado'
  );
});

test('el fallo del store.get se surfacea en la UI, no escapa de la cadena', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  // El fallo no escapa: se surfacea en la UI (aviso + log) y la cadena sigue
  // hasta el render final.
  assert.match(ctx.ids['search-count'].textContent, /No se pudo recuperar la tirada/);
  assert.ok(ctx.window.__tarotDebug.some((m) => m.includes('No se pudo recuperar la tirada')));
  assert.ok(ctx.ids['deck-grid'].innerHTML.includes('data-card="fool"'), 'el render final llego a ejecutarse');
});

// ---------- Finding 2: store.set que rechaza ----------

test('el panel no afirma haber guardado cuando store.set rechaza', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();

  const log = ctx.window.__tarotDebug.join('\n');
  assert.ok(
    !log.includes('Estado guardado en'),
    'no se debe afirmar que se guardo cuando la escritura fallo: ' + log
  );
  assert.match(log, /No se pudo guardar el estado/, 'debe avisar del fallo');
  assert.match(log, /quota exceeded/, 'debe incluir el motivo');
});

test('el panel muestra el aviso de no poder guardar en #search-count', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();

  assert.match(
    ctx.ids['search-count'].textContent,
    /No se pudo guardar el estado/,
    'el aviso de guardado debe verse en #search-count'
  );
});

test('el estado local se conserva cuando store.set rechaza', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();

  // El estado en memoria conserva la carta (spec 9): el panel no lo pierde.
  const state = ctx.window.TarotControlApp._state();
  assert.equal(state.slots.n.cardId, 'fool', 'el estado local debe conservarse');
});

test('el aviso de guardado fallido no desaparece al filtrar el mazo', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();
  assert.match(ctx.ids['search-count'].textContent, /No se pudo guardar/);

  // Simula el input del buscador: el aviso de guardado debe tener prioridad
  // sobre el conteo "Mostrando X / N".
  ctx.ids['deck-search'].disparar('input', { target: { value: 'luna' } });
  await tick();
  assert.match(
    ctx.ids['search-count'].textContent,
    /No se pudo guardar/,
    'el aviso de guardado no debe ser pisado por el conteo'
  );
});

test('una escritura confirmada limpia el aviso de error previo', async () => {
  const ctx = crearContexto({ setRechaza: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();
  assert.match(ctx.ids['search-count'].textContent, /No se pudo guardar/);

  // A partir de ahora store.set funciona.
  ctx.window.SE_API.store.set = (k, v) => { ctx.store[k] = v; return Promise.resolve(v); };
  ctx.window.TarotControlApp.onOrientationClick('n', 'down');
  await tick();
  await tick();

  assert.ok(
    ctx.window.__tarotDebug.some((m) => m.includes('Estado guardado en')),
    'una escritura confirmada debe registrarse como guardada'
  );
});

test('store.set que no devuelve promesa no rompe ni afirma un exito falso', async () => {
  const ctx = crearContexto({ setNoDevuelvePromesa: true, deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotControlApp.onSlotClick('n');
  ctx.window.TarotControlApp.onThumbClick('fool');
  await tick();
  await tick();

  const log = ctx.window.__tarotDebug.join('\n');
  assert.ok(!log.includes('Estado guardado en'), 'no se puede afirmar exito sin confirmacion');
  assert.match(log, /no confirmo la escritura/, 'debe avisar de que no hubo confirmacion');
});

// ---------- Hallazgos menores ----------

test('el display aplica el default true de showOrientation si el field no llega', () => {
  const ctx = crearContexto({ deckJson: DECK });
  ctx.window.TarotDisplayApp.init({ storeKey: 'tarotState' });
  ctx.window.TarotDisplayApp.render({
    layout: 'cruz',
    slots: { n: { cardId: 'fool', name: 'El Loco', image: 'https://x/fool.svg', orientation: 'up' } },
    updatedAt: 1
  });
  const html = ctx.ids['display-layout'].innerHTML;
  assert.ok(html.includes('card-orientation--up'), 'el badge UP/DOWN debe salir por defecto');
  assert.ok(html.includes('>UP<'), 'el texto del badge debe salir por defecto');
});

test('el display oculta el badge solo con un false explicito', () => {
  const ctx = crearContexto({ deckJson: DECK });
  ctx.window.TarotDisplayApp.init({ storeKey: 'tarotState', showOrientation: false });
  ctx.window.TarotDisplayApp.render({
    layout: 'cruz',
    slots: { n: { cardId: 'fool', name: 'El Loco', image: 'https://x/fool.svg', orientation: 'up' } },
    updatedAt: 1
  });
  const html = ctx.ids['display-layout'].innerHTML;
  assert.ok(!html.includes('card-orientation'), 'un false explicito debe ocultar el badge');
});

test('el display usa el layout inicial del panel cuando el store esta vacio', () => {
  const ctx = crearContexto({ deckJson: DECK });
  ctx.window.TarotDisplayApp.init({ storeKey: 'tarotState' });
  ctx.window.TarotDisplayApp.render(null);
  assert.equal(
    ctx.ids['display-layout'].style.gridTemplateRows,
    'repeat(3, auto)',
    'con el store vacio el display debe usar el layout inicial (cruz)'
  );
});

test('el CSS no contiene tokens de interpolacion sueltos en comentarios', () => {
  const css = readFileSync(new URL('../widget/styles.css', import.meta.url), 'utf8');
  const permitidos = new Set(['cardWidth', 'cardBorder', 'cardBg', 'textColor', 'gap']);
  const tokens = new Set(css.match(/\{\{[a-zA-Z]*\}\}/g) || []);
  for (const t of tokens) {
    const nombre = t.slice(2, -2);
    assert.ok(permitidos.has(nombre), 'token de interpolacion desconocido: ' + t);
  }
});

test('el field deckError se etiqueta como avisos, no como error', () => {
  const fields = JSON.parse(readFileSync(new URL('../widget/fields.json', import.meta.url), 'utf8'));
  assert.match(fields.deckError.label, /Avisos/);
});

// ---------- Finding A: la constante del layout por defecto ----------

test('TarotDeck.DEFAULT_LAYOUT es un id de layout valido', () => {
  const ctx = crearContexto({ deckJson: DECK });
  const { TarotDeck } = ctx.window;
  assert.equal(typeof TarotDeck.DEFAULT_LAYOUT, 'string');
  assert.ok(TarotDeck.getLayout(TarotDeck.DEFAULT_LAYOUT), 'DEFAULT_LAYOUT debe existir en LAYOUTS');
});

test('TarotDeck.DEFAULT_LAYOUT y FALLBACK_LAYOUT son constantes distintas con distinta funcion', () => {
  const ctx = crearContexto({ deckJson: DECK });
  const { TarotDeck } = ctx.window;
  // DEFAULT_LAYOUT: layout inicial de una tirada vacia pero VALIDA.
  // FALLBACK_LAYOUT: layout de reserva para un estado CORRUPTO.
  assert.ok(TarotDeck.getLayout(TarotDeck.FALLBACK_LAYOUT), 'FALLBACK_LAYOUT debe existir en LAYOUTS');
  assert.notEqual(
    TarotDeck.DEFAULT_LAYOUT,
    TarotDeck.FALLBACK_LAYOUT,
    'los dos fallbacks sirven para cosas distintas y no deben coincidir'
  );
});

test('el panel arranca con el layout por defecto de TarotDeck', async () => {
  const ctx = crearContexto({ deckJson: DECK });
  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  const { TarotDeck } = ctx.window;
  assert.equal(
    ctx.window.TarotControlApp._state().layout,
    TarotDeck.DEFAULT_LAYOUT,
    'el panel debe arrancar con TarotDeck.DEFAULT_LAYOUT'
  );
});

test('el panel y el display usan el mismo layout por defecto', async () => {
  const ctx = crearContexto({ deckJson: DECK });
  const { TarotDeck } = ctx.window;

  ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
  await tick();
  await tick();

  ctx.window.TarotDisplayApp.init({ storeKey: 'tarotState' });
  ctx.window.TarotDisplayApp.render(null);

  // Sin tirada, las dos capas deben usar el MISMO layout: si divergieran,
  // el panel y el display se desincronizarian (el bug del Minor 3).
  const layoutPanel = ctx.window.TarotControlApp._state().layout;
  assert.equal(layoutPanel, TarotDeck.DEFAULT_LAYOUT, 'el panel usa DEFAULT_LAYOUT');

  // El display renderiza las filas del layout por defecto: 'cruz' tiene 3
  // filas, 'tres-fila' tiene 1. Con el store vacio debe ser 'cruz'.
  const layoutDefecto = TarotDeck.getLayout(TarotDeck.DEFAULT_LAYOUT);
  assert.equal(
    ctx.ids['display-layout'].style.gridTemplateRows,
    'repeat(' + layoutDefecto.rows + ', auto)',
    'el display debe usar el layout por defecto'
  );
  assert.notEqual(TarotDeck.DEFAULT_LAYOUT, TarotDeck.FALLBACK_LAYOUT);
});

test('un estado con layout desconocido sigue cayendo al fallback de estado corrupto', () => {
  const ctx = crearContexto({ deckJson: DECK });
  const { TarotDeck } = ctx.window;
  // Este camino NO debe usar DEFAULT_LAYOUT: es el fallback de estado
  // corrupto, no el layout inicial de una tirada vacia.
  const estado = TarotDeck.parseState({ layout: 'no-existe', slots: {}, updatedAt: 0 });
  assert.equal(estado.layout, TarotDeck.FALLBACK_LAYOUT);
  assert.notEqual(estado.layout, TarotDeck.DEFAULT_LAYOUT);
});

test('el layout por defecto no esta escrito a mano en la capa DOM', () => {
  // Si alguien cambia TarotDeck.DEFAULT_LAYOUT, el panel y el display deben
  // seguir sincronizados: ningun archivo de la capa DOM puede escribir el
  // id del layout por defecto a mano.
  const archivos = ['control-app.js', 'display.js', 'bootstrap.js'];
  for (const archivo of archivos) {
    const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
    // Fuera de comentarios, no debe aparecer un id de layout literal.
    const sinComentarios = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const layout of ctxLayouts()) {
      assert.ok(
        !sinComentarios.includes("'" + layout + "'"),
        archivo + ' no debe escribir el layout ' + layout + ' a mano'
      );
    }
  }
});

// Los ids de layout, para el test anterior.
function ctxLayouts() {
  const src = readFileSync(new URL('../widget/deck-logic.js', import.meta.url), 'utf8');
  return [...src.matchAll(/id:\s*'([a-z-]+)'/g)].map((m) => m[1]);
}
