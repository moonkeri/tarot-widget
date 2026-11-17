(function (global) {
  'use strict';

  // TarotDeck se resuelve de forma perezosa, en el momento de usarlo, y no
  // al evaluar el script. Asi el orden de carga de los scripts del widget no
  // importa: control-logic.js puede pegarse antes que deck-logic.js.
  function deck() {
    return global.TarotDeck;
  }

  function cloneSlots(slots) {
    var out = {};
    var keys = Object.keys(slots || {});
    for (var i = 0; i < keys.length; i++) {
      var s = slots[keys[i]];
      out[keys[i]] = {
        cardId: s.cardId,
        name: s.name,
        image: s.image,
        orientation: s.orientation
      };
    }
    return out;
  }

  function withSlots(state, slots, layout) {
    return {
      layout: layout === undefined ? state.layout : layout,
      slots: slots,
      updatedAt: state.updatedAt || 0
    };
  }

  function findSlotWithCard(slots, cardId) {
    var keys = Object.keys(slots);
    for (var i = 0; i < keys.length; i++) {
      if (slots[keys[i]].cardId === cardId) return keys[i];
    }
    return null;
  }

  function assignCard(state, slotId, card) {
    var Deck = deck();
    if (!Deck) return state;
    var layout = Deck.getLayout(state.layout);
    if (!layout) return state;
    if (!card || typeof card.cardId !== 'string' || !card.cardId) return state;
    var valid = false;
    for (var i = 0; i < layout.slots.length; i++) {
      if (layout.slots[i].id === slotId) { valid = true; break; }
    }
    if (!valid) return state;

    var slots = cloneSlots(state.slots);
    var origen = findSlotWithCard(slots, card.cardId);
    var destino = slots[slotId];

    if (origen && origen !== slotId) {
      if (destino) {
        // Intercambio: la carta del destino va al origen.
        slots[origen] = {
          cardId: destino.cardId,
          name: destino.name,
          image: destino.image,
          orientation: destino.orientation
        };
      } else {
        // El destino estaba vacio: la carta se mueve y el origen queda vacio.
        delete slots[origen];
      }
    }

    slots[slotId] = {
      cardId: card.cardId,
      name: card.name,
      image: card.image,
      orientation: destino ? destino.orientation : 'up'
    };
    return withSlots(state, slots);
  }

  function setOrientation(state, slotId, orientation) {
    if (orientation !== 'up' && orientation !== 'down') return state;
    var slots = cloneSlots(state.slots);
    if (!slots[slotId]) return state;
    slots[slotId].orientation = orientation;
    return withSlots(state, slots);
  }

  function toggleOrientation(state, slotId) {
    var slots = cloneSlots(state.slots);
    if (!slots[slotId]) return state;
    slots[slotId].orientation = slots[slotId].orientation === 'up' ? 'down' : 'up';
    return withSlots(state, slots);
  }

  function removeCard(state, slotId) {
    var slots = cloneSlots(state.slots);
    if (!slots[slotId]) return state;
    delete slots[slotId];
    return withSlots(state, slots);
  }

  function clearSlots(state) {
    return withSlots(state, {});
  }

  function changeLayout(state, layoutId) {
    var Deck = deck();
    if (!Deck || !Deck.getLayout(layoutId)) return state;
    // Cambiar de layout resetea los slots: los ids de slot no se comparten
    // entre layouts (spec 6.3).
    return withSlots(state, {}, layoutId);
  }

  function slotFor(state, slotId) {
    return state.slots[slotId] || null;
  }

  function cardsInUse(state) {
    var out = [];
    var keys = Object.keys(state.slots || {});
    for (var i = 0; i < keys.length; i++) out.push(state.slots[keys[i]].cardId);
    return out;
  }

  global.TarotControl = {
    assignCard: assignCard,
    setOrientation: setOrientation,
    toggleOrientation: toggleOrientation,
    removeCard: removeCard,
    clearSlots: clearSlots,
    changeLayout: changeLayout,
    slotFor: slotFor,
    cardsInUse: cardsInUse
  };
})(typeof window !== 'undefined' ? window : globalThis);
