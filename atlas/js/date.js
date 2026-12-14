// Atlasul Timpului: încărcarea datelor și funcțiile comune (fără interfață).
// Datele stau în /atlas/date/: index.json (momentele), lume/<an>.json și romania/<k>.json (geometrii, încărcate la cerere),
// entitati.json (fișe), evenimente.json, erori.json, romania.json, nume-ro.json (denumiri; altă limbă = alt fișier nume-<limbă>.json).
(function () {
  'use strict';
  var V = '20261215';
  var cache = {};
  function get(f) {
    if (!cache[f]) cache[f] = fetch('/atlas/date/' + f + '?v=' + V).then(function (r) { if (!r.ok) throw new Error(f + ': ' + r.status); return r.json(); });
    return cache[f];
  }
  var PERIOADE = [
    { k: 'A', n: 'Antichitatea timpurie', a: -3500, b: -2000 },
    { k: 'B', n: 'Antichitatea', a: -2000, b: 476 },
    { k: 'C', n: 'Evul Mediu', a: 476, b: 1492 },
    { k: 'D', n: 'Epoca modernă', a: 1492, b: 1789 },
    { k: 'E', n: 'Epoca contemporană', a: 1789, b: 1914 },
    { k: 'F', n: 'Războiul și interbelicul', a: 1914, b: 1939 },
    { k: 'G', n: 'Al Doilea Război și Războiul Rece', a: 1939, b: 1991 },
    { k: 'H', n: 'Lumea contemporană', a: 1991, b: 2026 }
  ];
  var TIPURI = {
    imperiu: 'Imperiu', regat: 'Regat sau principat', republica: 'Republică', 'oras-stat': 'Oraș-stat', federatie: 'Federație',
    stat: 'Stat modern', colonie: 'Colonie sau teritoriu dependent', antic: 'Formațiune politică antică', uniune: 'Uniune sau confederație',
    popor: 'Popor sau cultură (fără granițe de stat)', vasal: 'Stat vasal sau parte a unui stat', provincie: 'Provincie istorică', disputat: 'Teritoriu disputat', altul: 'Neclasificat'
  };
  var FILTRE = ['imperiu', 'regat', 'republica', 'oras-stat', 'federatie', 'stat', 'colonie', 'antic', 'uniune'];
  var PRECIZIE = { 1: 'aproximativă', 2: 'moderată', 3: 'stabilită prin tratate și drept internațional' };

  function fmtAn(a) { return a < 0 ? (-a) + ' î.Hr.' : String(a); }
  function perioada(a) { for (var i = 0; i < PERIOADE.length; i++) if (a < PERIOADE[i].b || i === PERIOADE.length - 1) return PERIOADE[i]; }
  // cel mai apropiat moment cartografic: nu inventăm hărți pentru anii dintre ele
  function apropiat(momente, an) {
    var best = momente[0];
    momente.forEach(function (m) { if (Math.abs(m.an - an) < Math.abs(best.an - an)) best = m; });
    return best;
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // aceeași entitate are aceeași culoare în toate momentele
  function culoare(n, t) {
    var h = hash(n), hue = h % 360, s = 38 + (h >> 9) % 22, l = 40 + (h >> 17) % 14;
    if (t === 'popor') { s = 12; l = 34 + (h >> 17) % 8; }
    return 'hsl(' + hue + ' ' + s + '% ' + l + '%)';
  }
  function Atlas() {}
  Atlas.prototype.init = function () {
    var self = this;
    return Promise.all([get('index.json'), get('nume-ro.json'), get('entitati.json'), get('evenimente.json'), get('erori.json'), get('romania.json')]).then(function (d) {
      self.index = d[0]; self.momente = d[0].momente; self.numeRo = d[1]; self.fise = d[2]; self.evenimente = d[3].lista; self.erori = d[4].lista; self.romania = d[5].lista;
      self.fisaDupaNume = {};
      Object.keys(self.fise).forEach(function (k) { if (k[0] === '_') return; var f = self.fise[k]; f.id = k; f.nume.forEach(function (n) { (self.fisaDupaNume[n] = self.fisaDupaNume[n] || []).push(f); }); });
      return self;
    });
  };
  Atlas.prototype.lume = function (an) { return Promise.all([get('lume/' + an + '.json'), get('lume/uscat.json')]); };
  Atlas.prototype.regiune = function (k) { return Promise.all([get('romania/' + k + '.json'), get('romania/uscat.json')]); };
  Atlas.prototype.fisa = function (e, an) {
    var l = this.fisaDupaNume[e.n] || [];
    for (var i = 0; i < l.length; i++) if ((l[i].pana === undefined || an <= l[i].pana)) return l[i];
    return null;
  };
  Atlas.prototype.nume = function (e) { return e.ro || this.numeRo[e.n] || e.n; };
  Atlas.prototype.tip = function (e, an) { var f = this.fisa(e, an); return f && f.tip ? f.tip : e.t || 'altul'; };
  // anii în care apare entitatea (după oricare dintre denumirile ei din sursă)
  Atlas.prototype.evolutie = function (e, an) {
    var f = this.fisa(e, an), nume = f ? f.nume : [e.n], ani = {}, idx = this.index.nume;
    nume.forEach(function (n) { (idx[n] || []).forEach(function (a) { if (!f || f.pana === undefined || a <= f.pana) ani[a] = n; }); });
    return Object.keys(ani).map(Number).sort(function (a, b) { return a - b; }).map(function (a) { return { an: a, n: ani[a] }; });
  };
  Atlas.prototype.evenimenteIntre = function (a, b) { return this.evenimente.filter(function (e) { return e.an > Math.min(a, b) && e.an <= Math.max(a, b); }); };

  window.ATLAS = { Atlas: Atlas, PERIOADE: PERIOADE, TIPURI: TIPURI, FILTRE: FILTRE, PRECIZIE: PRECIZIE, fmtAn: fmtAn, perioada: perioada, apropiat: apropiat, culoare: culoare, get: get };
})();
