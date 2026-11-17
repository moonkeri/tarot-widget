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

const W = () => cargar(['deck-logic.js', 'control-logic.js']);

function cargarEn(win, archivo) {
  const src = readFileSync(new URL('../widget/' + archivo, import.meta.url), 'utf8');
  new Function('window', src)(win);
  return win;
}

const FOOL = { cardId: 'fool', name: 'El Loco', image: 'cards/fool.svg' };
const MOON = { cardId: 'moon', name: 'La Luna', image: 'cards/moon.svg' };

test('assignCard asigna a un slot vacio', () => {
  const { TarotControl, TarotDeck } = W();
  const s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  assert.equal(s.slots.n.cardId, 'fool');
  assert.equal(s.slots.n.orientation, 'up');
});

test('assignCard guarda tambien name e image en el slot', () => {
  const { TarotControl, TarotDeck } = W();
  const s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  assert.equal(s.slots.n.name, 'El Loco');
  assert.equal(s.slots.n.image, 'cards/fool.svg');
});

test('assignCard no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotDeck.emptyState('cruz');
  const result = TarotControl.assignCard(original, 'n', FOOL);
  assert.deepEqual(original.slots, {});
  assert.notEqual(result, original);
});

test('assignCard ignora una carta sin cardId', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotDeck.emptyState('cruz');
  const result = TarotControl.assignCard(original, 'n', { name: 'X' });
  assert.deepEqual(result.slots, {});
  assert.equal(result.slots.n, undefined);
});

test('assignCard mueve la carta si el destino esta vacio', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.assignCard(s, 'c', FOOL);
  assert.equal(s.slots.c.cardId, 'fool');
  assert.equal(s.slots.n, undefined);
});

test('assignCard intercambia si el destino ya tiene carta', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'c', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.assignCard(s, 'c', MOON);
  assert.equal(s.slots.c.cardId, 'moon');
  assert.equal(s.slots.o.cardId, 'fool');
});

test('assignCard conserva name e image al intercambiar', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'c', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.assignCard(s, 'c', MOON);
  assert.equal(s.slots.o.name, 'El Loco');
  assert.equal(s.slots.o.image, 'cards/fool.svg');
});

test('assignCard no deja la misma carta en dos slots', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'c', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.assignCard(s, 'c', MOON);
  const ids = Object.values(s.slots).map((x) => x.cardId);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(Object.keys(s.slots).length, 2);
});

test('assignCard no deja la misma carta en dos slots al moverla', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.assignCard(s, 'c', FOOL);
  const ids = Object.values(s.slots).map((x) => x.cardId);
  assert.equal(new Set(ids).size, ids.length);
});

test('assignCard conserva la orientacion del slot al intercambiar', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'c', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.setOrientation(s, 'c', 'down');
  s = TarotControl.assignCard(s, 'c', MOON);
  assert.equal(s.slots.c.orientation, 'down');
  assert.equal(s.slots.o.orientation, 'down');
});

test('assignCard reemplaza la carta del slot si la nueva no esta asignada', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'c', FOOL);
  s = TarotControl.assignCard(s, 'c', MOON);
  assert.equal(s.slots.c.cardId, 'moon');
  assert.equal(s.slots.c.name, 'La Luna');
  assert.equal(s.slots.c.image, 'cards/moon.svg');
});

test('assignCard ignora un slotId que no existe en el layout', () => {
  const { TarotControl, TarotDeck } = W();
  const s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'zzz', FOOL);
  assert.deepEqual(s.slots, {});
});

test('setOrientation cambia up a down', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.setOrientation(s, 'n', 'down');
  assert.equal(s.slots.n.orientation, 'down');
});

test('setOrientation preserva name e image', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.setOrientation(s, 'n', 'down');
  assert.equal(s.slots.n.name, 'El Loco');
  assert.equal(s.slots.n.image, 'cards/fool.svg');
});

test('toggleOrientation alterna up y down', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.toggleOrientation(s, 'n');
  assert.equal(s.slots.n.orientation, 'down');
  s = TarotControl.toggleOrientation(s, 'n');
  assert.equal(s.slots.n.orientation, 'up');
});

test('setOrientation en un slot vacio no hace nada', () => {
  const { TarotControl, TarotDeck } = W();
  const s = TarotControl.setOrientation(TarotDeck.emptyState('cruz'), 'n', 'down');
  assert.deepEqual(s.slots, {});
});

test('setOrientation ignora una orientacion que no es up ni down', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.setOrientation(s, 'n', 'up');
  s = TarotControl.setOrientation(s, 'n', 'lado');
  assert.equal(s.slots.n.orientation, 'up');
});

test('removeCard vacia el slot', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.removeCard(s, 'n');
  assert.equal(s.slots.n, undefined);
});

test('clearSlots borra todas las cartas y conserva el layout', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  s = TarotControl.clearSlots(s);
  assert.deepEqual(s.slots, {});
  assert.equal(s.layout, 'cruz');
});

test('changeLayout cambia el layout y resetea los slots', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.changeLayout(s, 'piramide');
  assert.equal(s.layout, 'piramide');
  assert.deepEqual(s.slots, {});
});

test('changeLayout con layout desconocido no cambia nada', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.changeLayout(s, 'no-existe');
  assert.equal(s.layout, 'cruz');
  assert.ok(s.slots.n);
});

test('cardsInUse lista las cartas ya asignadas', () => {
  const { TarotControl, TarotDeck } = W();
  let s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  s = TarotControl.assignCard(s, 'o', MOON);
  assert.deepEqual(TarotControl.cardsInUse(s).sort(), ['fool', 'moon']);
});

test('slotFor devuelve null si el slot esta vacio', () => {
  const { TarotControl, TarotDeck } = W();
  assert.equal(TarotControl.slotFor(TarotDeck.emptyState('cruz'), 'n'), null);
});

test('slotFor devuelve la carta asignada del slot', () => {
  const { TarotControl, TarotDeck } = W();
  const s = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  assert.equal(TarotControl.slotFor(s, 'n').cardId, 'fool');
});

test('setOrientation no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  TarotControl.setOrientation(original, 'n', 'down');
  assert.equal(original.slots.n.orientation, 'up');
});

test('toggleOrientation no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  TarotControl.toggleOrientation(original, 'n');
  assert.equal(original.slots.n.orientation, 'up');
});

test('removeCard no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  TarotControl.removeCard(original, 'n');
  assert.equal(original.slots.n.cardId, 'fool');
});

test('clearSlots no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  TarotControl.clearSlots(original);
  assert.equal(original.slots.n.cardId, 'fool');
});

test('changeLayout no muta el estado original', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  const result = TarotControl.changeLayout(original, 'piramide');
  assert.equal(original.layout, 'cruz');
  assert.equal(original.slots.n.cardId, 'fool');
  assert.notEqual(result, original);
});

test('changeLayout conserva updatedAt y resetea los slots', () => {
  const { TarotControl, TarotDeck } = W();
  const original = TarotControl.assignCard(TarotDeck.emptyState('cruz'), 'n', FOOL);
  original.updatedAt = 12345;
  const result = TarotControl.changeLayout(original, 'piramide');
  assert.equal(result.layout, 'piramide');
  assert.deepEqual(result.slots, {});
  assert.equal(result.updatedAt, 12345);
});

test('control-logic funciona aunque se cargue antes que deck-logic', () => {
  const win = {};
  cargarEn(win, 'control-logic.js');
  assert.ok(win.TarotControl);
  assert.equal(typeof win.TarotControl.assignCard, 'function');
  cargarEn(win, 'deck-logic.js');
  const s = win.TarotControl.assignCard(win.TarotDeck.emptyState('cruz'), 'n', FOOL);
  assert.equal(s.slots.n.cardId, 'fool');
  assert.equal(s.slots.n.name, 'El Loco');
});
