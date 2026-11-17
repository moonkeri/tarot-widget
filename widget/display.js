(function (global) {
  'use strict';

  var App = {
    fieldData: null,

    init: function (fieldData) {
      if (!global.TarotDeck) {
        if (!global.__tarotDebug) global.__tarotDebug = [];
        var message = 'No se pudo iniciar el display: falta deck-logic.js o TarotDeck no esta disponible.';
        global.__tarotDebug.push(message);
        var root = document.getElementById('display-root');
        if (root) {
          var notice = document.createElement('pre');
          notice.className = 'tarot-fatal-error';
          notice.setAttribute('role', 'alert');
          notice.textContent = message;
          root.appendChild(notice);
        }
        return;
      }
      // NO se registra un listener propio de onWidgetLoad: el bootstrap.js
      // es el unico que lo hace y llama a init(fd) una sola vez.
      App.fieldData = fieldData || {};

      // Restaura la tirada en curso desde el store. Sin esto, recargar OBS
      // o cambiar de escena dejaria el display vacio (spec 3.4 y 6.4.1).
      var storeKey = App.fieldData.storeKey || 'tarotState';
      if (global.SE_API && global.SE_API.store) {
        global.SE_API.store.get(storeKey).then(function (value) {
          App.render(value);
        });
      }
      App.render({ layout: global.TarotDeck.DEFAULT_LAYOUT, slots: {}, updatedAt: 0 });

      global.addEventListener('onEventReceived', function (obj) {
        if (obj.detail.listener !== 'kvstore:update') return;
        var data = obj.detail.event && obj.detail.event.data;
        if (!data) return;
        var key = String(data.key || '');
        var storeKey = App.fieldData && App.fieldData.storeKey ? App.fieldData.storeKey : 'tarotState';
        if (key !== 'customWidget.' + storeKey) return;
        App.render(data.value);
      });
    },

    render: function (raw) {
      var state = global.TarotDeck.parseState(raw);
      // parseState(null) cae al fallback de estado CORRUPTO (LAYOUTS[0].id),
      // pero el store vacio no es un estado corrupto: es una tirada vacia pero
      // valida, y su layout es DEFAULT_LAYOUT (el mismo que usa el panel).
      // Asi el display y el panel coinciden siempre, incluso sin tirada.
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        state.layout = global.TarotDeck.DEFAULT_LAYOUT;
      }
      var opts = {
        showSlotLabels: !!(App.fieldData && App.fieldData.showSlotLabels),
        // Solo un false EXPLICITO oculta el badge: si StreamElements no
        // entrega el field (por ejemplo, si el widget se creo antes de que
        // existiera), se aplica el default de fields.json (true).
        // renderHTML usa la misma regla (`opts.showOrientation !== false`).
        showOrientation: !(App.fieldData && App.fieldData.showOrientation === false)
      };
      // catalog = null: el display NUNCA descarga el deck.json.
      // La URL de la imagen y el nombre vienen del slot (spec 3.3).
      var html = global.TarotDisplay.renderHTML(state, null, opts);
      var target = document.getElementById('display-layout');
      if (!target) return;
      target.innerHTML = html;
      App.bindImageFallbacks(target, state);
      var layout = global.TarotDeck.getLayout(state.layout);
      target.style.gridTemplateColumns = 'repeat(' + (layout ? layout.cols : 3) + ', auto)';
      target.style.gridTemplateRows = 'repeat(' + (layout ? layout.rows : 1) + ', auto)';
      var placeholder = document.getElementById('display-placeholder');
      if (placeholder) {
        var vacio = !state.slots || !Object.keys(state.slots).length;
        placeholder.hidden = !(vacio && App.fieldData && App.fieldData.showPlaceholder);
        if (!placeholder.hidden) placeholder.textContent = 'Preparando la tirada...';
      }
    },

    // El DOM escucha el error de carga de cada imagen. Al fallar, la imagen
    // se sustituye por el placeholder disenado y el nombre se vuelve gris.
    // La imagen se retira antes de insertar el placeholder, asi el mismo
    // error no puede volver a dispararse en bucle.
    bindImageFallbacks: function (target, state) {
      if (!target || typeof target.querySelectorAll !== 'function') return;
      var images = target.querySelectorAll('img[data-card-image]');
      for (var i = 0; i < images.length; i++) {
        (function (img) {
          img.addEventListener('error', function () {
            var slot = img.closest ? img.closest('.slot') : null;
            if (!slot) return;
            if (slot.getAttribute('data-image-failed') === '1') return;
            slot.setAttribute('data-image-failed', '1');
            slot.classList.add('slot--missing');

            var placeholder = document.createElement('div');
            placeholder.className = 'card-img card-img--missing';
            placeholder.setAttribute('aria-hidden', 'true');
            placeholder.textContent = '?';
            if (img.parentNode) img.parentNode.replaceChild(placeholder, img);

            var name = slot.querySelector('.card-name');
            if (!name) return;
            var cardId = img.getAttribute('data-card-id');
            var assigned = state && state.slots ? state.slots[slot.getAttribute('data-slot')] : null;
            var storedName = assigned && assigned.name ? assigned.name : cardId;
            if (global.TarotDisplay && global.TarotDisplay.missingCardView) {
              storedName = global.TarotDisplay.missingCardView(storedName).name;
            }
            name.textContent = storedName;
            name.classList.add('card-name--missing');
          }, { once: true });
        })(images[i]);
      }
    }
  };

  global.TarotDisplayApp = App;
})(typeof window !== 'undefined' ? window : globalThis);
