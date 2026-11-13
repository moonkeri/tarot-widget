// Utilidades compartidas por los dos generadores del mazo.
//
// Vive aparte de `card-names.mjs` porque ese modulo es la tabla de cartas y
// este es el formato de salida: asi cada archivo tiene una sola responsabilidad.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const DECK_VERSION = 1;
export const DECK_NAME = 'Mazo Personal';

// Normaliza el prefijo de las URLs de imagen: siempre termina en "/".
export function normalizeBaseUrl(baseUrl) {
  const base = String(baseUrl == null ? '' : baseUrl).trim();
  if (!base) return '';
  return base.endsWith('/') ? base : base + '/';
}

// URL absoluta de una carta: baseUrl + 'cards/' + archivo.
export function imageUrl(baseUrl, file) {
  return normalizeBaseUrl(baseUrl) + 'cards/' + file;
}

// Construye el objeto deck.json a partir de una lista de cartas.
export function buildDeck(cards, baseUrl) {
  return {
    version: DECK_VERSION,
    deckName: DECK_NAME,
    baseUrl: normalizeBaseUrl(baseUrl),
    cards: cards.map((card) => ({
      id: card.id,
      name: card.name,
      arcana: card.arcana,
      suit: card.suit == null ? null : card.suit,
      number: card.number,
      image: imageUrl(baseUrl, card.file)
    }))
  };
}

// Escribe el deck.json en disco, creando los directorios que falten.
export function writeDeck(outPath, deck) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(deck, null, 2) + '\n', 'utf8');
}
