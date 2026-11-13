(function (global) {
  'use strict';

  var SUIT_LABELS = {
    cups: ['copas', 'copa'],
    coins: ['monedas', 'moneda', 'oro'],
    swords: ['espadas', 'espada'],
    wands: ['bastos', 'basto']
  };

  var ARCANA_LABELS = {
    major: ['mayor', 'mayores'],
    minor: ['menor', 'menores']
  };

  function normalize(s) {
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function cardTokens(card) {
    var out = [normalize(card.name), normalize(card.id)];
    var arcana = ARCANA_LABELS[card.arcana] || [];
    for (var i = 0; i < arcana.length; i++) out.push(arcana[i]);
    var suit = SUIT_LABELS[card.suit] || [];
    for (var j = 0; j < suit.length; j++) out.push(suit[j]);
    return out;
  }

  function searchTokens(cards, query) {
    var tokens = normalize(query).split(' ').filter(Boolean);
    if (!tokens.length) return cards.slice();
    return cards.filter(function (card) {
      var haystack = cardTokens(card).join(' ');
      return tokens.every(function (t) {
        return haystack.indexOf(t) !== -1;
      });
    });
  }

  function shuffle(cards, rng) {
    var rand = typeof rng === 'function' ? rng : Math.random;
    var out = cards.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  global.TarotDeck = {
    normalize: normalize,
    searchTokens: searchTokens,
    filterCards: searchTokens,
    cardTokens: cardTokens,
    shuffle: shuffle
  };
})(typeof window !== 'undefined' ? window : globalThis);
