// Atlasul Timpului: componenta hărții. Folosește motorul SVG al Hartopia (hidro/harta.js):
// zoom, deplasare, ciupire, două niveluri de detaliu, selecție după geometria reală.
(function () {
  'use strict';
  var A = window.ATLAS;
  function AtlasHarta(host, atlas) { this.host = host; this.atlas = atlas; this.map = null; this.ents = {}; this.onPick = function () {}; this.filtru = null; this.ctx = null; }
  var P = AtlasHarta.prototype;

  // arată un moment: date = { e: [entități], dis: [...] }, uscat = { w, h, p }
  P.arata = function (date, uscat, ctx) {
    var self = this, old = this.map, oldStrat = this.strat, ents = (date.e || []).concat(date.dis || []);
    var strat = document.createElement('div'); strat.className = 'at-strat';
    this.host.appendChild(strat);
    var m = new HidroHarta(strat, { proj: ctx.tip === 'ro' ? 'romania-istoric' : 'lume', base: { w: uscat.w, h: uscat.h, tari: ents }, layer: [], kind: 'area', cls: 'at', decor: { ape: [{ p0: uscat.p, p1: uscat.p }] } });
    m.svg.setAttribute('aria-label', ctx.eticheta || 'Harta politică');
    this.ents = {};
    ents.forEach(function (e) {
      self.ents[e.id] = e;
      var c = m.countries[e.id]; if (!c) return;
      var t = self.atlas.tip(e, ctx.an);
      c.el.style.fill = t === 'disputat' ? '' : A.culoare(e.n, t);
      c.el.setAttribute('data-t', t); c.el.setAttribute('data-b', e.b || 1);
    });
    m.setMode('country');
    m.onPick = function (id) { self.onPick(self.ents[id], id); };
    // aceeași vedere ca înainte, dacă harta are aceeași proiecție (momentele lumii între ele)
    var same = old && this.ctx && this.ctx.tip === ctx.tip;
    m.home = ctx.home ? ctx.home.slice() : m.full.slice();
    m.setView(same ? old.vb.slice() : m.home.slice());
    this.map = m; this.ctx = ctx; this.strat = strat;
    this.filtreaza(this.filtru);
    if (oldStrat) {   // trecere lină: noul moment apare peste cel vechi
      strat.classList.add('in'); requestAnimationFrame(function () { requestAnimationFrame(function () { strat.classList.remove('in'); }); });
      setTimeout(function () { if (oldStrat.parentNode) oldStrat.parentNode.removeChild(oldStrat); }, 450);
    }
    if (this.onView) this.leaga();
    return m;
  };
  P.filtreaza = function (set) {
    this.filtru = set; if (!this.map) return;
    var m = this.map;
    for (var id in m.countries) {
      var t = m.countries[id].el.getAttribute('data-t');
      if (set && set.indexOf(t) === -1) m.countries[id].el.setAttribute('data-dim', '1'); else m.countries[id].el.removeAttribute('data-dim');
    }
  };
  P.selecteaza = function (id, eticheta) {
    var m = this.map; if (!m) return;
    m.clear(); if (!id || !m.countries[id]) return;
    m.markCountry(id, 'sel');
    if (eticheta) m.label(id, eticheta, 'sel', true);
  };
  P.idDupaNume = function (nume) { for (var id in this.ents) if (nume.indexOf(this.ents[id].n) !== -1) return id; return null; };
  // două hărți care se mișcă împreună (modul Compară)
  P.leaga = function () {
    var self = this, m = this.map, orig = HidroHarta.prototype.setView;
    m.setView = function (v) { orig.call(m, v); if (!self._sync && self.onView) self.onView(v); };
  };
  P.urmeaza = function (v) { if (!this.map) return; this._sync = true; this.map.setView(v.slice()); this._sync = false; };
  window.AtlasHarta = AtlasHarta;
})();
