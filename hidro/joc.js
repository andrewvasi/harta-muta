// Hidrografia Europei: logica jocurilor (Fluviile, Lacurile, Mările Europei).
// Un singur motor, trei jocuri independente: pagina alege jocul cu <body data-joc="fluvii|lacuri|mari">.
(function () {
  'use strict';
  var F = window.HIDRO_FAPTE, JOC = document.body.getAttribute('data-joc');
  var $ = function (id) { return document.getElementById(id); };
  var MICRO = ['LIE', 'MCO', 'AND', 'SMR', 'VAT', 'MLT', 'IMN', 'FRO', 'GIB', 'JEY', 'GGY'];   // prea mici pe hartă sau teritorii: acceptate, dar necerute
  var V = '20261214';

  // ---------- cele trei jocuri ----------
  var CFG = {
    fluvii: {
      titlu: 'Fluviile Europei', fisier: 'fluvii.json', kind: 'line', cls: 'fl', items: F.fluvii,
      art: function (x) { return (x.tip === 'râu' ? 'râul ' : 'fluviul ') + x.n; },
      tipuri: { gaseste: 'Găsește fluviul', recunoaste: 'Recunoaște fluviul', varsare: 'Unde se varsă?', tari: 'Țările traversate' },
      cerinta: { gaseste: 'Atinge cursul fluviului pe hartă.', recunoaste: 'Ce fluviu sau râu este evidențiat?' }
    },
    lacuri: {
      titlu: 'Lacurile Europei', fisier: 'lacuri.json', kind: 'area', cls: 'lk', items: F.lacuri,
      art: function (x) { return x.id === 'caspica' ? x.n : 'lacul ' + x.n; },
      tipuri: { gaseste: 'Găsește lacul', recunoaste: 'Recunoaște lacul', tara: 'Țara lacului', caracteristici: 'Caracteristici' },
      cerinta: { gaseste: 'Atinge suprafața lacului pe hartă.', recunoaste: 'Ce lac este evidențiat?' }
    },
    mari: {
      titlu: 'Mările Europei', fisier: 'mari.json', kind: 'area', cls: 'sea', below: true, items: F.mari,
      art: function (x) { return x.n; },
      tipuri: { gaseste: 'Găsește marea', recunoaste: 'Recunoaște marea', pozitie: 'Unde se află?', riverane: 'Țările riverane' },
      cerinta: { gaseste: 'Atinge suprafața mării pe hartă.', recunoaste: 'Ce mare este evidențiată?' }
    }
  };
  var C = CFG[JOC];
  var TIP_C = Object.keys(C.tipuri)[2], TIP_D = Object.keys(C.tipuri)[3];
  var NIV = {
    1: { n: 'Începător', tipuri: ['gaseste', 'recunoaste'], indiciu: 'auto', scris: false, timp: false },
    2: { n: 'Mediu', tipuri: ['gaseste', 'recunoaste', TIP_C, TIP_D], indiciu: 'buton', scris: false, timp: 30 },
    3: { n: 'Avansat', tipuri: ['gaseste', 'recunoaste', TIP_C, TIP_D, 'recap'], indiciu: 'nu', scris: true, timp: 20 }
  };
  var CAT = { gaseste: 'Identificare pe hartă', pozitie: 'Identificare pe hartă', recunoaste: 'Recunoaștere după formă',
    varsare: 'Vărsare și țări', tari: 'Vărsare și țări', tara: 'Țări', riverane: 'Țări riverane', caracteristici: 'Caracteristici', recap: 'Recapitulare' };
  var BYID = {}; C.items.forEach(function (x) { BYID[x.id] = x; });

  // ---------- utilitare ----------
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/g, 'o').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtNr(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtT(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  function cname(id) { return (CN[id] || id); }
  var CN = {};

  // ---------- setări ----------
  var SKEY = 'hm-hidro-set-' + JOC;
  var set = (function () { try { var s = JSON.parse(ls.get(SKEY)); if (s && s.niv) return s; } catch (e) {} return { niv: 1, mod: 'mixt', n: 10, timp: false }; })();
  function saveSet() { ls.set(SKEY, JSON.stringify(set)); }

  // ---------- întrebări ----------
  function pool(niv) { return C.items.filter(function (x) { return x.nivel <= niv; }); }
  function aplicabil(tip, x) {
    if (tip === 'riverane') return !!x.dOk;
    if (tip === 'tari') return x.tari.length > 0;
    return true;
  }
  function others(x, list, k) { return shuffle(list.filter(function (y) { return y !== x; })).slice(0, k); }
  function choiceQ(opts, okIdx) { return { type: 'choice', options: opts, ok: okIdx }; }
  function mkChoice(correct, wrong) { var all = shuffle([correct].concat(wrong)); return choiceQ(all, all.indexOf(correct)); }

  function q(tip, x, P, niv, scris) {
    var Q = { tip: tip, item: x, cat: CAT[tip] };
    if (tip === 'gaseste') {
      Q.kicker = C.tipuri.gaseste; Q.text = 'Găsește ' + C.art(x) + '.'; Q.sub = C.cerinta.gaseste;
      Q.hint = 'Se află în ' + x.regiune + '.'; Q.ans = { type: 'shape', id: x.id };
    } else if (tip === 'recunoaste') {
      Q.kicker = C.tipuri.recunoaste; Q.text = C.cerinta.recunoaste; Q.mark = x.id; Q.focus = [x.id];
      Q.hint = 'Este în ' + x.regiune + '.';
      if (scris) Q.ans = { type: 'text', item: x };
      else Q.ans = mkChoice(x.n, others(x, P.length >= 4 ? P : C.items, 3).map(function (y) { return y.n; }));
    } else if (tip === 'varsare') {
      Q.kicker = C.tipuri.varsare; Q.text = 'Unde se varsă ' + C.art(x) + '?'; Q.mark = x.id; Q.focus = [x.id];
      Q.hint = 'Urmărește cursul pe hartă până la capătul lui.';
      if (x.mare === 'rin') Q.ans = mkChoice('în fluviul Rin', ['în fluviul Dunărea', 'în fluviul Elba', 'în Marea Nordului']);
      else {
        var bad = [x.mare].concat(F.INRUDITE[x.mare] || []);
        var keys = shuffle(Object.keys(F.VARSARE).filter(function (k) { return k !== 'rin' && bad.indexOf(k) === -1; })).slice(0, 3);
        Q.ans = mkChoice(F.VARSARE[x.mare], keys.map(function (k) { return F.VARSARE[k]; }));
      }
      Q.explain = 'Se varsă în ' + x.varsare + '.';
    } else if (tip === 'tari' || tip === 'riverane') {
      var list = tip === 'tari' ? x.tari : x.riverane;
      var req = list.filter(function (k) { return MICRO.indexOf(k) === -1; }), opt = list.filter(function (k) { return MICRO.indexOf(k) !== -1; });
      Q.kicker = C.tipuri[tip];
      Q.text = tip === 'tari' ? 'Prin ce țări trece ' + C.art(x) + '?' : 'Ce țări au ieșire la ' + x.n + '?';
      Q.sub = 'Atinge ' + (req.length === 1 ? 'țara' : 'cele ' + req.length + ' țări') + ' pe hartă, apoi apasă „Verifică”.';
      Q.hint = tip === 'tari' ? 'Numără și țările unde fluviul este graniță.' : 'Urmărește tot țărmul mării.';
      Q.mark = x.id; Q.focus = [x.id];
      Q.ans = { type: 'countries', req: req, opt: opt };
      Q.explain = (tip === 'tari' ? 'Țările traversate: ' : 'Țările riverane: ') + list.map(cname).join(', ') + '.';
    } else if (tip === 'tara') {
      var multi = x.tari.length > 1;
      Q.kicker = C.tipuri.tara;
      Q.text = multi ? C.art(x).replace(/^./, function (c) { return c.toUpperCase(); }) + ' este împărțit între mai multe țări. Atinge una dintre ele.' : 'În ce țară se află ' + C.art(x) + '?';
      Q.sub = 'Atinge țara pe hartă.'; Q.hint = 'Se află în ' + x.regiune + '.';
      Q.mark = x.id; Q.focus = [x.id];
      Q.ans = { type: 'country1', ok: x.tari };
      Q.explain = (multi ? 'Țările lacului: ' : 'Țara: ') + x.tari.map(cname).join(', ') + '.';
    } else if (tip === 'pozitie') {
      Q.kicker = C.tipuri.pozitie; Q.text = x.pozitie; Q.sub = 'Atinge marea pe hartă.'; Q.hint = 'Legătura ei: ' + x.legatura + '.';
      Q.ans = { type: 'shape', id: x.id };
    } else if (tip === 'caracteristici') {
      return caracteristici(x, P);
    } else if (tip === 'recap') {
      return recap(x, P);
    }
    return Q;
  }
  function caracteristici(x, P) {
    var Q = { tip: 'caracteristici', item: x, cat: CAT.caracteristici, kicker: C.tipuri.caracteristici }, v = [];
    if (x.origine) v.push('origine');
    v.push('suprafata');
    if (x.tari.length > 1) v.push('granita');
    if (x.orase && x.orase.length) v.push('oras');
    var k = v[Math.floor(Math.random() * v.length)];
    if (k === 'origine') {
      Q.text = 'Ce origine are ' + C.art(x) + '?'; Q.mark = x.id; Q.focus = [x.id];
      Q.ans = mkChoice(x.origine, ['glaciară', 'tectonică', 'glaciar-tectonică', 'vulcanică'].filter(function (o) { return o !== x.origine; }).slice(0, 3));
    } else if (k === 'suprafata') {
      var set4 = [x], pool2 = shuffle(C.items.filter(function (y) { return y !== x; }));
      pool2.forEach(function (y) { if (set4.length < 4 && set4.every(function (z) { var a = Math.max(z.suprafata, y.suprafata), b = Math.min(z.suprafata, y.suprafata); return a / b > 1.2; })) set4.push(y); });
      var mx = set4.reduce(function (a, b) { return b.suprafata > a.suprafata ? b : a; });
      Q.item = mx; Q.text = 'Care dintre aceste lacuri are cea mai mare suprafață?';
      Q.ans = mkChoice(mx.n, set4.filter(function (y) { return y !== mx; }).map(function (y) { return y.n; }));
      Q.explain = set4.map(function (y) { return y.n + ': aprox. ' + fmtNr(y.suprafata) + ' km²'; }).join(' · ') + '.';
    } else if (k === 'granita') {
      Q.text = 'Ce lac se află pe granița dintre ' + x.tari.map(cname).join(' și ') + '?';
      Q.ans = mkChoice(x.n, others(x, C.items, 3).map(function (y) { return y.n; }));
    } else {
      var o = x.orase[Math.floor(Math.random() * x.orase.length)];
      Q.text = 'Pe malul cărui lac se află orașul ' + o + '?';
      Q.ans = mkChoice(x.n, others(x, C.items, 3).map(function (y) { return y.n; }));
    }
    return Q;
  }
  function recap(x, P) {
    var Q = { tip: 'recap', item: x, cat: CAT.recap, kicker: 'Recapitulare' }, list = F.recap[JOC];
    var gen = [];
    if (JOC === 'fluvii') gen = ['lungime', 'oras', 'izvor'];
    if (JOC === 'lacuri') gen = ['suprafata'];
    if (JOC === 'mari') gen = ['riverane'];
    var useCur = Math.random() < 0.5;
    if (useCur) {
      var r = list[Math.floor(Math.random() * list.length)], a = BYID[r.a];
      Q.item = a; Q.text = r.q; Q.ans = mkChoice(a.n, others(a, C.items, 3).map(function (y) { return y.n; }));
      return Q;
    }
    var k = gen[Math.floor(Math.random() * gen.length)];
    if (k === 'suprafata') return caracteristici(x, P);
    if (k === 'lungime') {
      var s = [x]; shuffle(C.items).forEach(function (y) { if (s.length < 4 && s.every(function (z) { return Math.abs(z.lungime - y.lungime) > 150; })) s.push(y); });
      var mx = s.reduce(function (a, b) { return b.lungime > a.lungime ? b : a; });
      Q.item = mx; Q.text = 'Care dintre acestea are cursul cel mai lung?';
      Q.ans = mkChoice(mx.n, s.filter(function (y) { return y !== mx; }).map(function (y) { return y.n; }));
      Q.explain = s.map(function (y) { return y.n + ': aprox. ' + fmtNr(y.lungime) + ' km'; }).join(' · ') + '.';
    } else if (k === 'oras') {
      var o = x.orase[Math.floor(Math.random() * x.orase.length)];
      Q.text = 'Pe ce fluviu sau râu se află orașul ' + o + '?';
      Q.ans = mkChoice(x.n, others(x, C.items.filter(function (y) { return y.orase.indexOf(o) === -1; }), 3).map(function (y) { return y.n; }));
    } else if (k === 'izvor') {
      Q.text = 'Unde izvorăște ' + C.art(x) + '?';
      var iz = []; shuffle(C.items).forEach(function (y) { if (y !== x && iz.length < 3 && iz.indexOf(y.izvor) === -1 && y.izvor !== x.izvor) iz.push(y.izvor); });
      Q.ans = mkChoice(x.izvor, iz);
    } else {   // mări: după țările riverane
      var cand = C.items.filter(function (y) { return y.dOk && y.riverane.length >= 2; }), m = cand[Math.floor(Math.random() * cand.length)];
      Q.item = m; Q.text = 'La ce mare au ieșire toate aceste țări: ' + m.riverane.filter(function (k2) { return MICRO.indexOf(k2) === -1; }).map(cname).join(', ') + '?';
      Q.ans = mkChoice(m.n, others(m, C.items, 3).map(function (y) { return y.n; }));
    }
    return Q;
  }
  // plan: tipuri echilibrate, același element nu apare de două ori la rând, fără perechi repetate cât se poate
  function plan(o) {
    var P = o.items || pool(o.niv), tipuri = o.tipuri, out = [], used = {}, last = null;
    var seq = [];
    while (seq.length < o.n) seq = seq.concat(shuffle(tipuri));
    seq = seq.slice(0, o.n);
    seq.forEach(function (tip) {
      var cand = P.filter(function (x) { return aplicabil(tip, x); });
      if (!cand.length) { tip = 'gaseste'; cand = P; }
      var fresh = cand.filter(function (x) { return !used[tip + x.id] && x !== last; });
      if (!fresh.length) fresh = cand.filter(function (x) { return x !== last; });
      if (!fresh.length) fresh = cand;
      // preferă elementele folosite cel mai rar
      var cnt = function (x) { var c = 0; for (var k in used) if (k.slice(-x.id.length) === x.id && used[k]) c++; return c; };
      var mn = Math.min.apply(null, fresh.map(cnt)); fresh = fresh.filter(function (x) { return cnt(x) === mn; });
      var x = fresh[Math.floor(Math.random() * fresh.length)];
      used[tip + x.id] = 1; last = x;
      out.push(q(tip, x, P, o.niv, o.scris));
    });
    return out;
  }

  // ---------- harta ----------
  var map = null, base = null, layer = null;
  function loadJSON(f) { return fetch('/hidro/' + f + '?v=' + V).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }); }
  var ready = Promise.all([loadJSON('harta-europa.json'), loadJSON(C.fisier)]).then(function (d) {
    base = d[0]; layer = d[1];
    base.tari.forEach(function (c) { CN[c.id] = c.n; });
    map = new HidroHarta($('hx-map'), { base: base, layer: layer.forme, kind: C.kind, cls: C.cls, layerBelowLand: !!C.below, decor: layer.decor || {} });
    map.onPick = onPick;
    $('hx-map').classList.add('loaded');
    return map;
  });

  // ---------- starea rundei ----------
  var S = null, timerId = 0;
  function startRound(o) {
    S = { o: o, qs: o.qs || plan(o), i: 0, score: 0, ok: 0, streak: 0, best: 0, t0: 0, used: 0, log: [] };
    S.n = S.qs.length;
    show('play');
    ready.then(function () {
      var vis = o.items ? C.items.filter(function (x) { return x.nivel <= Math.max(o.niv, maxNiv(o.items)); }) : pool(o.niv);
      map.show(vis.map(function (x) { return x.id; }));
      map.setHome(vis.map(function (x) { return x.id; }));
      ask();
    }).catch(function () { $('hx-q-text').textContent = 'Harta nu s-a putut încărca. Verifică internetul și reîncarcă pagina.'; });
  }
  function maxNiv(items) { return items.reduce(function (a, x) { return Math.max(a, x.nivel); }, 1); }

  function ask() {
    var Q = S.qs[S.i]; S.Q = Q; S.answered = false; S.sel = {}; S.hintUsed = false; S.badId = null;
    map.clear(); map.setMode('none');
    $('hx-prog-n').textContent = (S.i + 1) + ' / ' + S.n;
    $('hx-bar-i').style.width = (S.i / S.n * 100) + '%';
    $('hx-q-kick').textContent = Q.kicker;
    $('hx-q-text').textContent = Q.text;
    $('hx-q-sub').textContent = Q.sub || '';
    $('hx-q-sub').hidden = !Q.sub;
    var niv = NIV[S.o.niv];
    $('hx-hint').hidden = true;
    $('hx-hint-btn').hidden = !(niv.indiciu === 'buton' && Q.hint);
    if (niv.indiciu === 'auto' && Q.hint) { $('hx-hint').textContent = 'Indiciu: ' + Q.hint; $('hx-hint').hidden = false; }
    $('hx-fb').hidden = true; $('hx-fb').className = 'hx-fb';
    var A = $('hx-ans'); A.textContent = '';
    if (Q.mark) map.mark(Q.mark, 'mark');
    if (Q.focus) map.focus(Q.focus); else map.reset();
    var a = Q.ans;
    if (a.type === 'shape') map.setMode('shape');
    if (a.type === 'country1') map.setMode('country');
    if (a.type === 'countries') {
      map.setMode('country', true);
      var row = div('hx-sel'); row.innerHTML = '<p class="hx-sel-n" id="hx-sel-n">Ai ales 0 țări.</p>';
      var b = btn('Verifică', 'hx-btn hx-btn-main', checkCountries); b.id = 'hx-check'; row.appendChild(b); A.appendChild(row);
    }
    if (a.type === 'choice') {
      var g = div('hx-opts');
      a.options.forEach(function (o, i) { var bb = btn(o, 'hx-opt', function () { answerChoice(i); }); bb.setAttribute('data-k', i + 1); g.appendChild(bb); });
      A.appendChild(g);
    }
    if (a.type === 'text') {
      var f = document.createElement('form'); f.className = 'hx-type';
      f.innerHTML = '<label class="hx-vh" for="hx-inp">Numele</label><input id="hx-inp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Scrie numele…"><button class="hx-btn hx-btn-main" type="submit">Răspunde</button>';
      f.addEventListener('submit', function (e) { e.preventDefault(); answerText($('hx-inp').value); });
      A.appendChild(f);
      if (matchMedia('(pointer: fine)').matches) setTimeout(function () { var i = $('hx-inp'); if (i) i.focus(); }, 50);
    }
    $('hx-play').classList.remove('hx-enter'); void $('hx-play').offsetWidth; $('hx-play').classList.add('hx-enter');
    S.qt0 = Date.now();
    startTimer();
  }
  function div(c) { var d = document.createElement('div'); d.className = c; return d; }
  function btn(t, c, f) { var b = document.createElement('button'); b.type = 'button'; b.className = c; b.textContent = t; b.addEventListener('click', f); return b; }

  // ---------- cronometru ----------
  function startTimer() {
    clearInterval(timerId);
    var lim = S.o.timp && NIV[S.o.niv].timp;
    $('hx-timer').hidden = !lim;
    if (!lim) return;
    var end = Date.now() + lim * 1000;
    function tick() {
      var left = Math.max(0, end - Date.now());
      $('hx-timer-n').textContent = Math.ceil(left / 1000);
      $('hx-timer').classList.toggle('low', left < 5000);
      if (left <= 0) { clearInterval(timerId); if (!S.answered) settle(false, 'Timpul a expirat.'); }
    }
    tick(); timerId = setInterval(tick, 200);
  }

  // ---------- răspunsuri ----------
  function onPick(id) {
    if (!S || S.answered) return;
    var a = S.Q.ans;
    if (a.type === 'shape') {
      var ok = id === a.id, x = S.Q.item;
      if (!ok) { S.badId = id; map.mark(id, 'bad'); map.label(id, BYID[id].n, 'bad'); }
      settle(ok, ok ? 'Corect: ' + C.art(x) + '.' : 'Ai atins ' + C.art(BYID[id]) + '. ' + cap(C.art(x)) + ' este evidențiat cu verde.');
    } else if (a.type === 'country1') {
      var ok1 = a.ok.indexOf(id) !== -1;
      map.markCountry(id, ok1 ? 'ok' : 'bad');
      if (!ok1) map.label(id, cname(id), 'bad', true);
      settle(ok1, ok1 ? 'Corect: ' + cname(id) + '.' : 'Ai ales ' + cname(id) + '.');
    } else if (a.type === 'countries') {
      S.sel[id] = !S.sel[id];
      map.markCountry(id, 'sel', S.sel[id]);
      var n = Object.keys(S.sel).filter(function (k) { return S.sel[k]; }).length;
      $('hx-sel-n').textContent = 'Ai ales ' + n + (n === 1 ? ' țară' : ' țări') + ': ' + Object.keys(S.sel).filter(function (k) { return S.sel[k]; }).map(cname).join(', ');
    }
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function checkCountries() {
    if (S.answered) return;
    var a = S.Q.ans, chosen = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    var miss = a.req.filter(function (k) { return chosen.indexOf(k) === -1; });
    var extra = chosen.filter(function (k) { return a.req.indexOf(k) === -1 && a.opt.indexOf(k) === -1; });
    chosen.forEach(function (k) { map.markCountry(k, 'sel', false); map.markCountry(k, extra.indexOf(k) === -1 ? 'ok' : 'bad'); });
    miss.forEach(function (k) { map.markCountry(k, 'miss'); map.label(k, cname(k), 'miss', true); });
    extra.forEach(function (k) { map.label(k, cname(k), 'bad', true); });
    var ok = !miss.length && !extra.length, m = [];
    if (miss.length) m.push('Lipsesc: ' + miss.map(cname).join(', ') + '.');
    if (extra.length) m.push('Nu sunt corecte: ' + extra.map(cname).join(', ') + '.');
    settle(ok, ok ? 'Corect, toate țările.' : m.join(' '));
  }
  function answerChoice(i) {
    if (S.answered) return;
    var a = S.Q.ans, bs = $('hx-ans').querySelectorAll('.hx-opt');
    bs[a.ok].classList.add('ok'); if (i !== a.ok) bs[i].classList.add('bad');
    Array.prototype.forEach.call(bs, function (b) { b.disabled = true; });
    settle(i === a.ok, i === a.ok ? 'Corect: ' + a.options[a.ok] + '.' : 'Răspunsul corect: ' + a.options[a.ok] + '.');
  }
  function answerText(v) {
    if (S.answered || !norm(v)) return;
    var x = S.Q.item, n = norm(v), ok = [x.n].concat(x.alt).some(function (a) { var b = norm(a); return n === b || n === norm(b.replace(/^(lacul|marea|fluviul|raul) /, '')) || n === norm('lacul ' + b) || n === norm('fluviul ' + b); });
    $('hx-inp').disabled = true;
    settle(ok, ok ? 'Corect: ' + x.n + '.' : 'Ai scris „' + v.trim() + '”. Răspunsul corect: ' + x.n + '.');
  }
  function useHint() {
    if (!S || S.answered || S.hintUsed) return;
    S.hintUsed = true; $('hx-hint').textContent = 'Indiciu: ' + S.Q.hint; $('hx-hint').hidden = false; $('hx-hint-btn').hidden = true;
  }

  function settle(ok, msg) {
    if (S.answered) return;
    S.answered = true; clearInterval(timerId);
    var Q = S.Q, x = Q.item, dt = Date.now() - S.qt0; S.used += dt;
    map.setMode('none');
    // pe hartă: forma corectă, întreagă, cu numele
    if (x && map.shapes[x.id]) {
      map.mark(x.id, 'ok'); map.label(x.id, x.n, 'ok');
      if (Q.ans.type === 'shape' || Q.tip === 'recunoaste' || Q.mark) map.focus([x.id].concat(S.badId ? [S.badId] : []));
    }
    if (Q.ans.type === 'country1' && !ok) Q.ans.ok.forEach(function (k) { map.markCountry(k, 'miss'); map.label(k, cname(k), 'miss', true); });
    var pts = 0;
    if (ok) {
      S.ok++; S.streak++; S.best = Math.max(S.best, S.streak);
      var bonus = Math.min(S.streak - 1, 5) * 10, tb = 0, lim = S.o.timp && NIV[S.o.niv].timp;
      if (lim) tb = Math.round(Math.max(0, 1 - dt / (lim * 1000)) * 50);
      pts = Math.round((100 + bonus + tb) * (S.hintUsed ? 0.5 : 1));
      S.score += pts;
    } else S.streak = 0;
    S.log.push({ tip: Q.tip, cat: Q.cat, ok: ok, item: x, text: Q.text, ms: dt });
    var fb = $('hx-fb');
    fb.className = 'hx-fb ' + (ok ? 'ok' : 'bad');
    $('hx-fb-t').textContent = (ok ? (S.streak >= 3 ? 'Serie de ' + S.streak + '! ' : 'Bravo! ') + '+' + pts : 'Nu chiar.') + ' ';
    $('hx-fb-m').textContent = msg;
    var info = [Q.explain, x && x.info].filter(Boolean).join(' ');
    $('hx-fb-i').textContent = info; $('hx-fb-i').hidden = !info;
    $('hx-next').textContent = S.i + 1 < S.n ? 'Următoarea →' : 'Vezi rezultatele';
    fb.hidden = false;
    $('hx-score').textContent = fmtNr(S.score);
    $('hx-streak').textContent = S.streak;
    $('hx-bar-i').style.width = ((S.i + 1) / S.n * 100) + '%';
    $('hx-play').classList.toggle('flash-ok', ok); $('hx-play').classList.toggle('flash-bad', !ok);
    setTimeout(function () { $('hx-next').focus({ preventScroll: true }); }, 30);
  }
  function next() {
    if (!S || !S.answered) return;
    S.i++;
    if (S.i >= S.n) finish(); else ask();
  }

  // ---------- rezultate ----------
  function finish() {
    clearInterval(timerId);
    show('end');
    var pct = Math.round(S.ok / S.n * 100);
    $('hx-r-score').textContent = fmtNr(S.score);
    $('hx-r-ok').textContent = S.ok; $('hx-r-bad').textContent = S.n - S.ok;
    $('hx-r-time').textContent = fmtT(S.used); $('hx-r-pct').textContent = pct + '%';
    $('hx-r-streak').textContent = S.best;
    $('hx-r-title').textContent = pct === 100 ? 'Perfect!' : pct >= 80 ? 'Foarte bine!' : pct >= 50 ? 'Bun început!' : 'Mai exersează puțin';
    $('hx-r-mode').textContent = (S.o.bac ? 'Pregătire Bacalaureat' : NIV[S.o.niv].n + ' · ' + (set.mod === 'mixt' || S.o.repeta ? 'toate modurile' : C.tipuri[set.mod])) + ' · ' + S.n + ' întrebări';
    // pe categorii (mai ales pentru Bacalaureat)
    var cats = {}; S.log.forEach(function (l) { var c = cats[l.cat] = cats[l.cat] || [0, 0]; c[1]++; if (l.ok) c[0]++; });
    $('hx-r-cats').innerHTML = Object.keys(cats).map(function (k) { var c = cats[k]; return '<li><span>' + esc(k) + '</span><b>' + c[0] + ' / ' + c[1] + '</b><i style="--p:' + Math.round(c[0] / c[1] * 100) + '%"></i></li>'; }).join('');
    // de repetat
    var wrong = {}, wl = [];
    S.log.forEach(function (l) { if (!l.ok && l.item && !wrong[l.item.id]) { wrong[l.item.id] = 1; wl.push(l.item); } });
    $('hx-r-rep').innerHTML = wl.length ? wl.map(function (x) { return '<li><b>' + esc(x.n) + '</b> ' + esc(x.info) + '</li>'; }).join('') : '<li>Nimic de repetat. Încearcă un nivel mai greu.</li>';
    $('hx-r-again2').hidden = !wl.length;
    S.wrong = wl;
    saveProgress(pct);
  }
  function saveProgress(pct) {
    try {
      var xp = parseInt(ls.get('hm-xp'), 10) || 0; ls.set('hm-xp', String(xp + Math.round(S.score / 10)));
      var bk = 'hm-best-' + JOC, b = parseInt(ls.get(bk), 10) || 0;
      if (S.score > b) { ls.set(bk, String(S.score)); $('hx-r-best').textContent = 'Record nou pentru ' + C.titlu + '!'; }
      else $('hx-r-best').textContent = 'Recordul tău: ' + fmtNr(b) + ' puncte.';
      if (pct === 100 && S.n >= 10) {
        var bg = JSON.parse(ls.get('hm-badges') || '[]');
        ['p-' + JOC, 'first'].forEach(function (k) { if (bg.indexOf(k) === -1) bg.push(k); });
        ls.set('hm-badges', JSON.stringify(bg));
      }
    } catch (e) {}
  }

  // ---------- ecrane ----------
  function show(v) {
    ['start', 'play', 'end'].forEach(function (k) { $('hx-' + k).hidden = k !== v; });
    document.body.classList.toggle('hx-playing', v === 'play');
    if (v === 'play' && map) setTimeout(function () { map.setView(map.vb); }, 0);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function seg(host, key, vals, labelOf) {
    var h = $(host); h.textContent = '';
    vals.forEach(function (v) {
      var b = btn(labelOf(v), 'hx-seg-b', function () { set[key] = v; saveSet(); drawStart(); });
      b.setAttribute('aria-pressed', String(set[key] === v)); h.appendChild(b);
    });
  }
  function drawStart() {
    seg('hx-s-niv', 'niv', [1, 2, 3], function (v) { return NIV[v].n; });
    seg('hx-s-n', 'n', [10, 20, 30], function (v) { return v + ' întrebări'; });
    var mh = $('hx-s-mod'); mh.textContent = '';
    ['mixt'].concat(Object.keys(C.tipuri)).forEach(function (k) {
      var b = btn('', 'hx-mode', function () { set.mod = k; saveSet(); drawStart(); });
      b.innerHTML = '<b>' + (k === 'mixt' ? 'Toate modurile' : esc(C.tipuri[k])) + '</b><span>' + esc(MODDESC[JOC][k]) + '</span>';
      b.setAttribute('aria-pressed', String(set.mod === k)); mh.appendChild(b);
    });
    var tOk = !!NIV[set.niv].timp;
    $('hx-s-timp').disabled = !tOk;
    $('hx-s-timp').checked = tOk && set.timp;
    $('hx-s-timp-l').textContent = tOk ? 'Cronometru: ' + NIV[set.niv].timp + ' secunde pe întrebare' : 'Fără cronometru la nivelul Începător';
    $('hx-s-count').textContent = pool(set.niv).length + ' din ' + C.items.length;
    $('hx-s-nivd').textContent = NIVDESC[set.niv];
  }
  var NIVDESC = {
    1: 'Elementele cele mai importante, o hartă mai aerisită, indicii și explicații. Fără presiunea timpului.',
    2: 'Mai multe elemente pe hartă, indicii doar la cerere (pe jumătate din puncte), întrebări despre țări și vărsare.',
    3: 'Toate elementele, fără indicii. Recunoști forma și scrii singur numele. Apar și întrebări de recapitulare.'
  };
  var MODDESC = {
    fluvii: { mixt: 'Toate tipurile, potrivite nivelului ales.', gaseste: 'Primești numele, atingi cursul pe hartă.', recunoaste: 'Un curs e evidențiat. Spui ce fluviu e.', varsare: 'Alegi marea sau oceanul în care se varsă.', tari: 'Selectezi pe hartă țările străbătute.' },
    lacuri: { mixt: 'Toate tipurile, potrivite nivelului ales.', gaseste: 'Primești numele, atingi lacul pe hartă.', recunoaste: 'Un lac e evidențiat. Spui ce lac e.', tara: 'Atingi pe hartă țara lacului.', caracteristici: 'Suprafață, origine, orașe, granițe.' },
    mari: { mixt: 'Toate tipurile, potrivite nivelului ales.', gaseste: 'Primești numele, atingi marea pe hartă.', recunoaste: 'O mare e evidențiată. Spui ce mare e.', pozitie: 'Primești o descriere, atingi marea.', riverane: 'Selectezi pe hartă țările cu ieșire la mare.' }
  };

  function go(bac) {
    var niv = set.niv, o;
    // Bacalaureat: toate elementele, toate tipurile de întrebări, 20 de întrebări, fără cronometru
    if (bac) o = { bac: true, niv: 3, n: 20, scris: false, timp: false, items: C.items, tipuri: ['gaseste', 'gaseste', 'recunoaste', 'recunoaste', TIP_C, TIP_C, TIP_D, 'recap'] };
    else o = { niv: niv, n: set.n, scris: NIV[niv].scris, timp: !!(set.timp && NIV[niv].timp), tipuri: set.mod === 'mixt' ? NIV[niv].tipuri : [set.mod] };
    S0 = o; startRound(o);
  }
  var S0 = null;

  // ---------- legături ----------
  $('hx-go').addEventListener('click', function () { go(false); });
  $('hx-bac').addEventListener('click', function () { go(true); });
  $('hx-s-timp').addEventListener('change', function () { set.timp = this.checked; saveSet(); });
  $('hx-next').addEventListener('click', next);
  $('hx-hint-btn').addEventListener('click', useHint);
  $('hx-exit').addEventListener('click', function () { clearInterval(timerId); S = null; show('start'); });
  $('hx-r-again').addEventListener('click', function () { var o = Object.assign({}, S0); delete o.qs; startRound(o); });
  $('hx-r-again2').addEventListener('click', function () {
    var o = Object.assign({}, S0, { repeta: true, n: Math.max(4, Math.min(S.wrong.length * 2, 20)), tipuri: ['gaseste', 'recunoaste'], scris: false }); o.items = S.wrong; delete o.bac; startRound(o);
  });
  $('hx-r-set').addEventListener('click', function () { show('start'); });
  document.addEventListener('keydown', function (e) {
    if (!S || $('hx-play').hidden || e.target.tagName === 'INPUT') { if (e.key === 'Enter' && S && S.answered && !$('hx-play').hidden && e.target.tagName === 'INPUT') { e.preventDefault(); next(); } return; }
    if (e.key === 'Enter' && S.answered) { e.preventDefault(); next(); return; }
    var k = parseInt(e.key, 10);
    if (!S.answered && k >= 1 && k <= 4 && S.Q.ans.type === 'choice') answerChoice(k - 1);
  });
  drawStart();
  var u = new URLSearchParams(location.search);
  if (u.get('mod') === 'bac') go(true);

  // pentru teste: starea curentă (nu schimbă nimic)
  window.HIDRO_JOC = { state: function () { return S; }, map: function () { return map; }, ready: ready, cfg: C, plan: plan, pick: onPick };
})();
