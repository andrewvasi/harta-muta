// Hartopia — „Atlasul viu”: interacțiunile comune tuturor paginilor.
//  • tema (atlasul de noapte implicit, „hârtie” la cerere), păstrată în localStorage „h-tema”
//  • căutarea rapidă: Ctrl+K / ⌘K / „/” sau orice buton [data-av-search]
//  • modul concentrare: butoanele [data-av-focus], ieșire cu Esc
//  • cursorul geografic: pe orice <svg data-proj="…"> (vezi geo-proiectii.js) arată coordonatele, scara și nordul
(function () {
  'use strict';
  var AV = window.HartopiaAV = window.HartopiaAV || {};
  var doc = document, root = doc.documentElement;
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';

  // ---------- tema ----------
  AV.theme = function (t) {
    if (t === undefined) return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    if (t === 'light') { root.setAttribute('data-theme', 'light'); store('h-tema', 'light'); }
    else { root.removeAttribute('data-theme'); store('h-tema', null); }
    var m = doc.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#EADFC6' : '#17120F');
    doc.querySelectorAll('[data-av-theme]').forEach(function (b) { b.setAttribute('aria-pressed', String(t === 'light')); b.textContent = 'Temă: ' + (t === 'light' ? 'hârtie' : 'noapte'); });
  };

  // ---------- modul concentrare ----------
  AV.focus = function (on) {
    if (on === undefined) on = !root.classList.contains('av-focus');
    root.classList.toggle('av-focus', on);
    doc.querySelectorAll('[data-av-focus]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(on));
      var t = b.querySelector('span'); if (t) t.textContent = on ? 'Ieși din concentrare' : 'Concentrare';
    });
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  };

  // ---------- căutarea rapidă: doar rezultate reale, care duc la pagini existente ----------
  var CONT = { E: 'Europa', A: 'Asia', F: 'Africa', N: 'America de Nord și Centrală', S: 'America de Sud', O: 'Australia și Oceania' };
  var STATIC = [
    // [grup, titlu, descriere, adresă, cuvinte-cheie]
    ['Jocuri', 'Capitale', 'Țara și capitala ei, cu harta în față', '/?joc=capitale', 'orase capitala'],
    ['Jocuri', 'Steaguri', '194 de steaguri ale lumii', '/?joc=steaguri', 'drapele flag'],
    ['Jocuri', 'Găsește pe hartă', 'Atingi țara direct pe hartă', '/?joc=harta', 'harta muta tari'],
    ['Jocuri', 'Continente', 'Pune fiecare țară pe continentul ei', '/?joc=continente', ''],
    ['Jocuri', 'Vecinii', 'Cine are frontieră cu cine', '/?joc=vecini', 'granite frontiere'],
    ['Jocuri', 'Mai mare, mai mic', 'Suprafață și populație', '/?joc=compara', 'compara suprafata populatie'],
    ['Jocuri', '3 vieți', 'Fără sfârșit, până la 3 greșeli', '/?joc=viata', 'vieti'],
    ['Jocuri', 'Duel 1 la 1', 'Joci în timp real cu un prieten', '/?joc=duel', 'prieten multiplayer'],
    ['Jocuri', 'GeoExpediția zilei', 'Provocarea zilei: 7 întrebări pentru toată țara', '/geoexpeditia.html', 'provocarea zilei zilnic daily'],
    ['Jocuri', 'Drumul', 'De la o țară la alta, prin vecini', '/drumul.html', 'traseu vecini'],
    ['Jocuri', 'Reședințe de județ', 'Cele 41 de județe și orașele lor', '/?joc=judete', 'romania judete'],
    ['Jocuri', 'Județele pe hartă', 'Găsește județul pe harta României', '/?joc=harta-judete', 'romania judete'],
    ['Jocuri', 'Munții României', 'Masivele Carpaților, pe hartă cu relief', '/?joc=munti', 'carpati relief'],
    ['Jocuri', 'Cunoaște România', 'Munți, râuri, orașe și locuri celebre', '/?joc=romania', ''],
    ['Jocuri', 'Fluviile Europei', '24 de cursuri de apă', '/jocuri/fluviile-europei/', 'hidrografie rauri dunarea'],
    ['Jocuri', 'Lacurile Europei', '22 de lacuri', '/jocuri/lacurile-europei/', 'hidrografie'],
    ['Jocuri', 'Mările Europei', '17 mări', '/jocuri/marile-europei/', 'hidrografie'],
    ['Jocuri', 'Atlasul Timpului', 'Hartă politică a lumii, de-a lungul istoriei', '/atlasul-timpului/', 'istorie granite imperii'],
    ['Jocuri', 'Atlasul Timpului: harta', 'Axa timpului și compararea epocilor', '/atlasul-timpului/harta/', 'istorie'],
    ['Jocuri', 'Atlasul Timpului: quiz', 'Întrebări despre hărțile istorice', '/atlasul-timpului/harta/?mod=quiz', 'istorie'],
    ['Jocuri', 'Pașaportul tău', 'Țările pe care le-ai descoperit', '/?joc=colectie', 'colectie stampile'],
    ['Categorii', 'Lumea', 'Capitale, steaguri, vecini, continente', '/?cat=lume', ''],
    ['Categorii', 'România', 'Județe, reședințe, munți și locuri celebre', '/?cat=ro', ''],
    ['Categorii', 'Pe hartă', 'Jocurile în care atingi harta', '/?cat=harta', ''],
    ['Categorii', 'Cu prietenii', 'Duel în timp real', '/?cat=multi', ''],
    ['Categorii', 'Hidrografia Europei', 'Fluvii, lacuri și mări', '/jocuri/hidrografia-europei/', ''],
    ['Pagini', 'Toate jocurile', 'Regulile și exemplele fiecărui joc', '/jocuri/', ''],
    ['Pagini', 'Ghiduri', 'Toate ghidurile Hartopia', '/ghiduri/', 'invata'],
    ['Pagini', 'La clasă', 'Pentru profesori: tablă interactivă și fișe', '/educatie.html', 'profesori scoala educatie'],
    ['Pagini', 'Contul meu', 'Intră în cont sau creează unul', '/cont.html', 'login autentificare'],
    ['Pagini', 'Despre Hartopia', '', '/despre.html', ''],
    ['Pagini', 'Surse și metodă', 'De unde vin datele', '/surse.html', ''],
    ['Pagini', 'Contact', '', '/contact.html', ''],
    ['Pagini', 'Termeni', '', '/termeni.html', ''],
    ['Pagini', 'Confidențialitate', '', '/confidentialitate.html', 'date personale gdpr'],
    ['Ghiduri', 'Capitalele Europei', 'Lista pe regiuni și cum le reții', '/ghiduri/capitalele-europei/', ''],
    ['Ghiduri', 'Capitalele lumii', 'Pe continente', '/ghiduri/capitalele-lumii/', ''],
    ['Ghiduri', 'Cele mai mari țări din lume', 'După suprafață și populație', '/ghiduri/cele-mai-mari-tari/', ''],
    ['Ghiduri', 'Cum citești o hartă', 'Scara, legenda, orientarea, curbele de nivel', '/ghiduri/cum-citesti-o-harta/', ''],
    ['Ghiduri', 'Cum înveți harta lumii', 'Metodă pas cu pas', '/ghiduri/cum-inveti-harta/', ''],
    ['Ghiduri', 'Fusurile orare', 'De ce ora diferă pe glob', '/ghiduri/fusuri-orare/', 'ora'],
    ['Ghiduri', 'Hidrografia Europei', 'Fluvii, lacuri și mări', '/ghiduri/hidrografia-europei/', ''],
    ['Ghiduri', 'Județele României', 'Lista completă a celor 41 de județe', '/ghiduri/judetele-romaniei/', 'resedinte'],
    ['Ghiduri', 'Latitudine și longitudine', 'Explicate simplu, cu exemple', '/ghiduri/latitudine-si-longitudine/', 'coordonate'],
    ['Ghiduri', 'Munții României', 'Masive, vârfuri și înălțimi', '/ghiduri/muntii-romaniei/', 'carpati'],
    ['Ghiduri', 'Oceanele lumii', 'Pacific, Atlantic, Indian, Antarctic, Arctic', '/ghiduri/oceanele-lumii/', ''],
    ['Ghiduri', 'Râurile României', 'Dunărea și afluenții ei', '/ghiduri/raurile-romaniei/', ''],
    ['Ghiduri', 'Regiunile istorice ale României', 'Moldova, Muntenia, Transilvania și celelalte', '/ghiduri/regiunile-istorice-ale-romaniei/', ''],
    ['Ghiduri', 'Steaguri: culori și simboluri', 'Familiile de steaguri', '/ghiduri/steaguri-culori-si-simboluri/', ''],
    ['Ghiduri', 'Țări fără ieșire la mare', 'Lista și efectele asupra comerțului', '/ghiduri/tari-fara-iesire-la-mare/', ''],
    ['Ghiduri', 'Țările lumii pe continente', 'Câte sunt și care sunt', '/ghiduri/tari-pe-continente/', '']
  ];
  Object.keys(CONT).forEach(function (k) { STATIC.push(['Regiuni', CONT[k], 'Continent · Găsește pe hartă', '/?joc=harta&zona=' + k, 'continent']); });
  [['Moldova', 'moldova'], ['Bucovina', 'bucovina'], ['Muntenia', 'muntenia'], ['Oltenia', 'oltenia'], ['Dobrogea', 'dobrogea'], ['Transilvania', 'transilvania'], ['Banat', 'banat'], ['Crișana', 'crisana'], ['Maramureș', 'maramures']].forEach(function (r) {
    STATIC.push(['Regiuni', r[0], 'Regiune istorică a României', '/ghiduri/regiunile-istorice-ale-romaniei/#' + r[1], 'romania istorica']);
  });
  var JUD = [['Alba', 'Alba Iulia'], ['Arad', 'Arad'], ['Argeș', 'Pitești'], ['Bacău', 'Bacău'], ['Bihor', 'Oradea'], ['Bistrița-Năsăud', 'Bistrița'], ['Botoșani', 'Botoșani'], ['Brașov', 'Brașov'], ['Brăila', 'Brăila'], ['Buzău', 'Buzău'], ['Caraș-Severin', 'Reșița'], ['Călărași', 'Călărași'], ['Cluj', 'Cluj-Napoca'], ['Constanța', 'Constanța'], ['Covasna', 'Sfântu Gheorghe'], ['Dâmbovița', 'Târgoviște'], ['Dolj', 'Craiova'], ['Galați', 'Galați'], ['Giurgiu', 'Giurgiu'], ['Gorj', 'Târgu Jiu'], ['Harghita', 'Miercurea Ciuc'], ['Hunedoara', 'Deva'], ['Ialomița', 'Slobozia'], ['Iași', 'Iași'], ['Ilfov', 'Buftea'], ['Maramureș', 'Baia Mare'], ['Mehedinți', 'Drobeta-Turnu Severin'], ['Mureș', 'Târgu Mureș'], ['Neamț', 'Piatra Neamț'], ['Olt', 'Slatina'], ['Prahova', 'Ploiești'], ['Satu Mare', 'Satu Mare'], ['Sălaj', 'Zalău'], ['Sibiu', 'Sibiu'], ['Suceava', 'Suceava'], ['Teleorman', 'Alexandria'], ['Timiș', 'Timișoara'], ['Tulcea', 'Tulcea'], ['Vaslui', 'Vaslui'], ['Vâlcea', 'Râmnicu Vâlcea'], ['Vrancea', 'Focșani']];
  JUD.forEach(function (j) { STATIC.push(['Județe', j[0], 'Județ · reședința ' + j[1], '/ghiduri/judetele-romaniei/', 'judet ' + j[1]]); });
  AV.searchData = STATIC;   // pentru teste
  var GROUP_ORDER = ['Comenzi', 'Jocuri', 'Categorii', 'Regiuni', 'Țări', 'Județe', 'Ghiduri', 'Pagini'];

  function norm(s) { return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  var items = null, countriesLoading = false;
  function buildItems() {
    items = STATIC.map(function (x) { return { g: x[0], t: x[1], s: x[2], u: x[3], k: norm(x[1] + ' ' + x[2] + ' ' + x[4]), n: norm(x[1]) }; });
    addCountries();
  }
  function addCountries() {
    var T = window.HM_TARI;
    if (!T) {
      if (!countriesLoading) {
        countriesLoading = true;
        var s = doc.createElement('script'); s.src = '/tari.js'; s.onload = function () { addCountries(); if (dlg && dlg.open) render(); }; doc.head.appendChild(s);
      }
      return;
    }
    if (items.some(function (i) { return i.g === 'Țări'; })) return;
    T.forEach(function (r) {
      items.push({ g: 'Țări', t: r[0], s: (r[1] ? 'Capitala ' + r[1] + ' · ' : '') + CONT[r[2]], u: '/?tara=' + r[6], k: norm(r[0] + ' ' + (r[1] || '') + ' ' + CONT[r[2]]), n: norm(r[0]), flag: '/steaguri/' + r[6].toLowerCase() + '.svg' });
    });
  }
  function commands() {
    var c = [{ g: 'Comenzi', t: AV.theme() === 'light' ? 'Temă: atlasul de noapte' : 'Temă: hârtie', s: 'Schimbă culorile site-ului', run: function () { AV.theme(AV.theme() === 'light' ? 'dark' : 'light'); }, k: 'tema culori noapte hartie luminoasa intunecata dark light', n: 'tema' }];
    var fb = doc.querySelector('[data-av-focus]');
    if (fb && fb.offsetParent !== null) c.push({ g: 'Comenzi', t: root.classList.contains('av-focus') ? 'Ieși din modul concentrare' : 'Mod concentrare', s: 'Ascunde ce nu ține de joc', run: function () { AV.focus(); }, k: 'concentrare focus ecran complet', n: 'mod concentrare' });
    return c;
  }
  function score(it, q, words) {
    if (!q) return 0;
    var sc = 0;
    if (it.n === q) sc = 100; else if (it.n.indexOf(q) === 0) sc = 80; else if ((' ' + it.n).indexOf(' ' + q) !== -1) sc = 60; else if (it.n.indexOf(q) !== -1) sc = 45;
    if (!sc && words.every(function (w) { return it.k.indexOf(w) !== -1; })) sc = 25;
    if (sc && (it.g === 'Jocuri' || it.g === 'Comenzi')) sc += 6;
    return sc;
  }
  function results(raw) {
    var q = norm(raw).trim(), words = q.split(/\s+/).filter(Boolean), all = commands().concat(items);
    if (!q) return all.filter(function (i) { return i.g === 'Comenzi' || (i.g === 'Jocuri' && /^\/\?joc=(capitale|steaguri|harta|duel)$|geoexpeditia|atlasul-timpului\/$/.test(i.u)) || i.g === 'Categorii'; });
    var r = all.map(function (i) { return [score(i, q, words), i]; }).filter(function (x) { return x[0] > 0; });
    r.sort(function (a, b) { return b[0] - a[0] || a[1].t.localeCompare(b[1].t, 'ro'); });
    var per = {}, out = [];
    r.forEach(function (x) { var g = x[1].g; per[g] = (per[g] || 0) + 1; if (per[g] <= 6 && out.length < 40) out.push(x[1]); });
    // grupurile apar în ordinea celui mai bun rezultat
    var best = {}; out.forEach(function (i, n) { if (best[i.g] === undefined) best[i.g] = n; });
    return out.sort(function (a, b) { return best[a.g] - best[b.g] || GROUP_ORDER.indexOf(a.g) - GROUP_ORDER.indexOf(b.g); });
  }
  function hl(txt, q) {
    var frag = doc.createDocumentFragment(), n = norm(txt), i = q ? n.indexOf(q) : -1;
    if (i < 0) { frag.appendChild(doc.createTextNode(txt)); return frag; }
    frag.appendChild(doc.createTextNode(txt.slice(0, i)));
    frag.appendChild(el('mark', '', txt.slice(i, i + q.length)));
    frag.appendChild(doc.createTextNode(txt.slice(i + q.length)));
    return frag;
  }

  var dlg = null, inp = null, list = null, cur = [], sel = 0, opener = null;
  function build() {
    dlg = el('dialog', 'av-cmd'); dlg.setAttribute('aria-label', 'Caută în Hartopia');
    var head = el('div', 'av-cmd-head'); head.innerHTML = ICON_SEARCH;
    inp = el('input', 'av-cmd-in'); inp.type = 'text'; inp.setAttribute('enterkeyhint', 'go'); inp.placeholder = 'Caută un joc, o țară, un județ, un ghid…';
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'true'); inp.setAttribute('aria-controls', 'av-cmd-list'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('autocomplete', 'off'); inp.setAttribute('aria-label', 'Caută');
    var x = el('button', 'av-cmd-x', 'Esc'); x.type = 'button'; x.setAttribute('aria-label', 'Închide căutarea'); x.addEventListener('click', close);
    head.appendChild(inp); head.appendChild(x);
    list = el('ul', 'av-cmd-list'); list.id = 'av-cmd-list'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Rezultate');
    var foot = el('div', 'av-cmd-foot'); foot.innerHTML = '<span><kbd>↑</kbd> <kbd>↓</kbd> alegi</span><span><kbd>Enter</kbd> deschizi</span><span><kbd>Esc</kbd> închizi</span>';
    dlg.appendChild(head); dlg.appendChild(list); dlg.appendChild(foot);
    doc.body.appendChild(dlg);
    inp.addEventListener('input', function () { sel = 0; render(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); sel = 0; mark(); }
      else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); sel = cur.length - 1; mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(cur[sel]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });   // clic pe fundal
    dlg.addEventListener('close', function () { if (opener && opener.focus) opener.focus(); });
  }
  function render() {
    var raw = inp.value, q = norm(raw).trim();
    cur = results(raw); list.textContent = '';
    if (!cur.length) { var li = el('li', 'av-cmd-empty', 'Nimic găsit pentru „' + raw + '”. Încearcă numele unei țări, al unui județ sau al unui joc.'); li.setAttribute('role', 'presentation'); list.appendChild(li); inp.removeAttribute('aria-activedescendant'); return; }
    var lastG = null;
    cur.forEach(function (it, i) {
      if (it.g !== lastG) { var gh = el('li', 'av-cmd-grp av-label', it.g); gh.setAttribute('role', 'presentation'); list.appendChild(gh); lastG = it.g; }
      var li = el('li', 'av-cmd-item'); li.id = 'av-o' + i; li.setAttribute('role', 'option');
      var a = el('a'); a.href = it.u || '#'; a.tabIndex = -1;
      var ic = el('span', 'av-cmd-ic');
      if (it.flag) { var im = el('img'); im.src = it.flag; im.alt = ''; im.loading = 'lazy'; ic.appendChild(im); } else ic.textContent = it.t.charAt(0);
      var t = el('span', 'av-cmd-t'), st = el('strong'); st.appendChild(hl(it.t, q)); t.appendChild(st); if (it.s) t.appendChild(el('small', '', it.s));
      a.appendChild(ic); a.appendChild(t); a.appendChild(el('span', 'av-cmd-k', '↵'));
      a.addEventListener('click', function (e) { e.preventDefault(); go(it); });
      a.addEventListener('mousemove', function () { if (sel !== i) { sel = i; mark(); } });
      li.appendChild(a); list.appendChild(li);
    });
    mark();
  }
  function mark() {
    Array.prototype.forEach.call(list.querySelectorAll('.av-cmd-item'), function (li, i) { li.setAttribute('aria-selected', String(i === sel)); });
    var on = doc.getElementById('av-o' + sel);
    if (on) { inp.setAttribute('aria-activedescendant', on.id); on.scrollIntoView({ block: 'nearest' }); }
  }
  function move(d) { if (!cur.length) return; sel = (sel + d + cur.length) % cur.length; mark(); }
  function go(it) {
    if (!it) return;
    if (it.run) { close(); it.run(); return; }
    close();
    var u = new URL(it.u, location.href);
    if (u.pathname === location.pathname && u.search === location.search && u.hash) { location.hash = u.hash; return; }
    location.assign(u.href);
  }
  function open(from) {
    if (!dlg) build();
    if (!items) buildItems();
    opener = from || doc.activeElement;
    inp.value = ''; sel = 0; render();
    if (!dlg.open) dlg.showModal();
    inp.focus();
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  AV.search = { open: open, close: close, results: function (q) { if (!items) buildItems(); return results(q); } };

  doc.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (dlg && dlg.open) close(); else open(); return; }
    if (e.key === '/' && !typing && !(dlg && dlg.open)) { e.preventDefault(); open(); return; }
    if (e.key === 'Escape' && root.classList.contains('av-focus') && !(dlg && dlg.open) && !doc.querySelector('[aria-expanded="true"]')) AV.focus(false);
  });
  doc.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-av-search],[data-av-focus],[data-av-theme]');
    if (!t) return;
    if (t.hasAttribute('data-av-search')) { e.preventDefault(); open(t); }
    else if (t.hasAttribute('data-av-focus')) AV.focus();
    else AV.theme(AV.theme() === 'light' ? 'dark' : 'light');
  });

  // ---------- cursorul geografic ----------
  var hud = null, hudHost = null;
  var NORTH = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2l4 14-4-3-4 3z" fill="currentColor"/><path d="M10 2l4 14-4-3z" fill="var(--accent)"/></svg>';
  function niceKm(km) { var p = Math.pow(10, Math.floor(Math.log10(km))), m = km / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; }
  function svgPt(svg, cx, cy) {
    var m = svg.getScreenCTM(); if (!m) return null;
    var p = svg.createSVGPoint(); p.x = cx; p.y = cy; p = p.matrixTransform(m.inverse()); return p;
  }
  function hudFor(svg) {
    var host = svg.parentElement;
    if (hudHost !== host) {
      hideHud();
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      hud = host.querySelector(':scope > .av-hud');
      if (!hud) {
        hud = el('div', 'av-hud'); hud.setAttribute('aria-hidden', 'true');
        hud.innerHTML = '<span class="av-hud-n">' + NORTH + '</span><span class="av-hud-c"></span><span class="av-hud-sc"><i></i><b></b></span>';
        host.appendChild(hud);
      }
      hudHost = host;
    }
    return hud;
  }
  function hideHud() { if (hud) hud.classList.remove('on'); }
  function onMove(e) {
    var G = window.HartopiaGeo, svg = e.target.closest && e.target.closest('svg[data-proj]');
    if (!G || !svg) { hideHud(); return; }
    var P = G.proj[svg.getAttribute('data-proj')]; if (!P) return;
    var a = svgPt(svg, e.clientX, e.clientY), ll = a && P.inv(a.x, a.y);
    var h = hudFor(svg);
    if (!ll) { h.classList.remove('on'); return; }
    var b = svgPt(svg, e.clientX + 60, e.clientY), ll2 = b && P.inv(b.x, b.y);
    h.querySelector('.av-hud-c').textContent = G.fmt(ll[0], ll[1]);
    var sc = h.querySelector('.av-hud-sc');
    if (ll2) {
      var kmPer60 = G.dist(ll, ll2), km = niceKm(kmPer60 * 0.9), px = Math.max(12, Math.round(60 * km / kmPer60));
      sc.querySelector('i').style.width = px + 'px'; sc.querySelector('b').textContent = (km >= 1 ? km.toLocaleString('ro-RO') : km) + ' km'; sc.hidden = false;
    } else sc.hidden = true;
    h.classList.add('on');
  }
  doc.addEventListener('pointermove', onMove, { passive: true });
  doc.addEventListener('pointerdown', onMove, { passive: true });
  doc.addEventListener('pointerleave', hideHud);
  AV.geoAt = function (svg, cx, cy) { var G = window.HartopiaGeo, P = G && G.proj[svg.getAttribute('data-proj')], a = P && svgPt(svg, cx, cy); return a ? P.inv(a.x, a.y) : null; };

  // ---------- la încărcare ----------
  function init() { AV.theme(AV.theme()); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
