// Pagina de prezentare: harta din fundal trece lin prin câteva momente; perioade, momente rapide, ultimele hărți văzute.
(function () {
  'use strict';
  var A = window.ATLAS, atlas = new A.Atlas(), host = document.getElementById('at-hero-map');
  var h = new AtlasHarta(host, atlas), ani = [100, 1492, 1914, 2026], i = 0;
  function urm() {
    atlas.lume(ani[i % ani.length]).then(function (d) {
      h.arata(d[0], d[1], { tip: 'lume', an: d[0].an, eticheta: 'Harta lumii în ' + A.fmtAn(d[0].an) });
      h.map.setMode('none');
      var lab = document.getElementById('at-hero-an'); if (lab) lab.textContent = 'Pe hartă: ' + A.fmtAn(d[0].an);
      i++;
    });
  }
  atlas.init().then(function () {
    urm(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(urm, 5000);
    var rec = [], fav = [];
    try { rec = JSON.parse(localStorage.getItem('hm-atlas-recent')) || []; fav = JSON.parse(localStorage.getItem('hm-atlas-fav')) || []; } catch (e) {}
    var box = document.getElementById('at-ale-tale');
    if (box && (rec.length || fav.length)) {
      box.hidden = false;
      var link = function (a) { return '<a class="at-chip" href="/atlasul-timpului/harta/?an=' + a + '">' + A.fmtAn(a) + '</a>'; };
      document.getElementById('at-ale-tale-l').innerHTML = (fav.length ? '<b>Favorite:</b> ' + fav.map(link).join(' ') + ' ' : '') + (rec.length ? '<b>Văzute recent:</b> ' + rec.map(link).join(' ') : '');
    }
  });
})();
