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

test('validateDeck acepta un deck valido', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({ version: 1, cards: CARDS });
  assert.equal(r.ok, true);
  assert.equal(r.cards.length, 4);
  assert.equal(r.errors.length, 0);
});

test('validateDeck rechaza json no parseable', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck('esto no es json');
  assert.equal(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test('validateDeck rechaza cards que no es un array', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({ version: 1, cards: 'nope' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test('validateDeck omite cartas incompletas y las cuenta', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({
    version: 1,
    cards: [
      CARDS[0],
      { id: 'sin-nombre', arcana: 'major', number: 1, image: 'x.svg' },
      { id: 'sin-imagen', name: 'Sin Imagen', arcana: 'major', number: 2 }
    ]
  });
  assert.equal(r.ok, true);
  assert.equal(r.cards.length, 1);
  assert.equal(r.skipped, 2);
  assert.ok(r.errors.length >= 1);
});

test('validateDeck detecta ids duplicados y conserva solo el primero', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({
    version: 1,
    cards: [CARDS[0], { ...CARDS[0], name: 'Duplicado' }]
  });
  assert.equal(r.cards.length, 1);
  assert.equal(r.skipped, 1);
});

test('LAYOUTS contiene los tres layouts con el numero de slots correcto', () => {
  const { LAYOUTS } = cargarDeckLogic();
  assert.deepEqual(LAYOUTS.map((l) => l.id).sort(), ['cruz', 'piramide', 'tres-fila']);
  assert.equal(LAYOUTS.find((l) => l.id === 'tres-fila').slots.length, 3);
  assert.equal(LAYOUTS.find((l) => l.id === 'cruz').slots.length, 5);
  assert.equal(LAYOUTS.find((l) => l.id === 'piramide').slots.length, 3);
});

test('getLayout devuelve null para un id desconocido', () => {
  const { getLayout } = cargarDeckLogic();
  assert.equal(getLayout('no-existe'), null);
  assert.ok(getLayout('cruz'));
});

test('parseState devuelve estado vacio cuando el estado es corrupto', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState('no soy un objeto');
  assert.deepEqual(s.slots, {});
  assert.equal(s.updatedAt, 0);
  assert.ok(s.layout);
});

test('parseState descarta slots con orientacion invalida', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState({
    layout: 'cruz',
    slots: {
      n: { cardId: 'fool', name: 'El Loco', image: 'a.svg', orientation: 'up' },
      o: { cardId: 'moon', name: 'La Luna', image: 'b.svg', orientation: 'sideways' }
    }
  });
  assert.ok(s.slots.n);
  assert.equal(s.slots.o, undefined);
});

test('parseState conserva los slots sin image con image vacio', () => {
  // Un slot sin image se conserva (no se descarta) para que el display pueda
  // pintarlo como placeholder roto (SPEC 9).
  const { parseState } = cargarDeckLogic();
  const s = parseState({
    layout: 'cruz',
    slots: {
      n: { cardId: 'fool', name: 'El Loco', orientation: 'up' }
    }
  });
  assert.ok(s.slots.n);
  assert.equal(s.slots.n.cardId, 'fool');
  assert.equal(s.slots.n.image, '');
});

test('parseState conserva cardId, name, image y orientation', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState({
    layout: 'cruz',
    slots: {
      n: { cardId: 'fool', name: 'El Loco', image: 'cards/fool.svg', orientation: 'down' }
    }
  });
  assert.deepEqual(s.slots.n, {
    cardId: 'fool',
    name: 'El Loco',
    image: 'cards/fool.svg',
    orientation: 'down'
  });
});

test('parseState cae al primer layout si el layout es desconocido', () => {
  const { parseState, LAYOUTS } = cargarDeckLogic();
  const s = parseState({ layout: 'inventado', slots: {} });
  assert.equal(s.layout, LAYOUTS[0].id);
});

test('serializeState solo emite layout, slots y updatedAt', () => {
  const { serializeState } = cargarDeckLogic();
  const out = serializeState({ layout: 'cruz', slots: {}, updatedAt: 5, extra: 'no' });
  assert.deepEqual(Object.keys(out).sort(), ['layout', 'slots', 'updatedAt']);
});

test('emptyState arranca sin slots', () => {
  const { emptyState } = cargarDeckLogic();
  const s = emptyState('piramide');
  assert.equal(s.layout, 'piramide');
  assert.deepEqual(s.slots, {});
});

// Cobertura adicional de las ramas defensivas del brief.
test('emptyState cae al primer layout si el layout es desconocido', () => {
  const { emptyState, LAYOUTS } = cargarDeckLogic();
  assert.equal(emptyState('no-existe').layout, LAYOUTS[0].id);
});

test('validateDeck informa el error exacto cuando cards no es un array', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({ version: 1, cards: 'nope' });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /cards/);
  assert.equal(r.skipped, 0);
});

test('validateDeck informa el error exacto cuando el deck no es un objeto', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck('esto no es json');
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /objeto JSON/);
});

test('parseState descarta los slots sin cardId', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState({
    layout: 'cruz',
    slots: {
      n: { cardId: 'fool', name: 'El Loco', image: 'a.svg', orientation: 'up' },
      x: { name: 'Sin cardId', image: 'b.svg', orientation: 'up' }
    }
  });
  assert.ok(s.slots.n);
  assert.equal(s.slots.x, undefined);
});

test('validateDeck omite cartas sin id aunque tengan name e image', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({
    version: 1,
    cards: [{ name: 'Sin Id', arcana: 'major', number: 1, image: 'x.svg' }]
  });
  assert.equal(r.cards.length, 0);
  assert.equal(r.skipped, 1);
  assert.equal(r.ok, false);
});

test('validateDeck rechaza un deck sin ninguna carta valida', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({ version: 1, cards: [] });
  assert.equal(r.ok, false);
  assert.equal(r.cards.length, 0);
  assert.ok(r.errors.length >= 1);
});

test('parseState normaliza updatedAt no numerico a 0', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState({ layout: 'cruz', slots: {}, updatedAt: 'ayer' });
  assert.equal(s.updatedAt, 0);
  assert.equal(typeof s.updatedAt, 'number');
});

test('parseState ignora slots que no son objetos', () => {
  const { parseState } = cargarDeckLogic();
  const s = parseState({
    layout: 'cruz',
    slots: { n: 'no soy un slot', o: null, c: { cardId: 'moon', orientation: 'down' } }
  });
  assert.equal(s.slots.n, undefined);
  assert.equal(s.slots.o, undefined);
  assert.ok(s.slots.c);
  assert.equal(s.slots.c.cardId, 'moon');
});

test('parseState no falla con valores nulos o indefinidos', () => {
  const { parseState } = cargarDeckLogic();
  for (const raw of [null, undefined, 42, true, ['a']]) {
    const s = parseState(raw);
    assert.deepEqual(s.slots, {});
    assert.equal(s.updatedAt, 0);
    assert.ok(s.layout);
  }
});

test('parseState ignora slots que no son un objeto de slots', () => {
  const { parseState } = cargarDeckLogic();
  // Un array no es un Record de slots: se ignora por completo.
  const s = parseState({
    layout: 'cruz',
    slots: [{ cardId: 'fool', name: 'El Loco', image: 'a.svg', orientation: 'up' }]
  });
  assert.deepEqual(s.slots, {});
});

test('validateDeck normaliza arcana y suit', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({
    version: 1,
    cards: [
      { id: 'fool', name: 'El Loco', arcana: 'major', suit: null, number: 0, image: 'a.svg' },
      { id: 'ace-cups', name: 'As de Copas', arcana: 'minor', suit: 'cups', number: 1, image: 'b.svg' },
      { id: 'raro', name: 'Raro', arcana: 'no-existe', number: 2, image: 'c.svg' }
    ]
  });
  assert.equal(r.cards[0].arcana, 'major');
  assert.equal(r.cards[0].suit, null);
  assert.equal(r.cards[1].arcana, 'minor');
  assert.equal(r.cards[1].suit, 'cups');
  assert.equal(r.cards[2].arcana, 'major');
});

test('validateDeck normaliza number a 0 cuando no es numerico', () => {
  const { validateDeck } = cargarDeckLogic();
  const r = validateDeck({
    version: 1,
    cards: [{ id: 'raro', name: 'Raro', arcana: 'major', number: 'siete', image: 'c.svg' }]
  });
  assert.equal(r.cards[0].number, 0);
  assert.equal(typeof r.cards[0].number, 'number');
});

test('serializeState normaliza updatedAt ausente a 0', () => {
  const { serializeState } = cargarDeckLogic();
  const out = serializeState({ layout: 'cruz', slots: {} });
  assert.equal(out.updatedAt, 0);
  assert.equal(typeof out.updatedAt, 'number');
});

test('serializeState copia los slots con sus cuatro campos', () => {
  const { serializeState } = cargarDeckLogic();
  const out = serializeState({
    layout: 'cruz',
    slots: {
      n: { cardId: 'fool', name: 'El Loco', image: 'cards/fool.svg', orientation: 'down' }
    },
    updatedAt: 7
  });
  assert.deepEqual(out.slots.n, {
    cardId: 'fool',
    name: 'El Loco',
    image: 'cards/fool.svg',
    orientation: 'down'
  });
  assert.equal(out.updatedAt, 7);
});
