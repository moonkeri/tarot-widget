(function (global) {
  'use strict';

  function showError(message, mode) {
    if (!global.__tarotDebug) global.__tarotDebug = [];
    global.__tarotDebug.push(message);

    // El aviso fatal se crea en la raiz del modo activo. No se reutiliza el
    // #tarot-debug del panel porque en modo display queda bajo #control-panel,
    // que permanece oculto y el usuario no veria el error en OBS.
    var rootId = mode === 'control' ? 'control-panel' : 'display-root';
    var root = document.getElementById(rootId);
    if (!root) root = document.getElementById('tarot-root');
    if (root) {
      var notice = document.createElement('pre');
      notice.className = 'tarot-fatal-error';
      notice.setAttribute('role', 'alert');
      notice.textContent = message;
      root.appendChild(notice);
    }

    // El panel conserva su propio canal de diagnostico para avisos internos.
    if (mode === 'control') {
      var debug = document.getElementById('tarot-debug');
      if (debug) {
        debug.textContent = global.__tarotDebug.join('\n');
        var panel = document.getElementById('debug-panel');
        if (panel) panel.hidden = false;
      }
    }
  }

  // Unico archivo que registra el listener onWidgetLoad. Bifurca por
  // fieldData.mode: control (panel de navegador) o display (OBS).
  // Ni display.js ni control-app.js registran listeners propios: init(fd)
  // se llama una sola vez y desde aqui.
  global.addEventListener('onWidgetLoad', function (obj) {
    var fd = obj.detail.fieldData || {};
    var mode = fd.mode === 'control' ? 'control' : 'display';
    var root = document.getElementById('tarot-root');
    if (root) root.classList.add(mode + '-mode');

    if (mode === 'control') {
      var panel = document.getElementById('control-panel');
      if (panel) panel.hidden = false;
      if (!global.TarotControlApp || typeof global.TarotControlApp.init !== 'function') {
        showError('No se pudo cargar el panel de control: falta control-app.js.', mode);
        return;
      }
      if (!global.TarotDeck) {
        showError('No se pudo cargar el panel de control: falta deck-logic.js o TarotDeck no esta disponible.', mode);
        return;
      }
      global.TarotControlApp.init(fd);
    } else {
      var display = document.getElementById('display-root');
      if (display) display.hidden = false;
      if (!global.TarotDisplayApp || typeof global.TarotDisplayApp.init !== 'function') {
        showError('No se pudo cargar el display: falta display.js.', mode);
        return;
      }
      if (!global.TarotDeck) {
        showError('No se pudo cargar el display: falta deck-logic.js o TarotDeck no esta disponible.', mode);
        return;
      }
      global.TarotDisplayApp.init(fd);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
