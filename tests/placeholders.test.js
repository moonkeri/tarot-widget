import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const raiz = new URL('..', import.meta.url).pathname;
const deck = JSON.parse(readFileSync(raiz + 'deck/deck.json', 'utf8'));

test('el deck tiene exactamente 78 cartas', () => {
  assert.equal(deck.cards.length, 78);
});

test('el deck tiene 22 mayores y 56 menores', () => {
  assert.equal(deck.cards.filter((c) => c.arcana === 'major').length, 22);
  assert.equal(deck.cards.filter((c) => c.arcana === 'minor').length, 56);
});

test('cada carta tiene los campos obligatorios', () => {
  for (const c of deck.cards) {
    assert.ok(c.id, 'falta id');
    assert.ok(c.name, 'falta name');
    assert.ok(c.image, 'falta image');
    assert.ok(c.arcana === 'major' || c.arcana === 'minor', 'arcana invalido en ' + c.id);
  }
});

test('los ids son unicos', () => {
  const ids = new Set(deck.cards.map((c) => c.id));
  assert.equal(ids.size, 78);
});

test('cada image es una URL absoluta que termina en .svg', () => {
  for (const c of deck.cards) {
    assert.ok(c.image.startsWith('https://'), c.image + ' no es URL absoluta');
    assert.ok(c.image.includes('/deck/cards/'), c.image + ' no apunta a deck/cards/');
    assert.ok(c.image.endsWith('.svg'), c.image + ' no termina en .svg');
  }
});

test('cada image apunta a un archivo que existe localmente', () => {
  for (const c of deck.cards) {
    const archivo = c.image.split('/deck/')[1];
    assert.ok(existsSync(raiz + 'deck/' + archivo), 'no existe ' + archivo);
  }
});

test('el deck declara un baseUrl', () => {
  assert.ok(typeof deck.baseUrl === 'string' && deck.baseUrl.length > 0);
  assert.ok(deck.baseUrl.endsWith('/'));
});

test('las 4 suit tienen 14 cartas cada una', () => {
  for (const suit of ['cups', 'coins', 'swords', 'wands']) {
    assert.equal(deck.cards.filter((c) => c.suit === suit).length, 14);
  }
});

test('cada placeholder svg es un archivo svg valido', () => {
  const archivos = readdirSync(raiz + 'deck/cards');
  assert.equal(archivos.length, 78);
  for (const f of archivos) {
    assert.ok(f.endsWith('.svg'), f + ' no es svg');
    const contenido = readFileSync(raiz + 'deck/cards/' + f, 'utf8');
    assert.ok(contenido.includes('<svg'), f + ' no contiene <svg>');
  }
});
