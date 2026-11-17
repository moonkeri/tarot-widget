import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function crearEl(id) {
  return {
    id: id,
    hidden: false,
    children: [],
    parentNode: null,
    className: '',
    textContent: '',
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    getAttribute() { return null; },
    setAttribute() {},
    closest() { return null; }
  };
}

function crearContexto(opts = {}) {
  const ids = {};
  for (const id of ['tarot-root', 'control-panel', 'display-root', 'tarot-debug', 'debug-panel']) {
    ids[id] = crearEl(id);
  }
  ids['control-panel'].hidden = true;
  ids['display-root'].hidden = true;
  ids['tarot-debug'].parentNode = ids['control-panel'];
  ids['debug-panel'].parentNode = ids['control-panel'];

  const document = {
    getElementById: (id) => ids[id] || null,
    createElement: () => crearEl(''),
    addEventListener() {}
  };
  const window = {
    addEventListener(tipo, fn) { (this._listeners ||= {})[tipo] = fn; },
    _listeners: {}
  };
  window.window = window;

  const archivos = opts.sinDeck
    ? ['display-logic.js', 'display.js', 'bootstrap.js']
    : ['deck-logic.js', 'display-logic.js', 'display.js', 'bootstrap.js'];
  for (const archivo of archivos) {
    const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
    new Function('window', 'document', src)(window, document);
  }
  return { window, document, ids };
}

function cargarEvento(ctx) {
  ctx.window._listeners.onWidgetLoad({ detail: { fieldData: { mode: 'display' } } });
}

function ancestrosHidden(el) {
  let actual = el.parentNode;
  while (actual) {
    if (actual.hidden) return true;
    actual = actual.parentNode;
  }
  return false;
}

test('el error fatal del display aparece dentro de display-root y es visible', () => {
  const ctx = crearContexto();
  delete ctx.window.TarotDisplayApp;
  cargarEvento(ctx);

  const root = ctx.ids['display-root'];
  const error = root.children.find((child) => child.className.includes('tarot-fatal-error'));
  assert.ok(error, 'debe existir un error fatal en display-root');
  assert.equal(ancestrosHidden(error), false, 'el error no debe estar bajo un ancestro oculto');
  assert.ok(error.textContent.includes('falta display.js'));
});

test('sin TarotDeck el bootstrap no inicializa el display y registra el error', () => {
  const ctx = crearContexto({ sinDeck: true });
  let inicializado = false;
  ctx.window.TarotDisplayApp.init = () => { inicializado = true; };

  cargarEvento(ctx);

  assert.equal(inicializado, false, 'no debe llamar a init sin TarotDeck');
  assert.ok(Array.isArray(ctx.window.__tarotDebug));
  assert.ok(ctx.window.__tarotDebug.some((msg) => msg.includes('TarotDeck')));
  const root = ctx.ids['display-root'];
  const error = root.children.find((child) => child.className.includes('tarot-fatal-error'));
  assert.ok(error, 'debe existir un error fatal en display-root');
  assert.equal(ancestrosHidden(error), false);
});

test('sin TarotDeck el init directo del display no lanza y registra el error', () => {
  const ctx = crearContexto({ sinDeck: true });
  assert.doesNotThrow(() => ctx.window.TarotDisplayApp.init({}));
  assert.ok(Array.isArray(ctx.window.__tarotDebug));
  assert.ok(ctx.window.__tarotDebug.some((msg) => msg.includes('TarotDeck')));
});

test('sin TarotDeck el init directo del panel no lanza y registra el error', () => {
  const ctx = crearContexto({ sinDeck: true });
  const src = readFileSync(new URL('../widget/control-app.js', import.meta.url), 'utf8');
  new Function('window', 'document', src)(ctx.window, ctx.document);
  assert.doesNotThrow(() => ctx.window.TarotControlApp.init({}));
  assert.ok(Array.isArray(ctx.window.__tarotDebug));
  assert.ok(ctx.window.__tarotDebug.some((msg) => msg.includes('TarotDeck')));
});
