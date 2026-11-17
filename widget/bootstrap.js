(function (global) {
  'use strict';

  function showError(message) {
    if (!global.__tarotDebug) global.__tarotDebug = [];
    global.__tarotDebug.push(message);
    var debug = document.getElementById('tarot-debug');
    if (debug) {
      debug.textContent = global.__tarotDebug.join('\n');
      var panel = document.getElementById('debug-panel');
      if (panel) panel.hidden = false;
      return;
    }
    var root = document.getElementById('tarot-root');
    if (root) {
      var notice = document.createElement('pre');
      notice.id = 'tarot-debug';
      notice.className = 'debug';
      notice.textContent = message;
      root.appendChild(notice);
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
        showError('No se pudo cargar el panel de control: falta control-app.js.');
        return;
      }
      global.TarotControlApp.init(fd);
    } else {
      var display = document.getElementById('display-root');
      if (display) display.hidden = false;
      if (!global.TarotDisplayApp || typeof global.TarotDisplayApp.init !== 'function') {
        showError('No se pudo cargar el display: falta display.js.');
        return;
      }
      global.TarotDisplayApp.init(fd);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
