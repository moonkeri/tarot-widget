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

// Crea un contexto de widget con un DOM stub y un SE_API configurable.
function crearContexto(opts = {}) {
  const {
    getRechaza = false,
    setRechaza = false,
    setNoDevuelvePromesa = false,
    deckJson = { cards: [] },
    fetchFalla = false
  } = opts;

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
          if (getRechaza) return Promise.reject(new Error('store no disponible'));
          return Promise.resolve(store[k]);
        },
        set(k, v) {
          llamadas.push(['set', k, v]);
          if (setRechaza) return Promise.reject(new Error('quota exceeded'));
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

  return { window, document, ids, store, llamadas };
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

test('el panel no lanza rejections sin manejar cuando store.get rechaza', async () => {
  const ctx = crearContexto({ getRechaza: true, deckJson: DECK });
  // Si el rejection de store.get no estuviera manejado, Node lo reportaria
  // como unhandledRejection y este test fallaria.
  const sinManejar = [];
  const listener = (err) => sinManejar.push(err);
  process.on('unhandledRejection', listener);
  try {
    ctx.window.TarotControlApp.init({ storeKey: 'tarotState', deckUrl: 'https://x/deck.json' });
    await tick();
    await tick();
    await tick();
  } finally {
    process.off('unhandledRejection', listener);
  }
  assert.deepEqual(sinManejar.map((e) => e.message), [], 'no debe quedar ningun rejection sin manejar');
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
