(function (global) {
  'use strict';

  // Capa DOM del panel de control. Toda la mutacion de estado pasa por
  // TarotControl.* (logica pura); aqui solo se pinta, se escuchan clics y
  // se escribe el estado completo en SE_API.store.
  //
  // init(fieldData) NO registra su propio listener de onWidgetLoad: el
  // bootstrap.js es el unico que lo hace y llama a init(fd) una sola vez.

  var App = {
    fieldData: null,
    state: null,
    catalog: [],
    // Slot en edicion: destino de las clicks en las thumbnails. Es el
    // ultimo slot clickeado o el elegido con el boton de asignar.
    selectedSlot: null,
    // Filtro de texto en memoria de la sesion (no se persiste).
    filterText: '',
    // Orden visual del mazo (lo cambia el boton Barajar).
    order: [],
    // Aviso a mostrar en #search-count (deck invalido o cartas omitidas).
    notice: '',
    // Error al guardar en el store. Tiene prioridad sobre `notice` y no se
    // borra al filtrar: el estado local puede no estar en el store.
    saveError: '',
    // No se pudo recuperar la tirada del store. Tambien persistente: el
    // aviso del deck, al cargarse, no debe taparlo.
    restoreError: ''
  };

  // ---------- utilidades ----------

  function byId(id) {
    return document.getElementById(id);
  }

  function deck() {
    return global.TarotDeck;
  }

  function control() {
    return global.TarotControl;
  }

  function escapeHTML(s) {
    if (global.TarotDisplay && global.TarotDisplay.escapeHTML) {
      return global.TarotDisplay.escapeHTML(s);
    }
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- diagnostico ----------

  function log(message) {
    if (!global.__tarotDebug) global.__tarotDebug = [];
    global.__tarotDebug.push(message);
    var pre = byId('tarot-debug');
    if (pre) {
      pre.textContent = global.__tarotDebug.join('\n');
    }
    var panel = byId('debug-panel');
    if (panel) panel.hidden = false;
  }

  // ---------- store ----------

  function storeKey() {
    return (App.fieldData && App.fieldData.storeKey) || 'tarotState';
  }

  function writeState(state) {
    var Deck = deck();
    var payload = Deck.serializeState({
      layout: state.layout,
      slots: state.slots,
      updatedAt: Date.now()
    });
    var api = global.SE_API;
    if (!api || !api.store) {
      log('SE_API.store no disponible: no se pudo guardar el estado.');
      return;
    }
    var slots = Object.keys(payload.slots).length;
    var resultado;
    try {
      resultado = api.store.set(storeKey(), payload);
    } catch (err) {
      // store.set puede lanzar de forma sincrona.
      onStoreWriteError(err);
      return;
    }
    // El exito SOLO se registra cuando la escritura se sabe fallida: nunca
    // se afirma "guardado" antes de conocer el resultado (spec 9: un fallo
    // al guardar debe avisar y conservar el estado local).
    if (!resultado || typeof resultado.then !== 'function') {
      // Algunas versiones de la API de SE no devuelven una promesa. En ese
      // caso no hay forma de confirmar la escritura: se avisa en vez de
      // afirmar un exito que no se ha podido comprobar.
      App.saveError = 'El store no confirmo la escritura del estado.';
      log('El store no confirmo la escritura de ' + storeKey() + ' (' + slots + ' slots).');
      showNotice(App.saveError);
      return;
    }
    resultado.then(function () {
      // Solo una escritura confirmada deja el aviso de error obsoleto.
      App.saveError = '';
      log('Estado guardado en ' + storeKey() + ' (' + slots + ' slots).');
    }, function (err) {
      onStoreWriteError(err);
    });
  }

  // Fallo al escribir en el store: se avisa y se conserva el estado local
  // (spec 9). El estado en memoria sigue siendo el ultimo valido.
  function onStoreWriteError(err) {
    var detalle = String(err && err.message ? err.message : err);
    App.saveError = 'No se pudo guardar el estado: ' + detalle;
    showNotice(App.saveError);
    log(App.saveError);
  }

  // ---------- catalogo ----------

  function buscarEnCatalogo(catalog, cardId) {
    if (!catalog) return null;
    for (var i = 0; i < catalog.length; i++) {
      if (catalog[i].id === cardId) return catalog[i];
    }
    return null;
  }

  function catalogoOrdenado() {
    return App.order.length ? App.order : App.catalog;
  }

  // ---------- render ----------

  function renderLayoutTabs(state) {
    var tabs = byId('layout-tabs');
    if (!tabs) return;
    var Deck = deck();
    var html = '';
    for (var i = 0; i < Deck.LAYOUTS.length; i++) {
      var layout = Deck.LAYOUTS[i];
      var active = layout.id === state.layout ? ' layout-tab--active' : '';
      html += '<button type="button" class="layout-tab' + active + '" data-layout="' +
        escapeHTML(layout.id) + '">' + escapeHTML(layout.label) + '</button>';
    }
    tabs.innerHTML = html;
  }

  function renderSlots(state) {
    var row = byId('slots-row');
    if (!row) return;
    var Deck = deck();
    var layout = Deck.getLayout(state.layout);
    if (!layout) {
      row.innerHTML = '';
      return;
    }
    var html = '';
    for (var i = 0; i < layout.slots.length; i++) {
      var slot = layout.slots[i];
      var assigned = state.slots ? state.slots[slot.id] : null;
      var selected = App.selectedSlot === slot.id ? ' panel-slot--active' : '';
      if (!assigned) {
        html += '<div class="panel-slot panel-slot--empty' + selected + '" data-slot="' +
          escapeHTML(slot.id) + '" title="Asignar carta a ' + escapeHTML(slot.label) + '">' +
          '<span class="panel-slot-label">' + escapeHTML(slot.label) + '</span>' +
          '<span class="panel-slot-name">+</span></div>';
        continue;
      }
      var down = assigned.orientation === 'down' ? ' panel-slot-image--down' : '';
      html += '<div class="panel-slot' + selected + '" data-slot="' + escapeHTML(slot.id) + '">' +
        '<span class="panel-slot-label">' + escapeHTML(slot.label) + '</span>' +
        '<img class="panel-slot-image' + down + '" src="' + escapeHTML(assigned.image) +
        '" alt="' + escapeHTML(assigned.name) + '" loading="lazy" />' +
        '<span class="panel-slot-name">' + escapeHTML(assigned.name) + '</span>' +
        '<div class="panel-slot-tools">' +
        '<button type="button" class="panel-slot-btn" data-action="orientation-up" data-slot="' +
        escapeHTML(slot.id) + '">UP</button>' +
        '<button type="button" class="panel-slot-btn panel-slot-btn--down" data-action="orientation-down" data-slot="' +
        escapeHTML(slot.id) + '">DOWN</button>' +
        '<button type="button" class="panel-slot-btn panel-slot-btn--remove" data-action="remove" data-slot="' +
        escapeHTML(slot.id) + '">x</button>' +
        '</div></div>';
    }
    row.innerHTML = html;
  }

  function renderDeckGrid() {
    var grid = byId('deck-grid');
    var count = byId('search-count');
    if (!grid) return;
    var Deck = deck();
    var Control = control();
    var filtradas = Deck.filterCards(catalogoOrdenado(), App.filterText);
    var enUso = Control ? Control.cardsInUse(App.state || { slots: {} }) : [];
    var html = '';
    for (var i = 0; i < filtradas.length; i++) {
      var card = filtradas[i];
      var usada = enUso.indexOf(card.id) !== -1 ? ' card-thumb--in-use' : '';
      html += '<button type="button" class="card-thumb' + usada + '" data-card="' +
        escapeHTML(card.id) + '" title="' + escapeHTML(card.name) + '">' +
        '<img src="' + escapeHTML(card.image) + '" alt="' + escapeHTML(card.name) +
        '" loading="lazy" />' +
        '<span class="card-thumb-name">' + escapeHTML(card.name) + '</span></button>';
    }
    grid.innerHTML = html;
    if (count) {
      // Prioridad: el error de guardar (el estado local puede no estar en el
      // store), luego el de no poder recuperar la tirada, luego el aviso del
      // deck (cartas omitidas o error). Solo si no hay ninguno, el conteo.
      count.textContent = App.saveError || App.restoreError || App.notice ||
        ('Mostrando ' + filtradas.length + ' / ' + App.catalog.length);
    }
  }

  function renderPanel(state, catalog) {
    if (catalog) App.catalog = catalog;
    App.state = state;
    renderLayoutTabs(state);
    renderSlots(state);
    renderDeckGrid();
  }

  // ---------- operaciones ----------

  function commit(state) {
    App.state = state;
    writeState(state);
    renderPanel(state, null);
  }

  function onLayoutClick(layoutId) {
    var Control = control();
    var next = Control.changeLayout(App.state, layoutId);
    App.selectedSlot = null;
    commit(next);
    log('Layout cambiado a ' + layoutId + '. Los slots se resetean.');
  }

  function onSlotClick(slotId) {
    App.selectedSlot = slotId;
    renderSlots(App.state);
    log('Slot seleccionado: ' + slotId + '.');
  }

  function onThumbClick(cardId) {
    var Control = control();
    if (!App.selectedSlot) {
      log('Elige primero un slot: no hay destino para la carta.');
      return;
    }
    var card = buscarEnCatalogo(App.catalog, cardId);
    if (!card) {
      log('La carta ' + cardId + ' no existe en el catalogo: no se asigna nada.');
      return;
    }
    var next = Control.assignCard(App.state, App.selectedSlot, {
      cardId: card.id,
      name: card.name,
      image: card.image
    });
    commit(next);
    log('Carta ' + card.name + ' asignada al slot ' + App.selectedSlot + '.');
  }

  function onOrientationClick(slotId, orientation) {
    var Control = control();
    var actual = Control.slotFor(App.state, slotId);
    // Solo se escribe si el slot existe y la orientacion cambia de verdad:
    // una escritura inutil despertaria a todos los widgets de la cuenta.
    if (!actual || actual.orientation === orientation) {
      log('Slot ' + slotId + ' ya esta en ' + orientation + '.');
      return;
    }
    var next = Control.setOrientation(App.state, slotId, orientation);
    commit(next);
    log('Slot ' + slotId + ' en orientacion ' + orientation + '.');
  }

  function onRemoveClick(slotId) {
    var Control = control();
    if (!Control.slotFor(App.state, slotId)) {
      log('El slot ' + slotId + ' ya esta vacio.');
      return;
    }
    var next = Control.removeCard(App.state, slotId);
    commit(next);
    log('Carta del slot ' + slotId + ' quitada.');
  }

  function onShuffle() {
    var Deck = deck();
    App.order = Deck.shuffle(catalogoOrdenado());
    renderDeckGrid();
    log('Mazo barajado: solo cambia el orden visual.');
  }

  function onClear() {
    var Control = control();
    var next = Control.clearSlots(App.state);
    App.selectedSlot = null;
    commit(next);
    log('Tirada limpiada. El layout se mantiene.');
  }

  // ---------- listeners de eventos del panel ----------

  function bindEvents() {
    var tabs = byId('layout-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (ev) {
        var btn = ev.target.closest ? ev.target.closest('.layout-tab') : null;
        if (!btn) return;
        onLayoutClick(btn.getAttribute('data-layout'));
      });
    }

    var row = byId('slots-row');
    if (row) {
      row.addEventListener('click', function (ev) {
        var target = ev.target;
        if (!target || !target.getAttribute) return;
        var action = target.getAttribute('data-action');
        var slotId = target.getAttribute('data-slot');
        if (action === 'orientation-up') { onOrientationClick(slotId, 'up'); return; }
        if (action === 'orientation-down') { onOrientationClick(slotId, 'down'); return; }
        if (action === 'remove') { onRemoveClick(slotId); return; }
        var slot = target.closest ? target.closest('.panel-slot') : null;
        if (slot) onSlotClick(slot.getAttribute('data-slot'));
      });
    }

    var grid = byId('deck-grid');
    if (grid) {
      grid.addEventListener('click', function (ev) {
        var thumb = ev.target.closest ? ev.target.closest('.card-thumb') : null;
        if (!thumb) return;
        onThumbClick(thumb.getAttribute('data-card'));
      });
    }

    var search = byId('deck-search');
    if (search) {
      search.addEventListener('input', function (ev) {
        App.filterText = ev.target.value || '';
        // Al filtrar vuelve el conteo "Mostrando X / N": el aviso del deck
        // ya se mostro y sigue en el log de diagnostico.
        App.notice = '';
        renderDeckGrid();
      });
    }

    var shuffle = byId('btn-shuffle');
    if (shuffle) {
      shuffle.addEventListener('click', function () { onShuffle(); });
    }

    var clear = byId('btn-clear');
    if (clear) {
      clear.addEventListener('click', function () { onClear(); });
    }

    // Esc deselecciona el slot en edicion.
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (!App.selectedSlot) return;
      App.selectedSlot = null;
      renderSlots(App.state);
      log('Seleccion cancelada.');
    });
  }

  // ---------- diagnostico de fields ----------

  function setDiagnosticFields(result) {
    var api = global.SE_API;
    if (!api || typeof api.setField !== 'function') return;
    api.setField('deckStatus', result.ok ? 'ok' : 'error', false);
    api.setField('deckCardCount', result.cards.length, false);
    // deckError lleva los avisos del deck: el error cuando el deck NO es
    // valido, y las cartas omitidas cuando si lo es pero incompletas. En el
    // segundo caso deckStatus sigue siendo 'ok', asi que el label del field
    // dice "Avisos del deck" y no "Error del deck".
    api.setField('deckError', result.errors.join(' | '), false);
  }

  // Muestra un aviso en #search-count. El aviso tiene prioridad sobre el
  // conteo "Mostrando X / N" hasta que el usuario filtre el mazo.
  function showNotice(message) {
    App.notice = message;
    var count = byId('search-count');
    if (count) count.textContent = message;
  }

  function showDeckError(message) {
    showNotice(message);
    log('Error del deck: ' + message);
  }

  // ---------- carga del deck ----------

  function loadDeck(url) {
    return global.fetch(url).then(function (response) {
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      return response.json();
    });
  }

  function handleDeck(json) {
    var Deck = deck();
    var result = Deck.validateDeck(json);
    setDiagnosticFields(result);
    if (!result.ok) {
      // No se escribe al store y no se renderiza el mazo.
      App.catalog = [];
      App.order = [];
      showDeckError('Deck invalido: ' + result.errors.join(' | '));
      return;
    }
    App.catalog = result.cards;
    App.order = result.cards.slice();
    if (result.skipped > 0) {
      var aviso = result.skipped + ' carta(s) omitida(s) por datos incompletos.';
      log(aviso);
      App.notice = aviso;
    }
  }

  function handleDeckError(err, url) {
    var detalle = String(err && err.message ? err.message : err);
    // El error debe ser explicito e incluir la URL que fallo (spec 9).
    var result = { ok: false, cards: [], errors: [url ? (url + ': ' + detalle) : detalle] };
    setDiagnosticFields(result);
    App.catalog = [];
    App.order = [];
    showDeckError('No se pudo cargar el deck: ' + result.errors.join(' | '));
  }

  // ---------- init ----------

  function init(fieldData) {
    if (!deck()) {
      if (!global.__tarotDebug) global.__tarotDebug = [];
      var message = 'No se pudo iniciar el panel de control: falta deck-logic.js o TarotDeck no esta disponible.';
      global.__tarotDebug.push(message);
      var root = document.getElementById('control-panel');
      if (root) {
        var notice = document.createElement('pre');
        notice.className = 'tarot-fatal-error';
        notice.setAttribute('role', 'alert');
        notice.textContent = message;
        root.appendChild(notice);
      }
      return;
    }
    App.fieldData = fieldData || {};
    // El layout inicial lo fija TarotDeck.DEFAULT_LAYOUT: el display usa la
    // misma constante, asi que panel y display nunca se desincronizan.
    App.state = deck().emptyState(deck().DEFAULT_LAYOUT);
    App.catalog = [];
    App.order = [];
    App.selectedSlot = null;
    App.filterText = '';
    App.notice = '';
    App.saveError = '';
    App.restoreError = '';

    bindEvents();
    log('Panel de control inicializado.');

    // Restaura la tirada en curso desde el store. Sin esto, recargar la
    // pestana del panel perderia la seleccion (spec 3.4 y 6.2.1).
    var api = global.SE_API;
    var restore = (api && api.store)
      ? api.store.get(storeKey()).then(function (value) {
        // Un store vacio (null) no es una tirada: parseState(null) devuelve
        // el layout por defecto, y se perderia el layout inicial del panel.
        // En ese caso se conserva el estado ya inicializado.
        if (!value || typeof value !== 'object') {
          log('El store no tiene tirada: se arranca en blanco.');
          return;
        }
        App.state = deck().parseState(value);
        log('Tirada restaurada desde el store (' + Object.keys(App.state.slots).length + ' slots).');
      }).catch(function (err) {
        // Si el store falla (cuota, red), la tirada en curso no se puede
        // recuperar. NO debe cortarse la cadena: si no, el mazo tampoco se
        // pintaria y el usuario veria un panel vacio sin explicacion.
        // Se avisa, se sigue con un estado vacio del layout activo y el
        // panel sigue siendo utilizable.
        App.state = deck().emptyState(
          App.state && App.state.layout ? App.state.layout : deck().DEFAULT_LAYOUT);
        var detalle = String(err && err.message ? err.message : err);
        // Es un aviso propio, no el del deck: la carga del mazo puede
        // escribirse despues y no debe pisar este mensaje.
        App.restoreError = 'No se pudo recuperar la tirada del store: ' + detalle;
        log(App.restoreError);
      })
      : Promise.resolve();

    // La restauracion y la carga del mazo son asincronas y pueden llegar en
    // cualquier orden. Se encadenan para que el render final sea siempre
    // coherente: primero el estado restaurado, luego el mazo, y al final un
    // unico renderPanel(state, catalog).
    var url = App.fieldData.deckUrl;
    var load = url
      ? loadDeck(url).then(handleDeck).catch(function (err) { handleDeckError(err, url); })
      : Promise.resolve().then(function () {
        handleDeckError(new Error('Falta el field deckUrl.'), '');
      });

    // Ojo: .then recibe una FUNCION. Pasar la promesa `load` directamente
    // seria un no-op (una promesa no es una funcion) y el render final
    // ocurriria antes de que el mazo este cargado.
    restore.then(function () { return load; }).then(function () {
      renderPanel(App.state, App.catalog);
    });
  }

  global.TarotControlApp = {
    init: init,
    renderPanel: renderPanel,
    writeState: writeState,
    onSlotClick: onSlotClick,
    onThumbClick: onThumbClick,
    onOrientationClick: onOrientationClick,
    onRemoveClick: onRemoveClick,
    onLayoutClick: onLayoutClick,
    onShuffle: onShuffle,
    onClear: onClear,
    // Solo para inspeccion/diagnostico.
    _state: function () { return App.state; },
    _filterText: function () { return App.filterText; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
