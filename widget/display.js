(function (global) {
  'use strict';

  var App = {
    fieldData: null,

    init: function (fieldData) {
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
      var layout = global.TarotDeck.getLayout(state.layout);
      target.style.gridTemplateColumns = 'repeat(' + (layout ? layout.cols : 3) + ', auto)';
      target.style.gridTemplateRows = 'repeat(' + (layout ? layout.rows : 1) + ', auto)';
      var placeholder = document.getElementById('display-placeholder');
      if (placeholder) {
        var vacio = !state.slots || !Object.keys(state.slots).length;
        placeholder.hidden = !(vacio && App.fieldData && App.fieldData.showPlaceholder);
        if (!placeholder.hidden) placeholder.textContent = 'Preparando la tirada...';
      }
    }
  };

  global.TarotDisplayApp = App;
})(typeof window !== 'undefined' ? window : globalThis);
