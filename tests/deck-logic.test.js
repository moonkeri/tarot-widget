import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// El archivo del widget es un script clasico (no ESM) porque se carga en el
// sandbox de StreamElements con <script src>. Para testearlo en Node se
// evalua en un contexto con `window` simulado.
function cargarDeckLogic() {
  const src = readFileSync(new URL('../widget/deck-logic.js', import.meta.url), 'utf8');
  const ctx = { window: {} };
  const fn = new Function('window', src);
  fn(ctx.window);
  return ctx.window.TarotDeck;
}

const CARDS = [
  { id: 'fool', name: 'El Loco', arcana: 'major', suit: null, number: 0, image: 'a.svg' },
  { id: 'moon', name: 'La Luna', arcana: 'major', suit: null, number: 17, image: 'b.svg' },
  { id: 'ace-cups', name: 'As de Copas', arcana: 'minor', suit: 'cups', number: 1, image: 'c.svg' },
  { id: 'queen-swords', name: 'Reina de Espadas', arcana: 'minor', suit: 'swords', number: 12, image: 'd.svg' }
];

test('normalize quita acentos, baja a minusculas y colapsa separadores', () => {
  const { normalize } = cargarDeckLogic();
  assert.equal(normalize('La Luna'), 'la luna');
  assert.equal(normalize('AS DE COPAS'), 'as de copas');
  assert.equal(normalize('as-de-copas'), 'as de copas');
  assert.equal(normalize('  El   Loco  '), 'el loco');
});

test('searchTokens encuentra por nombre sin acentos', () => {
  const { searchTokens } = cargarDeckLogic();
  const res = searchTokens(CARDS, 'luna');
  assert.deepEqual(res.map((c) => c.id), ['moon']);
});

test('searchTokens encuentra por nombre con acentos', () => {
  const { searchTokens } = cargarDeckLogic();
  const res = searchTokens(CARDS, 'Luna');
  assert.deepEqual(res.map((c) => c.id), ['moon']);
});

test('searchTokens encuentra por suit traducido', () => {
  const { searchTokens } = cargarDeckLogic();
  assert.deepEqual(searchTokens(CARDS, 'copas').map((c) => c.id), ['ace-cups']);
  assert.deepEqual(searchTokens(CARDS, 'espadas').map((c) => c.id), ['queen-swords']);
});

test('searchTokens encuentra por arcana traducido', () => {
  const { searchTokens } = cargarDeckLogic();
  assert.equal(searchTokens(CARDS, 'mayor').length, 2);
  assert.equal(searchTokens(CARDS, 'menor').length, 2);
});

test('searchTokens exige que todos los tokens coincidan', () => {
  const { searchTokens } = cargarDeckLogic();
  assert.deepEqual(searchTokens(CARDS, 'luna llena').map((c) => c.id), []);
  assert.deepEqual(searchTokens(CARDS, 'reina espadas').map((c) => c.id), ['queen-swords']);
});

test('searchTokens con query vacia devuelve todas las cartas', () => {
  const { searchTokens } = cargarDeckLogic();
  assert.equal(searchTokens(CARDS, '').length, 4);
  assert.equal(searchTokens(CARDS, '   ').length, 4);
});

test('searchTokens encuentra por id', () => {
  const { searchTokens } = cargarDeckLogic();
  assert.deepEqual(searchTokens(CARDS, 'ace-cups').map((c) => c.id), ['ace-cups']);
});

test('filterCards es un alias de searchTokens', () => {
  const { filterCards, searchTokens } = cargarDeckLogic();
  assert.equal(filterCards, searchTokens);
  assert.deepEqual(filterCards(CARDS, 'luna').map((c) => c.id), ['moon']);
});

test('shuffle conserva el mismo multiset de cartas', () => {
  const { shuffle } = cargarDeckLogic();
  const barajado = shuffle(CARDS);
  assert.equal(barajado.length, CARDS.length);
  assert.deepEqual(
    barajado.map((c) => c.id).sort(),
    CARDS.map((c) => c.id).sort()
  );
});

test('shuffle no muta el array original', () => {
  const { shuffle } = cargarDeckLogic();
  const copia = CARDS.map((c) => c.id);
  shuffle(CARDS);
  assert.deepEqual(CARDS.map((c) => c.id), copia);
});

test('shuffle con rng determinista produce un orden reproducible', () => {
  const { shuffle } = cargarDeckLogic();
  // rng fijo: siempre devuelve 0
  const rng = () => 0;
  const a = shuffle(CARDS, rng).map((c) => c.id);
  const b = shuffle(CARDS, rng).map((c) => c.id);
  assert.deepEqual(a, b);
});
