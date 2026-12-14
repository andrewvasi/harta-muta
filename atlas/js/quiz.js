// Atlasul Timpului: quiz opțional pe harta istorică. Atlasul rămâne explorare; quiz-ul e un mod separat.
(function () {
  'use strict';
  var A = window.ATLAS, $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  var NIV = [
    { n: 'Începător', tipuri: ['imperiu', 'atinge', 'capitala'], x: 1 },
    { n: 'Intermediar', tipuri: ['imperiu', 'atinge', 'capitala', 'an', 'eveniment'], x: 1.5 },
    { n: 'Avansat', tipuri: ['imperiu', 'atinge', 'capitala', 'an', 'eveniment', 'succesor', 'schimbare'], x: 2 },
    { n: 'Expert', tipuri: ['imperiu', 'atinge', 'an', 'eveniment', 'succesor', 'schimbare'], x: 3 }
  ];
  var MARI = ['imperiul-roman', 'bizant', 'otoman', 'mongol', 'sfantul-imperiu', 'ahemenid', 'alexandru', 'carolingian', 'imperiul-rus', 'urss', 'austro-ungaria', 'abbasid', 'inca', 'aztec', 'egipt-antic', 'han', 'qing', 'mogul', 'romania'];
  // schimbări vizibile între două hărți din sursă (verificate pe date: entitatea există doar în a doua, respectiv doar în prima)
  var SCHIMBARI = [
    { a: 1914, b: 1920, q: 'Ce stat nou apare în Europa Centrală între 1914 și 1920?', ok: 'Cehoslovacia', rau: ['Austro-Ungaria', 'Imperiul German', 'Serbia'] },
    { a: 1400, b: 1492, q: 'Ce imperiu dispare de pe hartă între 1400 și 1492?', ok: 'Imperiul Bizantin', rau: ['Imperiul Otoman', 'Sfântul Imperiu Roman', 'Regatul Ungariei'] },
    { a: 1815, b: 1878, q: 'Ce stat unificat apare în centrul Europei între 1815 și 1878?', ok: 'Germania', rau: ['Prusia', 'Austria', 'Polonia'] },
    { a: 1960, b: 1994, q: 'Ce federație se destramă între 1960 și 1994?', ok: 'URSS', rau: ['Statele Unite ale Americii', 'Elveția', 'India'] },
    { a: 400, b: 600, q: 'Ce imperiu dispare din vestul Europei între 400 și 600?', ok: 'Imperiul Roman de Apus', rau: ['Imperiul Roman de Răsărit', 'Imperiul Sasanid', 'Imperiul Gupta'] }
  ];
  var app, Q = null, S = null;
  function sidebar(h) { var c = $('at-side-c'); c.innerHTML = h; app.deschide(); return c; }
  function start() {
    app = window.ATLAS_APP; S = null;
    var c = sidebar('<p class="at-eyebrow">Quiz · opțional</p><h2>Testează-ți harta istorică</h2><p>10 întrebări pe hărțile din atlas. Punctajul crește cu dificultatea.</p><div class="at-quiz-niv">' +
      NIV.map(function (n, i) { return '<button type="button" class="at-btn" data-n="' + i + '"><b>' + esc(n.n) + '</b><span>×' + n.x + ' puncte</span></button>'; }).join('') + '</div><p class="at-muted">Recordul tău: ' + (parseInt(localStorage.getItem('hm-best-atlas'), 10) || 0) + ' puncte.</p>');
    Array.prototype.forEach.call(c.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { joaca(+b.getAttribute('data-n')); }; });
    $('at-per').textContent = 'Quiz'; $('at-an').textContent = 'Atlasul Timpului'; $('at-nota').textContent = 'Alege dificultatea.';
  }
  function joaca(niv) { S = { niv: niv, i: 0, n: 10, ok: 0, scor: 0, tipuri: shuffle(NIV[niv].tipuri) }; urmatoarea(); }
  function cuFisa(e, an) { var f = app.atlas.fisa(e, an); return f && (S.niv > 0 || MARI.indexOf(f.id) !== -1) ? f : null; }
  // un moment și o entitate cu fișă din el
  function entitateAleatoare(cond) {
    var M = shuffle(app.atlas.momente.filter(function (m) { return m.an !== 2026; }));
    var i = 0;
    return (function incearca() {
      var m = M[i++]; if (!m) return Promise.reject(new Error('fără entități'));
      return app.atlas.lume(m.an).then(function (d) {
        var ok = d[0].e.filter(function (e) { var f = cuFisa(e, m.an); return f && (!cond || cond(f)); });
        if (!ok.length) return incearca();
        var e = pick(ok); return { m: m, e: e, f: cuFisa(e, m.an), d: d };
      });
    })();
  }
  function urmatoarea() {
    if (S.i >= S.n) return final();
    var tip = S.tipuri[S.i % S.tipuri.length];
    var p = tip === 'imperiu' || tip === 'atinge' ? entitateAleatoare() : tip === 'capitala' ? entitateAleatoare(function (f) { return !!f.capitala; }) : tip === 'succesor' ? entitateAleatoare(function (f) { return f.succesori && f.succesori.length >= 2; }) : Promise.resolve(null);
    p.then(function (x) { return intrebare(tip, x); }).then(arata).catch(function () { S.tipuri[S.i % S.tipuri.length] = 'imperiu'; urmatoarea(); });
  }
  function intrebare(tip, x) {
    var at = app.atlas, Q = { tip: tip };
    if (tip === 'imperiu' || tip === 'atinge' || tip === 'capitala' || tip === 'succesor') {
      Q.an = x.m.an; Q.e = x.e; Q.f = x.f;
      var alte = shuffle(Object.keys(at.fise).filter(function (k) { return k[0] !== '_' && k !== x.f.id; }).map(function (k) { return at.fise[k]; }));
      if (tip === 'imperiu') { Q.text = 'Ce entitate este evidențiată pe harta din ' + A.fmtAn(Q.an) + '?'; Q.mark = true; Q.opt = shuffle([x.f.ro].concat(alte.slice(0, 3).map(function (f) { return f.ro; }))); Q.ok = x.f.ro; }
      if (tip === 'atinge') { Q.text = 'Atinge pe hartă: ' + x.f.ro + ' (' + A.fmtAn(Q.an) + ').'; Q.atinge = x.f.nume; }
      if (tip === 'capitala') { var cap = function (f) { return f.capitala.split(/[;,]/)[0].replace(/^.*?:\s*/, '').trim(); }; Q.text = 'Care era capitala (sau primul centru politic) pentru ' + x.f.ro + '?'; Q.mark = true; Q.ok = cap(x.f); Q.opt = shuffle([Q.ok].concat(alte.filter(function (f) { return f.capitala && cap(f) !== Q.ok; }).slice(0, 3).map(cap))); }
      if (tip === 'succesor') { Q.text = 'Care dintre acestea a apărut după destrămarea sau transformarea entității ' + x.f.ro + '?'; Q.mark = true; Q.ok = pick(x.f.succesori); var bune = x.f.succesori; Q.opt = shuffle([Q.ok].concat(shuffle(['Imperiul Inca', 'Republica Veneția', 'Regatul Ptolemaic', 'Imperiul Aztec', 'Cartagina', 'Imperiul Mogul', 'Elveția', 'Portugalia']).filter(function (n) { return bune.indexOf(n) === -1; }).slice(0, 3))); }
      Q.d = x.d; return Q;
    }
    if (tip === 'an') {
      var M = app.atlas.momente, k = 1 + Math.floor(Math.random() * (M.length - 2)), m = M[k];
      var dist = S.niv >= 3 ? 1 : S.niv === 2 ? 3 : 6, opt = [m.an];
      [-1, 1, -2, 2, -3, 3].forEach(function (s) { var j = k + s * dist; if (opt.length < 4 && M[j] && opt.indexOf(M[j].an) === -1) opt.push(M[j].an); });
      Q.an = m.an; Q.text = 'Din ce an este această hartă?'; Q.ascunde = true; Q.ok = A.fmtAn(m.an); Q.opt = shuffle(opt).map(A.fmtAn);
      return app.atlas.lume(m.an).then(function (d) { Q.d = d; return Q; });
    }
    if (tip === 'eveniment') {
      var ev = pick(app.atlas.evenimente.filter(function (e) { return e.compara; }));
      Q.an = A.apropiat(app.atlas.momente, ev.compara[1]).an; Q.text = 'Ce eveniment explică schimbările dintre hărțile din ' + A.fmtAn(ev.compara[0]) + ' și ' + A.fmtAn(ev.compara[1]) + '?';
      Q.ok = ev.titlu; Q.opt = shuffle([ev.titlu].concat(shuffle(app.atlas.evenimente.filter(function (e) { return e.compara && (e.compara[1] < ev.compara[0] || e.compara[0] > ev.compara[1]); })).slice(0, 3).map(function (e) { return e.titlu; })));
      Q.inainte = ev.compara[0];
      return app.atlas.lume(Q.an).then(function (d) { Q.d = d; return Q; });
    }
    var s = pick(SCHIMBARI);
    Q.an = s.b; Q.text = s.q; Q.ok = s.ok; Q.opt = shuffle([s.ok].concat(s.rau)); Q.inainte = s.a;
    return app.atlas.lume(s.b).then(function (d) { Q.d = d; return Q; });
  }
  function arata(q) {
    Q = q; Q.gata = false;
    app.harta.arata(Q.d[0], Q.d[1], { tip: 'lume', an: Q.an, eticheta: 'Harta pentru întrebare' });
    $('at-per').textContent = 'Quiz · ' + NIV[S.niv].n + ' · ' + (S.i + 1) + ' din ' + S.n;
    $('at-an').textContent = Q.ascunde ? '?' : A.fmtAn(Q.an);
    $('at-nota').textContent = Q.ascunde ? 'Anul hărții este ascuns.' : '';
    $('at-erori-btn').hidden = true;
    if (Q.mark && Q.e) { var id = Object.keys(app.harta.ents).find(function (k) { return app.harta.ents[k] === Q.e; }); app.harta.selecteaza(id); app.harta.map.focus([id], true); }
    else app.harta.map.reset();
    var h = '<p class="at-eyebrow">Întrebarea ' + (S.i + 1) + ' din ' + S.n + ' · scor ' + Math.round(S.scor) + '</p><h2 class="at-q">' + esc(Q.text) + '</h2>';
    if (Q.opt) h += '<div class="at-opts">' + Q.opt.map(function (o, i) { return '<button type="button" class="at-opt" data-i="' + i + '">' + esc(o) + '</button>'; }).join('') + '</div>';
    else h += '<p class="at-muted">Atinge teritoriul direct pe hartă. Poți mări harta.</p>';
    if (Q.inainte) h += '<button type="button" class="at-btn" id="at-q-ant">Vezi harta din ' + esc(A.fmtAn(Q.inainte)) + '</button>';
    h += '<div id="at-q-fb"></div>';
    var c = sidebar(h);
    Array.prototype.forEach.call(c.querySelectorAll('.at-opt'), function (b) { b.onclick = function () { raspunde(Q.opt[+b.getAttribute('data-i')] === Q.ok, b); }; });
    if ($('at-q-ant')) $('at-q-ant').onclick = function () {
      var b = this, ant = b.getAttribute('data-ant') === '1';
      app.atlas.lume(A.apropiat(app.atlas.momente, ant ? Q.an : Q.inainte).an).then(function (d) {
        app.harta.arata(d[0], d[1], { tip: 'lume', an: ant ? Q.an : Q.inainte, eticheta: 'Harta pentru întrebare' });
        $('at-an').textContent = A.fmtAn(ant ? Q.an : Q.inainte);
        b.setAttribute('data-ant', ant ? '0' : '1'); b.textContent = 'Vezi harta din ' + A.fmtAn(ant ? Q.inainte : Q.an);
      });
    };
  }
  function raspunde(ok, btn) {
    if (Q.gata) return; Q.gata = true;
    Array.prototype.forEach.call(document.querySelectorAll('.at-opt'), function (b) { b.disabled = true; if (b.textContent === Q.ok) b.classList.add('ok'); });
    if (btn && !ok) btn.classList.add('bad');
    if (ok) { S.ok++; S.scor += 100 * NIV[S.niv].x; }
    if (Q.ascunde) $('at-an').textContent = A.fmtAn(Q.an);
    var expl = Q.f ? (Q.f.perioada ? Q.f.ro + ': ' + Q.f.perioada + '.' : '') : '';
    $('at-q-fb').innerHTML = '<div class="at-fb ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? 'Corect!' : 'Nu chiar.') + '</b> Răspunsul: ' + esc(Q.ok) + '. ' + esc(expl) + '</div><button type="button" class="at-btn at-btn-gold" id="at-q-next">' + (S.i + 1 < S.n ? 'Următoarea →' : 'Vezi rezultatul') + '</button>';
    $('at-q-next').onclick = function () { S.i++; urmatoarea(); };
  }
  function final() {
    var best = parseInt(localStorage.getItem('hm-best-atlas'), 10) || 0, scor = Math.round(S.scor);
    try {
      if (scor > best) localStorage.setItem('hm-best-atlas', String(scor));
      localStorage.setItem('hm-xp', String((parseInt(localStorage.getItem('hm-xp'), 10) || 0) + Math.round(scor / 10)));
    } catch (e) {}
    var c = sidebar('<p class="at-eyebrow">Rezultat · ' + esc(NIV[S.niv].n) + '</p><h2>' + S.ok + ' din ' + S.n + ' corecte</h2><p class="at-big">' + scor + ' puncte</p><p>' + (scor > best ? 'Record nou!' : 'Recordul tău: ' + best + ' puncte.') + '</p><button type="button" class="at-btn at-btn-gold" id="at-q-again">Încă o rundă</button>');
    $('at-q-again').onclick = start;
  }
  window.ATLAS_QUIZ = {
    start: start, stop: function () { S = null; Q = null; },
    pick: function (e, id) {
      if (!Q || Q.gata) return;
      if (Q.atinge) { var ok = Q.atinge.indexOf(e.n) !== -1; app.harta.selecteaza(id, app.atlas.nume(e)); if (!ok) { var good = app.harta.idDupaNume(Q.atinge); if (good) { app.harta.map.markCountry(good, 'ok'); app.harta.map.label(good, Q.f.ro, 'ok', true); } } raspunde(ok, null); }
    },
    _stare: function () { return { S: S, Q: Q }; }
  };
})();
