// Atlasul Timpului: interfața (axa temporală, fișa entității, filtre, Compară istoria, Evoluția României).
(function () {
  'use strict';
  var A = window.ATLAS, $ = function (id) { return document.getElementById(id); };
  var atlas = new A.Atlas(), harta = new AtlasHarta($('at-map'), atlas);
  var S = { mod: 'exploreaza', an: 1914, moment: null, sel: null, filtre: null, cmp: { a: 1914, b: 1920, lay: 'swipe', split: 50 }, ro: null };
  var ls = { get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; }
  var JUMPS = [-3000, -550, -323, 117, 476, 800, 1206, 1453, 1492, 1648, 1789, 1815, 1871, 1914, 1919, 1939, 1945, 1960, 1991, 2026];
  var PRESETS = [[476, 800], [1453, 1700], [1815, 1914], [1914, 1945], [1945, 1991], [1991, 2026]];

  // ---------- axa temporală: fiecare perioadă are aceeași lățime, ca să se vadă și secolele recente ----------
  var PER = A.PERIOADE;
  function pos(an) {
    for (var i = 0; i < PER.length; i++) { var p = PER[i]; if (an <= p.b || i === PER.length - 1) return (i + Math.max(0, Math.min(1, (an - p.a) / (p.b - p.a)))) / PER.length; }
  }
  function anDin(x) {
    var i = Math.min(PER.length - 1, Math.max(0, Math.floor(x * PER.length))), p = PER[i], f = x * PER.length - i;
    var a = Math.round(p.a + f * (p.b - p.a)); return a === 0 ? 1 : a;
  }
  function deseneazaAxa() {
    var bands = $('at-bands'); bands.textContent = '';
    PER.forEach(function (p, i) { var b = el('button', 'at-band', '<span>' + esc(p.n) + '</span>'); b.type = 'button'; b.style.left = (i / PER.length * 100) + '%'; b.style.width = (100 / PER.length) + '%'; b.title = p.n + ' (' + A.fmtAn(p.a) + ' – ' + A.fmtAn(p.b) + ')'; b.addEventListener('click', function () { mergiLa(primulMoment(p)); }); bands.appendChild(b); });
    var ticks = $('at-ticks'); ticks.textContent = '';
    atlas.momente.forEach(function (m) { var t = el('button', 'at-tick'); t.type = 'button'; t.style.left = (pos(m.an) * 100) + '%'; t.title = 'Hartă: ' + A.fmtAn(m.an); t.setAttribute('aria-label', 'Hartă disponibilă: ' + A.fmtAn(m.an)); t.setAttribute('data-an', m.an); t.addEventListener('click', function () { mergiLa(m.an); }); ticks.appendChild(t); });
    atlas.evenimente.forEach(function (e) { var t = el('button', 'at-ev'); t.type = 'button'; t.style.left = (pos(e.an) * 100) + '%'; t.title = A.fmtAn(e.an) + ': ' + e.titlu; t.setAttribute('aria-label', 'Eveniment: ' + A.fmtAn(e.an) + ', ' + e.titlu); t.addEventListener('click', function () { arataEveniment(e); }); ticks.appendChild(t); });
    var j = $('at-jumps'); j.textContent = '';
    JUMPS.forEach(function (a) { var b = el('button', 'at-chip', A.fmtAn(a)); b.type = 'button'; b.addEventListener('click', function () { mergiLa(a); }); j.appendChild(b); });
  }
  function primulMoment(p) { for (var i = 0; i < atlas.momente.length; i++) if (atlas.momente[i].an >= p.a) return Math.max(atlas.momente[i].an, p.a); return p.a; }
  function puneDeget(an) { var t = $('at-thumb'); t.style.left = (pos(an) * 100) + '%'; $('at-thumb-l').textContent = A.fmtAn(an); t.setAttribute('aria-valuenow', an); t.setAttribute('aria-valuetext', A.fmtAn(an)); }
  (function () {   // trage de deget, săgeți pentru momentul anterior/următor
    var tr = $('at-track'), th = $('at-thumb'), drag = false;
    function at(e) { var r = tr.getBoundingClientRect(); return anDin(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }
    tr.addEventListener('pointerdown', function (e) { if (e.target.closest('.at-tick,.at-ev,.at-band')) return; drag = true; tr.setPointerCapture(e.pointerId); puneDeget(at(e)); });
    tr.addEventListener('pointermove', function (e) { if (drag) puneDeget(at(e)); });
    tr.addEventListener('pointerup', function (e) { if (!drag) return; drag = false; mergiLa(at(e)); });
    th.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); pas(-1); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); pas(1); }
      if (e.key === 'Home') { e.preventDefault(); mergiLa(atlas.momente[0].an); }
      if (e.key === 'End') { e.preventDefault(); mergiLa(2026); }
    });
  })();
  function pas(d) {
    if (S.mod === 'romania') { var L = atlas.romania, i = L.findIndex(function (m) { return m.k === S.ro; }); var n = L[Math.max(0, Math.min(L.length - 1, i + d))]; if (n) romania(n.k); return; }
    var M = atlas.momente, k = M.findIndex(function (m) { return m.an === S.moment; }), m = M[Math.max(0, Math.min(M.length - 1, k + d))];
    mergiLa(m.an);
  }

  // ---------- explorează ----------
  function mergiLa(an, opt) {
    opt = opt || {};
    if (S.mod !== 'exploreaza' && S.mod !== 'quiz') schimbaMod('exploreaza', true);
    S.an = an; puneDeget(an);
    var m = A.apropiat(atlas.momente, an);
    var load = atlas.lume(m.an);
    return load.then(function (d) {
      if (S.an !== an) return;   // utilizatorul a ales între timp alt an
      S.moment = m.an;
      harta.arata(d[0], d[1], { tip: 'lume', an: m.an, eticheta: 'Harta politică a lumii, ' + A.fmtAn(m.an) });
      var p = A.perioada(an);
      $('at-per').textContent = p.n;
      $('at-an').textContent = A.fmtAn(an);
      var src = m.sursa === 'ne' ? 'Natural Earth (frontiere de facto, 2026)' : 'historical-basemaps';
      var nota = (m.an !== an ? 'Nu avem o hartă pentru ' + A.fmtAn(an) + '. Arătăm cea mai apropiată hartă documentată: ' + A.fmtAn(m.an) + '. Nu desenăm granițe pentru anii dintre hărți. ' : 'Harta din ' + A.fmtAn(m.an) + '. ') +
        'Sursa: ' + src + '.' + (m.sursa === 'hb' ? ' Granițe aproximative: ' + m.prec[1] + ' din ' + m.n + '.' : '');
      $('at-nota').textContent = nota;
      var er = atlas.erori[String(m.an)] || [];
      $('at-erori-btn').hidden = !er.length; $('at-erori').hidden = true;
      $('at-erori-btn').textContent = '⚠ ' + er.length + (er.length === 1 ? ' eroare cunoscută' : ' erori cunoscute') + ' în sursa acestei hărți';
      $('at-erori').innerHTML = er.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
      $('at-lg-dis').hidden = m.sursa !== 'ne';
      Array.prototype.forEach.call(document.querySelectorAll('.at-tick'), function (t) { t.classList.toggle('on', +t.getAttribute('data-an') === m.an); });
      $('at-fav').setAttribute('aria-pressed', String(ls.get('hm-atlas-fav', []).indexOf(m.an) !== -1));
      $('at-fav').textContent = ls.get('hm-atlas-fav', []).indexOf(m.an) !== -1 ? '★' : '☆';
      var rec = ls.get('hm-atlas-recent', []).filter(function (x) { return x !== m.an; }); rec.unshift(m.an); ls.set('hm-atlas-recent', rec.slice(0, 8));
      url();
      // păstrăm entitatea selectată, dacă există și în noul moment (sau cineva urmărește evoluția ei)
      if (S.sel) { var id = harta.idDupaNume(S.sel.nume); if (id) { harta.selecteaza(id, atlas.nume(harta.ents[id])); if (opt.focus) harta.map.focus([id], true); fisa(harta.ents[id], id); } else if (!opt.pastreaza) { harta.selecteaza(null); inchide(); S.sel = null; } else fisaLipsa(); }
      if (opt.dupa) opt.dupa();
    }).catch(function () { $('at-nota').textContent = 'Harta nu s-a putut încărca. Verifică internetul și încearcă din nou.'; });
  }
  function arataEveniment(e) {
    mergiLa(e.an).then(function () {
      var c = $('at-side-c');
      c.innerHTML = '<p class="at-eyebrow">Eveniment · ' + (e.c ? 'c. ' : '') + esc(A.fmtAn(e.an)) + '</p><h2>' + esc(e.titlu) + '</h2><p>' + esc(e.text) + '</p>';
      if (e.compara) { var b = el('button', 'at-btn', 'Compară ' + A.fmtAn(e.compara[0]) + ' cu ' + A.fmtAn(e.compara[1])); b.type = 'button'; b.addEventListener('click', function () { S.cmp.a = e.compara[0]; S.cmp.b = e.compara[1]; schimbaMod('compara'); }); c.appendChild(b); }
      deschide();
    });
  }
  harta.onPick = function (e, id) {
    if (S.mod === 'quiz') { if (window.ATLAS_QUIZ) window.ATLAS_QUIZ.pick(e, id); return; }
    S.sel = { nume: e.n }; harta.selecteaza(id, atlas.nume(e)); fisa(e, id);
  };

  // ---------- fișa entității ----------
  function fisa(e, id) {
    var an = harta.ctx.an, f = atlas.fisa(e, an), t = atlas.tip(e, an), c = $('at-side-c'), h = '';
    h += '<p class="at-eyebrow">' + esc(A.TIPURI[t] || t) + (f ? '' : ' · clasificare automată după denumire') + '</p>';
    h += '<h2>' + esc(f ? f.ro : atlas.nume(e)) + '</h2>';
    if (atlas.nume(e) !== e.n) h += '<p class="at-src-n">Denumirea din sursă: ' + esc(e.n) + '</p>';
    h += '<p class="at-prec b' + (e.b || 1) + '">Graniță ' + esc(A.PRECIZIE[e.b || 1]) + (e.t === 'popor' ? ' · zonă locuită de un popor sau o cultură, nu granița unui stat' : '') + '</p>';
    if (e.t === 'disputat') h += '<p class="at-warn-b">Teritoriu disputat. ' + (e.s ? 'Administrat sau revendicat de: ' + esc(atlas.numeRo[e.s] || e.s) + '. ' : '') + 'Statutul lui nu este recunoscut de toate statele; harta arată situația de facto.</p>';
    if (e.s && e.t !== 'disputat') h += '<p>Sub autoritatea: <b>' + esc(atlas.numeRo[e.s] || e.s) + '</b></p>';
    if (e.d) h += '<p>Acest contur este valabil între <b>' + esc(e.d[0]) + '</b> și <b>' + esc(e.d[1] || 'azi') + '</b> (OpenHistoricalMap).</p>';
    if (f) {
      var rows = [['Perioada', f.perioada], ['Capitala', f.capitala], ['Conducători reprezentativi', f.conducatori && f.conducatori.join(', ')], ['Regiunea', f.regiune], ['Apariția', f.aparitie], ['Dispariția sau transformarea', f.disparitie], ['Succesori', f.succesori && f.succesori.length ? f.succesori.join(', ') : '']];
      h += '<dl class="at-dl">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
    } else h += '<p class="at-muted">Pentru această entitate nu avem încă o fișă istorică verificată. Arătăm doar ce spune sursa cartografică.</p>';
    var src = harta.ctx.tip === 'ro' ? (e.ohm ? 'OpenHistoricalMap, relația <a href="https://www.openhistoricalmap.org/relation/' + e.ohm + '" rel="noopener" target="_blank">' + e.ohm + '</a> (CC0)' : 'historical-basemaps (GPL-3.0), harta din ' + A.fmtAn(an)) :
      (harta.ctx.an === 2026 ? 'Natural Earth (domeniu public)' : 'historical-basemaps (GPL-3.0), harta din ' + A.fmtAn(an));
    h += '<p class="at-srcs">Geometrie: ' + src + '.' + (e.w ? ' <a href="' + esc(e.w) + '" rel="noopener" target="_blank">Wikipedia</a>' : '') + (e.wd ? ' <a href="https://www.wikidata.org/wiki/' + esc(e.wd) + '" rel="noopener" target="_blank">Wikidata</a>' : '') + (f ? ' · Fișa: sinteze de istorie (Britannica, manuale).' : '') + '</p>';
    c.innerHTML = h;
    if (harta.ctx.tip === 'lume') {
      var b = el('button', 'at-btn at-btn-gold', 'Vezi evoluția acestei entități'); b.type = 'button';
      b.addEventListener('click', function () { evolutie(e); });
      c.appendChild(b);
    }
    deschide();
  }
  function fisaLipsa() { $('at-side-c').innerHTML = '<p class="at-muted">Entitatea urmărită nu apare pe harta din ' + esc(A.fmtAn(S.moment)) + '.</p>' + ($('at-evo') ? $('at-evo').outerHTML : ''); legaEvolutie(); }
  var evoAni = [], evoT = 0;
  function evolutie(e) {
    var an = harta.ctx.an, ani = atlas.evolutie(e, an), f = atlas.fisa(e, an);
    S.sel = { nume: f ? f.nume : [e.n] };
    var box = el('div', 'at-evo'); box.id = 'at-evo';
    box.innerHTML = '<h3>Evoluția: ' + esc(f ? f.ro : atlas.nume(e)) + '</h3><p class="at-muted">Apare pe ' + ani.length + (ani.length === 1 ? ' hartă' : ' hărți') + '. Alege un moment sau pornește animația.</p><div class="at-evo-ani">' +
      ani.map(function (x) { return '<button type="button" class="at-chip" data-an="' + x.an + '">' + esc(A.fmtAn(x.an)) + '</button>'; }).join('') + '</div><button type="button" class="at-btn" id="at-evo-play">▶ Animează</button>';
    var old = $('at-evo'); if (old) old.remove();
    $('at-side-c').appendChild(box);
    evoAni = ani.map(function (x) { return x.an; });
    legaEvolutie();
  }
  function legaEvolutie() {
    var box = $('at-evo'); if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('.at-chip'), function (b) { b.classList.toggle('on', +b.getAttribute('data-an') === S.moment); b.onclick = function () { opreste(); mergiLa(+b.getAttribute('data-an'), { pastreaza: true, focus: true }); }; });
    var p = $('at-evo-play'); if (p) p.onclick = function () { if (evoT) { opreste(); return; } p.textContent = '■ Oprește'; var i = Math.max(0, evoAni.indexOf(S.moment)); (function step() { if (i >= evoAni.length) { opreste(); return; } mergiLa(evoAni[i++], { pastreaza: true }); evoT = setTimeout(step, 1600); })(); };
  }
  function opreste() { clearTimeout(evoT); evoT = 0; var p = $('at-evo-play'); if (p) p.textContent = '▶ Animează'; }
  function deschide() { $('at-side').hidden = false; document.body.classList.add('at-side-on'); }
  function inchide() { $('at-side').hidden = true; document.body.classList.remove('at-side-on'); opreste(); }
  $('at-side-x').addEventListener('click', function () { inchide(); S.sel = null; if (harta.map) harta.selecteaza(null); });

  // ---------- filtre ----------
  function deseneazaFiltre() {
    var h = $('at-filtre'); h.textContent = '';
    var all = el('button', 'at-chip', 'Toate'); all.type = 'button'; all.setAttribute('aria-pressed', String(!S.filtre));
    all.addEventListener('click', function () { S.filtre = null; aplicaFiltre(); });
    h.appendChild(all);
    A.FILTRE.forEach(function (t) {
      var b = el('button', 'at-chip', esc(A.TIPURI[t].split(' (')[0])); b.type = 'button'; b.setAttribute('aria-pressed', String(!!S.filtre && S.filtre.indexOf(t) !== -1));
      b.addEventListener('click', function () { var f = S.filtre ? S.filtre.slice() : []; var i = f.indexOf(t); if (i === -1) f.push(t); else f.splice(i, 1); S.filtre = f.length ? f : null; aplicaFiltre(); });
      h.appendChild(b);
    });
  }
  function aplicaFiltre() { harta.filtreaza(S.filtre); deseneazaFiltre(); }
  $('at-erori-btn').addEventListener('click', function () { $('at-erori').hidden = !$('at-erori').hidden; });
  $('at-fav').addEventListener('click', function () {
    var f = ls.get('hm-atlas-fav', []), i = f.indexOf(S.moment); if (i === -1) f.push(S.moment); else f.splice(i, 1); ls.set('hm-atlas-fav', f.sort(function (a, b) { return a - b; }));
    this.textContent = i === -1 ? '★' : '☆'; this.setAttribute('aria-pressed', String(i === -1));
  });
  $('at-prev').addEventListener('click', function () { pas(-1); });
  $('at-next').addEventListener('click', function () { pas(1); });
  $('at-go').addEventListener('submit', function (e) { e.preventDefault(); var v = parseInt($('at-inp').value, 10); if (!v) return; mergiLa(v * +$('at-era').value); });

  // ---------- Compară istoria ----------
  var ha = new AtlasHarta($('at-cmp-a'), atlas), hb = new AtlasHarta($('at-cmp-b'), atlas);
  ha.onView = function (v) { hb.urmeaza(v); }; hb.onView = function (v) { ha.urmeaza(v); };
  ha.onPick = function (e, id) { ha.selecteaza(id, atlas.nume(e)); };
  hb.onPick = function (e, id) { hb.selecteaza(id, atlas.nume(e)); };
  function incarca(desc) {
    if (desc.k) { var m = atlas.romania.find(function (x) { return x.k === desc.k; }); return atlas.regiune(desc.k).then(function (d) { return { d: d, ctx: { tip: 'ro', an: m.sursa === 'hb' ? m.an : parseInt(m.data, 10), eticheta: m.titlu }, t: m.titlu + ' (' + m.eticheta + ')' }; }); }
    var mm = A.apropiat(atlas.momente, desc.an);
    return atlas.lume(mm.an).then(function (d) { return { d: d, ctx: { tip: 'lume', an: mm.an, eticheta: 'Harta din ' + A.fmtAn(mm.an) }, t: A.fmtAn(mm.an) + (mm.an !== desc.an ? ' (cea mai apropiată hartă de ' + A.fmtAn(desc.an) + ')' : '') }; });
  }
  function compara() {
    var c = S.cmp;
    Promise.all([incarca(c.ka ? { k: c.ka } : { an: c.a }), incarca(c.kb ? { k: c.kb } : { an: c.b })]).then(function (r) {
      ha.arata(r[0].d[0], r[0].d[1], r[0].ctx); hb.arata(r[1].d[0], r[1].d[1], r[1].ctx);
      hb.urmeaza(ha.map.vb);
      $('at-cmp-la').textContent = r[0].t; $('at-cmp-lb').textContent = r[1].t;
      $('at-per').textContent = 'Compară istoria'; $('at-an').textContent = r[0].t.split(' (')[0] + ' → ' + r[1].t.split(' (')[0];
      $('at-nota').textContent = 'Trage de separator ca să vezi diferențele. Aceeași proiecție și aceeași scară pe ambele hărți.';
      $('at-erori-btn').hidden = true; $('at-erori').hidden = true;
      // ce a apărut și ce a dispărut (după denumirile din sursă)
      var na = {}, nb = {}; Object.keys(ha.ents).forEach(function (i) { na[ha.ents[i].n] = i; }); Object.keys(hb.ents).forEach(function (i) { nb[hb.ents[i].n] = i; });
      var apar = Object.keys(nb).filter(function (n) { return !na[n] && hb.ents[nb[n]].t !== 'popor'; }), disp = Object.keys(na).filter(function (n) { return !nb[n] && ha.ents[na[n]].t !== 'popor'; });
      apar.forEach(function (n) { hb.map.countries[nb[n]] && hb.map.countries[nb[n]].el.setAttribute('data-nou', '1'); });
      disp.forEach(function (n) { ha.map.countries[na[n]] && ha.map.countries[na[n]].el.setAttribute('data-disp', '1'); });
      var nm = function (n) { return atlas.numeRo[n] || n; }, srt = function (l) { return l.map(nm).sort(function (x, y) { return x.localeCompare(y, 'ro'); }); };
      var ev = c.ka || c.kb ? [] : atlas.evenimenteIntre(r[0].ctx.an, r[1].ctx.an);
      var box = $('at-side-c');
      box.innerHTML = '<p class="at-eyebrow">Compară istoria</p><h2>' + esc(r[0].t.split(' (')[0]) + ' → ' + esc(r[1].t.split(' (')[0]) + '</h2>' + panouCompara() +
        (ev.length ? '<h3>Ce s-a întâmplat între timp</h3><ul class="at-evl">' + ev.map(function (e) { return '<li><b>' + (e.c ? 'c. ' : '') + esc(A.fmtAn(e.an)) + '</b> ' + esc(e.titlu) + '. <span>' + esc(e.text) + '</span></li>'; }).join('') + '</ul>' : '') +
        '<h3>Au apărut pe hartă (' + apar.length + ')</h3><p class="at-list">' + esc(srt(apar).join(' · ') || 'nimic') + '</p>' +
        '<h3>Au dispărut de pe hartă (' + disp.length + ')</h3><p class="at-list">' + esc(srt(disp).join(' · ') || 'nimic') + '</p>' +
        '<p class="at-muted">Listele compară denumirile din sursa cartografică. O denumire nouă poate însemna un stat nou, dar și o redenumire sau o împărțire administrativă: citește fișa entității înainte să tragi concluzii. Granițele schimbate ale aceleiași entități se văd cu separatorul.</p>';
      legaPanouCompara(); deschide();
    });
  }
  function optiuni(sel) { return atlas.momente.map(function (m) { return '<option value="' + m.an + '"' + (m.an === sel ? ' selected' : '') + '>' + esc(A.fmtAn(m.an)) + '</option>'; }).join(''); }
  function panouCompara() {
    var c = S.cmp;
    if (c.ka || c.kb) return '<p class="at-muted">Comparație în modul „Evoluția României”.</p><div class="at-row"><button type="button" class="at-btn" id="at-lay">' + (c.lay === 'swipe' ? 'Hărți alăturate' : 'Cu separator') + '</button></div>';
    return '<div class="at-row"><label>Primul moment <select id="at-ca">' + optiuni(A.apropiat(atlas.momente, c.a).an) + '</select></label><label>Al doilea <select id="at-cb">' + optiuni(A.apropiat(atlas.momente, c.b).an) + '</select></label></div>' +
      '<div class="at-presets">' + PRESETS.map(function (p) { return '<button type="button" class="at-chip" data-p="' + p[0] + ',' + p[1] + '">' + A.fmtAn(p[0]) + ' / ' + A.fmtAn(p[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="at-row"><button type="button" class="at-btn" id="at-lay">' + (c.lay === 'swipe' ? 'Hărți alăturate' : 'Cu separator') + '</button><label class="at-ck"><input type="checkbox" id="at-diff" checked> Evidențiază ce apare și ce dispare</label></div>';
  }
  function legaPanouCompara() {
    var c = S.cmp;
    if ($('at-ca')) { $('at-ca').onchange = function () { c.a = +this.value; compara(); url(); }; $('at-cb').onchange = function () { c.b = +this.value; compara(); url(); }; }
    Array.prototype.forEach.call(document.querySelectorAll('[data-p]'), function (b) { b.onclick = function () { var p = b.getAttribute('data-p').split(','); c.a = +p[0]; c.b = +p[1]; compara(); url(); }; });
    $('at-lay').onclick = function () { c.lay = c.lay === 'swipe' ? 'side' : 'swipe'; aranjeaza(); this.textContent = c.lay === 'swipe' ? 'Hărți alăturate' : 'Cu separator'; };
    if ($('at-diff')) $('at-diff').onchange = function () { $('at-cmp').classList.toggle('no-diff', !this.checked); };
  }
  function aranjeaza() {
    var c = S.cmp, box = $('at-cmp');
    box.classList.toggle('side', c.lay === 'side');
    $('at-cmp-b').style.clipPath = c.lay === 'swipe' ? 'inset(0 0 0 ' + c.split + '%)' : '';
    $('at-split').style.left = c.split + '%'; $('at-split').setAttribute('aria-valuenow', Math.round(c.split));
    if (ha.map) setTimeout(function () { ha.map.setView(ha.map.vb); }, 30);
  }
  (function () {
    var sp = $('at-split'), drag = false, box = $('at-cmp');
    sp.addEventListener('pointerdown', function (e) { drag = true; sp.setPointerCapture(e.pointerId); e.stopPropagation(); });
    sp.addEventListener('pointermove', function (e) { if (!drag) return; var r = box.getBoundingClientRect(); S.cmp.split = Math.max(2, Math.min(98, (e.clientX - r.left) / r.width * 100)); aranjeaza(); });
    sp.addEventListener('pointerup', function () { drag = false; });
    sp.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') S.cmp.split = Math.max(2, S.cmp.split - 5); else if (e.key === 'ArrowRight') S.cmp.split = Math.min(98, S.cmp.split + 5); else return; e.preventDefault(); aranjeaza(); });
  })();

  // ---------- Evoluția României ----------
  function romania(k) {
    var m = atlas.romania.find(function (x) { return x.k === k; }) || atlas.romania[0];
    S.ro = m.k;
    return atlas.regiune(m.k).then(function (d) {
      if (S.ro !== m.k) return;
      harta.arata(d[0], d[1], { tip: 'ro', an: m.sursa === 'hb' ? m.an : parseInt(m.data, 10), eticheta: 'Spațiul românesc: ' + m.titlu });
      $('at-per').textContent = 'Evoluția României · ' + m.eticheta; $('at-an').textContent = m.titlu;
      $('at-nota').textContent = m.sursa === 'ohm' ? 'Granițe la data de ' + m.data.replace(/^0+/, '') + ', după OpenHistoricalMap.' : 'Granițe aproximative, după historical-basemaps (anul ' + A.fmtAn(m.an) + ').';
      $('at-erori-btn').hidden = true; $('at-erori').hidden = true; $('at-lg-dis').hidden = true;
      var i = atlas.romania.indexOf(m), c = $('at-side-c');
      c.innerHTML = '<p class="at-eyebrow">Evoluția României · ' + (i + 1) + ' din ' + atlas.romania.length + '</p><h2>' + esc(m.titlu) + '</h2><p>' + esc(m.text) + '</p><h3>Ce arată harta</h3><p>' + esc(m.harta) + '</p>' +
        (m.lipsa ? '<p class="at-warn-b">' + esc(m.lipsa) + '</p>' : '') +
        '<p class="at-srcs">' + (m.sursa === 'ohm' ? 'Geometrie: OpenHistoricalMap (CC0), granițe valabile la ' + esc(m.data.replace(/^0+/, '')) + '. Atinge o entitate pentru detalii și sursă.' : 'Geometrie: historical-basemaps (GPL-3.0), aproximativă.') + '</p>' +
        '<div class="at-ro-list">' + atlas.romania.map(function (x) { return '<button type="button" class="at-chip' + (x.k === m.k ? ' on' : '') + '" data-k="' + x.k + '">' + esc(x.eticheta) + '</button>'; }).join('') + '</div>' +
        (i > 0 ? '<button type="button" class="at-btn" id="at-ro-cmp">Compară cu momentul anterior (' + esc(atlas.romania[i - 1].eticheta) + ')</button>' : '');
      Array.prototype.forEach.call(c.querySelectorAll('[data-k]'), function (b) { b.onclick = function () { romania(b.getAttribute('data-k')); }; });
      if ($('at-ro-cmp')) $('at-ro-cmp').onclick = function () { S.cmp.ka = atlas.romania[i - 1].k; S.cmp.kb = m.k; schimbaMod('compara'); };
      Array.prototype.forEach.call(document.querySelectorAll('.at-tick'), function (t) { t.classList.remove('on'); });
      puneDeget(m.sursa === 'hb' ? m.an : parseInt(m.data, 10));
      deschide(); url();
    });
  }

  // ---------- moduri și adresă ----------
  function schimbaMod(mod, linistit) {
    if (S.mod === 'quiz' && mod !== 'quiz' && window.ATLAS_QUIZ) window.ATLAS_QUIZ.stop();
    S.mod = mod;
    Array.prototype.forEach.call(document.querySelectorAll('.at-modes button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mod') === mod)); });
    document.body.setAttribute('data-mod', mod);
    $('at-map').hidden = mod === 'compara'; $('at-cmp').hidden = mod !== 'compara';
    if (mod !== 'compara') { S.cmp.ka = S.cmp.kb = null; }
    if (linistit) return;
    inchide(); S.sel = null;
    if (mod === 'exploreaza') mergiLa(S.an);
    if (mod === 'compara') { aranjeaza(); compara(); }
    if (mod === 'romania') romania(S.ro || atlas.romania[0].k);
    if (mod === 'quiz' && window.ATLAS_QUIZ) window.ATLAS_QUIZ.start();
    url();
  }
  Array.prototype.forEach.call(document.querySelectorAll('.at-modes button'), function (b) { b.addEventListener('click', function () { schimbaMod(b.getAttribute('data-mod')); }); });
  function url() {
    var q = new URLSearchParams();
    if (S.mod !== 'exploreaza') q.set('mod', S.mod);
    if (S.mod === 'exploreaza') q.set('an', S.an);
    if (S.mod === 'compara' && !S.cmp.ka) { q.set('a', S.cmp.a); q.set('b', S.cmp.b); }
    if (S.mod === 'romania') q.set('k', S.ro);
    history.replaceState(null, '', '?' + q.toString());
  }

  // ---------- pornire ----------
  atlas.init().then(function () {
    deseneazaAxa(); deseneazaFiltre();
    var q = new URLSearchParams(location.search), mod = q.get('mod') || 'exploreaza';
    if (q.get('an')) S.an = parseInt(q.get('an'), 10) || S.an;
    if (q.get('a')) S.cmp.a = parseInt(q.get('a'), 10); if (q.get('b')) S.cmp.b = parseInt(q.get('b'), 10);
    if (q.get('k')) S.ro = q.get('k');
    if (mod === 'exploreaza') mergiLa(S.an); else schimbaMod(mod);
  }).catch(function () { $('at-nota').textContent = 'Atlasul nu s-a putut încărca. Verifică internetul și reîncarcă pagina.'; });

  // pentru quiz și pentru teste
  window.ATLAS_APP = { atlas: atlas, harta: harta, stare: S, mergiLa: mergiLa, romania: romania, schimbaMod: schimbaMod, compara: compara, ha: ha, hb: hb, deschide: deschide, inchide: inchide };
})();
