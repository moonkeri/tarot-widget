(function (global) {
  'use strict';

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
      global.TarotControlApp.init(fd);
    } else {
      var display = document.getElementById('display-root');
      if (display) display.hidden = false;
      global.TarotDisplayApp.init(fd);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
