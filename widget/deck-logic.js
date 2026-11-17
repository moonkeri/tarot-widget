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

  // Layouts disponibles para colocar las cartas en el display.
  var LAYOUTS = [
    {
      id: 'tres-fila',
      label: '3 en fila',
      cols: 3,
      rows: 1,
      slots: [
        { id: 'a', col: 1, row: 1, label: '1' },
        { id: 'b', col: 2, row: 1, label: '2' },
        { id: 'c', col: 3, row: 1, label: '3' }
      ]
    },
    {
      id: 'cruz',
      label: 'Cruz (5)',
      cols: 3,
      rows: 3,
      slots: [
        { id: 'n', col: 2, row: 1, label: 'Norte' },
        { id: 'o', col: 1, row: 2, label: 'Oeste' },
        { id: 'c', col: 2, row: 2, label: 'Centro' },
        { id: 'e', col: 3, row: 2, label: 'Este' },
        { id: 's', col: 2, row: 3, label: 'Sur' }
      ]
    },
    {
      id: 'piramide',
      label: 'Piramide (3)',
      cols: 3,
      rows: 2,
      slots: [
        { id: 'izq', col: 1, row: 1, label: '1' },
        { id: 'der', col: 2, row: 1, label: '2' },
        { id: 'centro', col: 2, row: 2, label: '3' }
      ]
    }
  ];

  // Layout por defecto: el que se usa cuando NO hay tirada (panel en blanco,
  // store vacio). El panel y el display deben usar SIEMPRE este mismo, para
  // que no se desincronicen entre si.
  //
  // OJO: es distinto del fallback de parseState/emptyState, que es
  // LAYOUTS[0].id. Ese ultimo es el "fallback de estado corrupto": un estado
  // cuyo layout no se reconoce se normaliza a un layout valido cualquiera.
  // Este es el "layout inicial valido": el estado vacio de una tirada.
  var DEFAULT_LAYOUT = 'cruz';

  function getLayout(id) {
    for (var i = 0; i < LAYOUTS.length; i++) {
      if (LAYOUTS[i].id === id) return LAYOUTS[i];
    }
    return null;
  }

  function validateDeck(json) {
    var errors = [];
    var skipped = 0;
    if (typeof json !== 'object' || json === null || Array.isArray(json)) {
      return { ok: false, cards: [], errors: ['El deck.json no es un objeto JSON.'], skipped: 0 };
    }
    if (!Array.isArray(json.cards)) {
      return { ok: false, cards: [], errors: ['El campo "cards" no es un array.'], skipped: 0 };
    }
    var cards = [];
    var seen = {};
    for (var i = 0; i < json.cards.length; i++) {
      var c = json.cards[i];
      var id = c && typeof c.id === 'string' ? c.id.trim() : '';
      var name = c && typeof c.name === 'string' ? c.name.trim() : '';
      var image = c && typeof c.image === 'string' ? c.image.trim() : '';
      if (!id || !name || !image) {
        skipped++;
        errors.push('Carta #' + (i + 1) + ' incompleta (requiere id, name e image).');
        continue;
      }
      if (seen[id]) {
        skipped++;
        errors.push('Id duplicado: "' + id + '".');
        continue;
      }
      seen[id] = true;
      cards.push({
        id: id,
        name: name,
        arcana: c.arcana === 'minor' ? 'minor' : 'major',
        suit: c.suit == null ? null : String(c.suit),
        number: typeof c.number === 'number' ? c.number : 0,
        image: image
      });
    }
    if (!cards.length) {
      errors.push('El deck no contiene ninguna carta valida.');
      return { ok: false, cards: [], errors: errors, skipped: skipped };
    }
    return { ok: true, cards: cards, errors: errors, skipped: skipped };
  }

  // Layout de reserva para un estado CORRUPTO (layout desconocido o
  // invalido). No confundir con DEFAULT_LAYOUT, que es el layout inicial de
  // una tirada vacia pero valida.
  var FALLBACK_LAYOUT = LAYOUTS[0].id;

  function emptyState(layoutId) {
    var layout = getLayout(layoutId) ? layoutId : FALLBACK_LAYOUT;
    return { layout: layout, slots: {}, updatedAt: 0 };
  }

  function parseState(raw) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return emptyState(FALLBACK_LAYOUT);
    }
    var layout = getLayout(raw.layout) ? raw.layout : FALLBACK_LAYOUT;
    var slots = {};
    if (raw.slots && typeof raw.slots === 'object' && !Array.isArray(raw.slots)) {
      var keys = Object.keys(raw.slots);
      for (var i = 0; i < keys.length; i++) {
        var s = raw.slots[keys[i]];
        if (!s || typeof s !== 'object') continue;
        if (typeof s.cardId !== 'string' || !s.cardId) continue;
        if (s.orientation !== 'up' && s.orientation !== 'down') continue;
        // Un slot sin image NO se descarta: se conserva para que el display
        // lo pinte como placeholder roto (SPEC 9). Descartarlo haria
        // inalcanzable el caso "carta no resoluble".
        slots[keys[i]] = {
          cardId: s.cardId,
          name: typeof s.name === 'string' ? s.name : s.cardId,
          image: typeof s.image === 'string' ? s.image : '',
          orientation: s.orientation
        };
      }
    }
    return {
      layout: layout,
      slots: slots,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0
    };
  }

  function serializeState(state) {
    var slots = {};
    var keys = Object.keys(state.slots || {});
    for (var i = 0; i < keys.length; i++) {
      var s = state.slots[keys[i]];
      slots[keys[i]] = {
        cardId: s.cardId,
        name: s.name,
        image: s.image,
        orientation: s.orientation
      };
    }
    return {
      layout: state.layout,
      slots: slots,
      updatedAt: state.updatedAt || 0
    };
  }

  global.TarotDeck = {
    normalize: normalize,
    searchTokens: searchTokens,
    filterCards: searchTokens,
    cardTokens: cardTokens,
    shuffle: shuffle,
    validateDeck: validateDeck,
    LAYOUTS: LAYOUTS,
    // Layout inicial de una tirada vacia pero valida. Lo usan el panel y el
    // display para no desincronizarse.
    DEFAULT_LAYOUT: DEFAULT_LAYOUT,
    // Layout de reserva para un estado corrupto (layout desconocido).
    FALLBACK_LAYOUT: FALLBACK_LAYOUT,
    getLayout: getLayout,
    emptyState: emptyState,
    parseState: parseState,
    serializeState: serializeState
  };
})(typeof window !== 'undefined' ? window : globalThis);
