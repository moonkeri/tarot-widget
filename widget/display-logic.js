(function (global) {
  'use strict';

  // TarotDeck se resuelve de forma perezosa, en el momento de usarlo, y no
  // al evaluar el script. Asi el orden de carga de los scripts del widget no
  // importa: display-logic.js puede pegarse antes que deck-logic.js.
  function deck() {
    return global.TarotDeck;
  }

  function escapeHTML(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findCard(catalog, cardId) {
    if (!catalog) return null;
    for (var i = 0; i < catalog.length; i++) {
      if (catalog[i].id === cardId) return catalog[i];
    }
    return null;
  }

  // La orientacion solo admite 'up' o 'down'. Cualquier otro valor se
  // normaliza a 'up' para que resolveCards y renderHTML nunca discrepen.
  function normalizeOrientation(orientation) {
    return orientation === 'down' ? 'down' : 'up';
  }

  function resolveCards(state, catalog) {
    var Deck = deck();
    if (!Deck) return [];
    var layout = Deck.getLayout(state.layout);
    if (!layout) return [];
    var out = [];
    for (var i = 0; i < layout.slots.length; i++) {
      var slot = layout.slots[i];
      var assigned = state.slots ? state.slots[slot.id] : null;
      if (!assigned) {
        out.push({
          slotId: slot.id,
          col: slot.col,
          row: slot.row,
          label: slot.label,
          cardId: null,
          name: null,
          image: null,
          orientation: 'up',
          missing: false,
          empty: true
        });
        continue;
      }
      // La imagen y el nombre vienen del slot. El catalogo es solo un
      // fallback opcional para el nombre: el display nunca lo necesita.
      var fallback = findCard(catalog, assigned.cardId);
      out.push({
        slotId: slot.id,
        col: slot.col,
        row: slot.row,
        label: slot.label,
        cardId: assigned.cardId,
        name: assigned.name || (fallback ? fallback.name : assigned.cardId),
        image: assigned.image || null,
        orientation: normalizeOrientation(assigned.orientation),
        missing: !assigned.image,
        empty: false
      });
    }
    return out;
  }

  // Estado puro de la carta cuando su imagen no se puede cargar. El nombre
  // viene del estado guardado, por lo que el display no necesita el catalogo.
  function missingCardView(name) {
    return {
      name: name == null ? '' : String(name),
      missing: true
    };
  }

  function renderHTML(state, catalog, opts) {
    opts = opts || {};
    var showSlotLabels = !!opts.showSlotLabels;
    var showOrientation = opts.showOrientation !== false;
    var Deck = deck();
    if (!Deck) return '';
    var resolved = resolveCards(state, catalog);
    var layout = Deck.getLayout(state.layout);
    if (!layout) return '';

    var partes = [];
    for (var i = 0; i < resolved.length; i++) {
      var r = resolved[i];
      var clases = 'slot';
      if (r.empty) clases += ' slot--empty';
      if (r.missing) clases += ' slot--missing';

      var style = 'grid-column:' + r.col + ';grid-row:' + r.row + ';';
      var html = '<div class="' + clases + '" style="' + style + '" data-slot="' + escapeHTML(r.slotId) + '">';

      if (r.empty) {
        html += '</div>';
        partes.push(html);
        continue;
      }

      html += '<div class="card">';
      if (r.missing) {
        html += '<div class="card-img card-img--missing" aria-hidden="true">?</div>';
      } else {
        html += '<img class="card-img' + (r.orientation === 'down' ? ' card-img--down' : '') +
          '" src="' + escapeHTML(r.image) + '" alt="" data-card-image="1" data-card-id="' +
          escapeHTML(r.cardId) + '" />';
      }
      html += '<div class="card-meta">';
      if (showSlotLabels) {
        html += '<span class="card-slot-label">' + escapeHTML(r.label) + '</span>';
      }
      html += '<span class="card-name">' + escapeHTML(r.name) + '</span>';
      if (showOrientation) {
        // r.orientation ya viene normalizada por resolveCards.
        html += '<span class="card-orientation card-orientation--' + r.orientation + '">' +
          (r.orientation === 'down' ? 'DOWN' : 'UP') + '</span>';
      }
      html += '</div></div></div>';
      partes.push(html);
    }
    return partes.join('');
  }

  global.TarotDisplay = {
    resolveCards: resolveCards,
    renderHTML: renderHTML,
    missingCardView: missingCardView,
    escapeHTML: escapeHTML
  };
})(typeof window !== 'undefined' ? window : globalThis);
