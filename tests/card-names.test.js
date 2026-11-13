import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CARDS, CARDS_BY_ID, DEFAULT_BASE_URL, RANKS, SUITS } from '../scripts/card-names.mjs';
import { buildDeck, imageUrl, normalizeBaseUrl } from '../scripts/deck-format.mjs';
import { parseFileName, parseArgs } from '../scripts/generate-deck.mjs';

// La tabla compartida es la fuente de verdad de los dos generadores.

test('la tabla compartida tiene exactamente 78 cartas', () => {
  assert.equal(CARDS.length, 78);
});

test('la tabla compartida tiene 22 mayores y 56 menores', () => {
  assert.equal(CARDS.filter((c) => c.arcana === 'major').length, 22);
  assert.equal(CARDS.filter((c) => c.arcana === 'minor').length, 56);
});

test('los ids de la tabla compartida son unicos', () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, 78);
});

test('los nombres de archivo de la tabla compartida son unicos', () => {
  assert.equal(new Set(CARDS.map((c) => c.file)).size, 78);
});

test('los mayores tienen number de 0 a 21 en el orden canonico', () => {
  const mayores = CARDS.filter((c) => c.arcana === 'major');
  mayores.forEach((c, i) => {
    assert.equal(c.number, i);
    assert.equal(c.suit, null);
    assert.equal(c.file, 'major-' + String(i).padStart(2, '0') + '-' + c.id + '.svg');
  });
});

test('el nombre de un mayor sale de la tabla del plan', () => {
  assert.equal(CARDS_BY_ID.get('fool').name, 'El Loco');
  assert.equal(CARDS_BY_ID.get('high-priestess').name, 'La Sacerdotisa');
  assert.equal(CARDS_BY_ID.get('wheel-of-fortune').name, 'La Rueda de la Fortuna');
  assert.equal(CARDS_BY_ID.get('hanged-man').name, 'El Colgado');
  assert.equal(CARDS_BY_ID.get('world').name, 'El Mundo');
});

test('cada palo tiene los 14 ranks con number de 1 a 14', () => {
  for (const suit of SUITS) {
    const cartas = CARDS.filter((c) => c.suit === suit.id);
    assert.equal(cartas.length, 14);
    cartas.forEach((c, i) => {
      assert.equal(c.number, i + 1);
      assert.equal(c.arcana, 'minor');
      assert.equal(c.file, 'minor-' + RANKS[i].id + '-' + suit.id + '.svg');
    });
  }
});

test('el nombre de un menor combina rank y palo en espanol', () => {
  assert.equal(CARDS_BY_ID.get('ace-cups').name, 'As de Copas');
  assert.equal(CARDS_BY_ID.get('queen-swords').name, 'Reina de Espadas');
  assert.equal(CARDS_BY_ID.get('knight-wands').name, 'Caballo de Bastos');
  assert.equal(CARDS_BY_ID.get('king-coins').name, 'Rey de Monedas');
  assert.equal(CARDS_BY_ID.get('page-swords').name, 'Sota de Espadas');
});

test('el baseUrl por defecto es una URL de GitHub Pages terminada en barra', () => {
  assert.ok(DEFAULT_BASE_URL.startsWith('https://'));
  assert.ok(DEFAULT_BASE_URL.endsWith('/'));
  assert.ok(DEFAULT_BASE_URL.includes('TU-USUARIO'));
});

// Formato del deck.json.

test('normalizeBaseUrl anade la barra final que falta', () => {
  assert.equal(normalizeBaseUrl('https://x.github.io/deck'), 'https://x.github.io/deck/');
  assert.equal(normalizeBaseUrl('https://x.github.io/deck/'), 'https://x.github.io/deck/');
  assert.equal(normalizeBaseUrl('  https://x.github.io/deck  '), 'https://x.github.io/deck/');
});

test('imageUrl concatena el baseUrl con cards/ y el archivo', () => {
  assert.equal(
    imageUrl('https://x.github.io/deck/', 'major-00-fool.svg'),
    'https://x.github.io/deck/cards/major-00-fool.svg'
  );
});

test('buildDeck produce un deck con version, deckName, baseUrl y cards', () => {
  const deck = buildDeck(CARDS, DEFAULT_BASE_URL);
  assert.equal(deck.version, 1);
  assert.equal(deck.deckName, 'Mazo Personal');
  assert.equal(deck.baseUrl, DEFAULT_BASE_URL);
  assert.equal(deck.cards.length, 78);
  assert.deepEqual(Object.keys(deck.cards[0]).sort(), [
    'arcana', 'id', 'image', 'name', 'number', 'suit'
  ]);
});

test('buildDeck genera URLs de imagen absolutas', () => {
  const deck = buildDeck(CARDS, DEFAULT_BASE_URL);
  for (const c of deck.cards) {
    assert.ok(c.image.startsWith('https://'), c.image + ' no es URL absoluta');
    assert.ok(c.image.includes('/deck/cards/'));
  }
});

// Parseo de los nombres de archivo (lo usara el usuario con sus imagenes reales).

test('parseFileName deduce arcana, number e id de un mayor', () => {
  assert.deepEqual(parseFileName('major-00-fool.svg'), {
    arcana: 'major', suit: null, number: 0, id: 'fool'
  });
  assert.deepEqual(parseFileName('major-21-world.jpg'), {
    arcana: 'major', suit: null, number: 21, id: 'world'
  });
});

test('parseFileName deduce arcana, suit, number e id de un menor', () => {
  assert.deepEqual(parseFileName('minor-ace-cups.svg'), {
    arcana: 'minor', suit: 'cups', number: 1, id: 'ace-cups'
  });
  assert.deepEqual(parseFileName('minor-king-wands.png'), {
    arcana: 'minor', suit: 'wands', number: 14, id: 'king-wands'
  });
});

test('parseFileName acepta todas las extensiones de imagen', () => {
  for (const ext of ['.jpg', '.jpeg', '.png', '.webp', '.svg']) {
    assert.ok(parseFileName('major-00-fool' + ext), ext + ' deberia aceptarse');
  }
});

test('parseFileName rechaza los archivos que no encajan en el patron', () => {
  assert.equal(parseFileName('archivo-raro.txt'), null);
  assert.equal(parseFileName('major-00-fool'), null);
  assert.equal(parseFileName('minor-joker-cups.svg'), null);
  assert.equal(parseFileName('carta.png'), null);
});

test('parseArgs usa el baseUrl y el destino por defecto', () => {
  const opts = parseArgs([]);
  assert.equal(opts.baseUrl, DEFAULT_BASE_URL);
  assert.ok(opts.out.endsWith('deck/deck.json'));
  assert.ok(opts.cards.endsWith('deck/cards'));
});

test('parseArgs acepta --base-url, --out y --cards', () => {
  const opts = parseArgs([
    '--base-url', 'https://mia.github.io/mazo/',
    '--out', '/tmp/mazo.json',
    '--cards', '/tmp/mazos'
  ]);
  assert.equal(opts.baseUrl, 'https://mia.github.io/mazo/');
  assert.equal(opts.out, '/tmp/mazo.json');
  assert.equal(opts.cards, '/tmp/mazos');
});
