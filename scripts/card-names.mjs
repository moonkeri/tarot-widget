// Tabla unica de las 78 cartas del tarot (Rider-Waite).
//
// Este modulo es la fuente de verdad: lo importan los dos generadores
// (`generate-placeholders.mjs` y `generate-deck.mjs`) para que los placeholders
// y el `deck.json` nunca puedan divergir.
//
// Convenciones del proyecto: identificadores en ingles, textos visibles en
// espanol y sin acentos.

// Prefijo por defecto de las URLs de imagen del deck.json.
// OJO: es uno de los 2 sitios con "TU-USUARIO" (el otro es widget/fields.json).
// Las URLs del deck.json son SIEMPRE absolutas porque el widget de
// StreamElements se sirve desde streamelements.com, no desde GitHub Pages.
export const DEFAULT_BASE_URL = 'https://TU-USUARIO.github.io/tarot-widget/deck/';

// Ranks de los arcana menores, en orden canonico (number = 1..14).
export const RANKS = [
  { id: 'ace', name: 'As' },
  { id: 'two', name: 'Dos' },
  { id: 'three', name: 'Tres' },
  { id: 'four', name: 'Cuatro' },
  { id: 'five', name: 'Cinco' },
  { id: 'six', name: 'Seis' },
  { id: 'seven', name: 'Siete' },
  { id: 'eight', name: 'Ocho' },
  { id: 'nine', name: 'Nueve' },
  { id: 'ten', name: 'Diez' },
  { id: 'page', name: 'Sota' },
  { id: 'knight', name: 'Caballo' },
  { id: 'queen', name: 'Reina' },
  { id: 'king', name: 'Rey' }
];

// Palos de los arcana menores.
export const SUITS = [
  { id: 'cups', name: 'Copas' },
  { id: 'coins', name: 'Monedas' },
  { id: 'swords', name: 'Espadas' },
  { id: 'wands', name: 'Bastos' }
];

// Los 22 arcana mayores, en su posicion canonica (number = 0..21).
const MAJORS = [
  { id: 'fool', name: 'El Loco' },
  { id: 'magician', name: 'El Mago' },
  { id: 'high-priestess', name: 'La Sacerdotisa' },
  { id: 'empress', name: 'La Emperatriz' },
  { id: 'emperor', name: 'El Emperador' },
  { id: 'hierophant', name: 'El Hierofante' },
  { id: 'lovers', name: 'Los Enamorados' },
  { id: 'chariot', name: 'El Carro' },
  { id: 'strength', name: 'La Fuerza' },
  { id: 'hermit', name: 'El Ermitaño' },
  { id: 'wheel-of-fortune', name: 'La Rueda de la Fortuna' },
  { id: 'justice', name: 'La Justicia' },
  { id: 'hanged-man', name: 'El Colgado' },
  { id: 'death', name: 'La Muerte' },
  { id: 'temperance', name: 'La Templanza' },
  { id: 'devil', name: 'El Diablo' },
  { id: 'tower', name: 'La Torre' },
  { id: 'star', name: 'La Estrella' },
  { id: 'moon', name: 'La Luna' },
  { id: 'sun', name: 'El Sol' },
  { id: 'judgement', name: 'El Juicio' },
  { id: 'world', name: 'El Mundo' }
];

// Los 56 arcana menores: 14 ranks por palo.
// Los ids siguen el orden del plan: copas, monedas, espadas, bastos.
const MINORS = [];
for (const suit of SUITS) {
  for (const rank of RANKS) {
    const number = RANKS.indexOf(rank) + 1;
    MINORS.push({
      id: rank.id + '-' + suit.id,
      name: rank.name + ' de ' + suit.name,
      arcana: 'minor',
      suit: suit.id,
      number: number,
      file: 'minor-' + rank.id + '-' + suit.id + '.svg'
    });
  }
}

export const CARDS = MAJORS.map((major, i) => ({
  id: major.id,
  name: major.name,
  arcana: 'major',
  suit: null,
  number: i,
  file: 'major-' + String(i).padStart(2, '0') + '-' + major.id + '.svg'
})).concat(MINORS);

// Indice por id, para buscar el nombre visible en espanol de una carta.
export const CARDS_BY_ID = new Map(CARDS.map((card) => [card.id, card]));
