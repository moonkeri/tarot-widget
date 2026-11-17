import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function cargar(namespaces) {
  const ctx = { window: {} };
  for (const archivo of namespaces) {
    const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
    new Function('window', src)(ctx.window);
  }
  return ctx.window;
}

// Carga un archivo del widget dentro de una ventana ya existente, para poder
// comprobar que el orden de carga de los scripts no importa.
function cargarEn(win, archivo) {
  const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
  new Function('window', src)(win);
  return win;
}

const W = () => cargar(['deck-logic.js', 'display-logic.js']);

const CATALOG = [
  { id: 'fool', name: 'El Loco', arcana: 'major', suit: null, number: 0, image: 'cards/a.svg' },
  { id: 'moon', name: 'La Luna', arcana: 'major', suit: null, number: 17, image: 'cards/b.svg' }
];

function estado(slots, layout) {
  return { layout: layout || 'cruz', slots: slots, updatedAt: 0 };
}

function slot(cardId, name, image, orientation) {
  return { cardId: cardId, name: name, image: image, orientation: orientation || 'up' };
}

test('resolveCards devuelve una entrada por slot del layout', () => {
  const { TarotDisplay, TarotDeck } = W();
  const res = TarotDisplay.resolveCards(TarotDeck.emptyState('cruz'), null);
  assert.equal(res.length, 5);
});

test('resolveCards usa la image y el name del slot, sin catalogo', () => {
  const { TarotDisplay } = W();
  const res = TarotDisplay.resolveCards(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null
  );
  const norte = res.find((r) => r.slotId === 'n');
  assert.equal(norte.image, 'cards/fool.svg');
  assert.equal(norte.name, 'El Loco');
  assert.equal(norte.missing, false);
});

test('resolveCards marca missing si el slot no tiene image', () => {
  const { TarotDisplay } = W();
  const res = TarotDisplay.resolveCards(
    estado({ n: { cardId: 'fool', name: 'El Loco', orientation: 'up' } }),
    CATALOG
  );
  const norte = res.find((r) => r.slotId === 'n');
  assert.equal(norte.missing, true);
  assert.equal(norte.image, null);
});

test('resolveCards marca empty para slots sin asignar', () => {
  const { TarotDisplay } = W();
  const res = TarotDisplay.resolveCards(estado({}), CATALOG);
  assert.equal(res.filter((r) => r.empty).length, 5);
});

test('resolveCards resuelve la orientacion', () => {
  const { TarotDisplay } = W();
  const res = TarotDisplay.resolveCards(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg', 'down') }),
    null
  );
  assert.equal(res.find((r) => r.slotId === 'n').orientation, 'down');
});

test('renderHTML emite un slot por posicion del layout', () => {
  const { TarotDisplay, TarotDeck } = W();
  const html = TarotDisplay.renderHTML(TarotDeck.emptyState('cruz'), null, {
    showSlotLabels: false,
    showOrientation: false
  });
  assert.equal((html.match(/class="slot/g) || []).length, 5);
});

test('renderHTML reserva el espacio de los slots vacios', () => {
  const { TarotDisplay, TarotDeck } = W();
  const html = TarotDisplay.renderHTML(TarotDeck.emptyState('cruz'), null, {
    showSlotLabels: false,
    showOrientation: false
  });
  assert.ok(html.includes('slot--empty'));
});

test('renderHTML no incluye el nombre de las cartas en slots vacios', () => {
  const { TarotDisplay, TarotDeck } = W();
  const html = TarotDisplay.renderHTML(TarotDeck.emptyState('cruz'), null, {
    showSlotLabels: false,
    showOrientation: false
  });
  assert.ok(!html.includes('El Loco'));
});

test('renderHTML aplica la clase de rotacion solo a la imagen', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg', 'down') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(html.includes('card-img--down'));
  const imgTag = html.match(/<img[^>]*>/)[0];
  assert.ok(imgTag.includes('card-img--down'));
  // la clase de rotacion aparece una sola vez: en la imagen
  assert.equal((html.match(/card-img--down/g) || []).length, 1);
  // la etiqueta que lleva la rotacion es el <img>, no un contenedor: por
  // definición no puede contener el nombre de la carta
  const rotada = html.match(/<[a-zA-Z][^>]*card-img--down[^>]*>/);
  assert.ok(rotada, 'no hay ninguna etiqueta con la clase de rotacion');
  assert.ok(/^<img\b/.test(rotada[0]), 'la rotacion no esta en un <img>');
  assert.ok(!rotada[0].includes('El Loco'));
  // el nombre va en su propio span y aparece una sola vez
  assert.ok(html.includes('<span class="card-name">El Loco</span>'));
  assert.equal((html.match(/El Loco/g) || []).length, 1);
  // el nombre se renderiza despues de la imagen rotada, no dentro
  assert.ok(html.indexOf('El Loco') > html.indexOf(rotada[0]));
});

test('renderHTML muestra el nombre de la carta', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(html.includes('El Loco'));
});

test('renderHTML no incluye la etiqueta del slot cuando showSlotLabels es false', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(!html.includes('Norte'));
});

test('renderHTML incluye la etiqueta del slot cuando showSlotLabels es true', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null,
    { showSlotLabels: true, showOrientation: true }
  );
  assert.ok(html.includes('Norte'));
});

test('renderHTML escapa el nombre de la carta', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('x', '<img src=x onerror=alert(1)>', 'a.svg') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;'));
});

test('renderHTML escapa la url de la imagen', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('x', 'X', 'a.svg" onerror="alert(1)') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(!html.includes('onerror="alert(1)"'));
});

test('renderHTML con catalog null renderiza igual usando el slot', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(html.includes('cards/fool.svg'));
  assert.ok(html.includes('El Loco'));
  assert.ok(!html.includes('slot--missing'));
});

test('renderHTML marca slot--missing cuando falta la image', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: { cardId: 'fool', name: 'El Loco', orientation: 'up' } }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(html.includes('slot--missing'));
});

test('renderHTML marca la imagen para detectar si no carga', () => {
  const { TarotDisplay } = W();
  const html = TarotDisplay.renderHTML(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg') }),
    null,
    { showSlotLabels: false, showOrientation: true }
  );
  assert.ok(html.includes('data-card-image'));
  assert.ok(html.includes('data-card-id="fool"'));
});

test('missingCardView conserva el nombre y marca la carta como ausente', () => {
  const { TarotDisplay } = W();
  const view = TarotDisplay.missingCardView('El Loco');
  assert.equal(view.name, 'El Loco');
  assert.equal(view.missing, true);
});

test('renderHTML posiciona los slots con las coordenadas del layout', () => {
  const { TarotDisplay, TarotDeck } = W();
  const html = TarotDisplay.renderHTML(TarotDeck.emptyState('cruz'), null, {
    showSlotLabels: false,
    showOrientation: false
  });
  assert.ok(html.includes('grid-column: 2') || html.includes('grid-column:2'));
});

test('resolveCards normaliza la orientacion a up o down', () => {
  const { TarotDisplay } = W();
  const res = TarotDisplay.resolveCards(
    estado({ n: slot('fool', 'El Loco', 'cards/fool.svg', 'DOWN') }),
    null
  );
  assert.equal(res.find((r) => r.slotId === 'n').orientation, 'up');
});

test('resolveCards y renderHTML coinciden en la orientacion', () => {
  const { TarotDisplay } = W();
  const st = estado({ n: slot('fool', 'El Loco', 'cards/fool.svg', 'raro') });
  const res = TarotDisplay.resolveCards(st, null);
  const orientacion = res.find((r) => r.slotId === 'n').orientation;
  const html = TarotDisplay.renderHTML(st, null, { showSlotLabels: false, showOrientation: true });
  assert.ok(orientacion === 'up' || orientacion === 'down');
  assert.ok(html.includes('card-orientation--' + orientacion));
});

test('display-logic funciona aunque se cargue antes que deck-logic', () => {
  const win = { };
  cargarEn(win, 'display-logic.js');
  assert.ok(win.TarotDisplay);
  // TarotDeck todavia no existe: display-logic no debe romperse al cargarse
  assert.equal(typeof win.TarotDisplay.resolveCards, 'function');
  cargarEn(win, 'deck-logic.js');
  const res = win.TarotDisplay.resolveCards(
    { layout: 'cruz', slots: { n: slot('fool', 'El Loco', 'cards/fool.svg') }, updatedAt: 0 },
    null
  );
  assert.equal(res.length, 5);
  assert.equal(res.find((r) => r.slotId === 'n').name, 'El Loco');
});
