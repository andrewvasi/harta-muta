// GeoExpediția 2.0: interfața (Etapa 4, prototip).
// „Motor” verifică răspunsurile în browser DOAR în prototip; în Etapa 3 este înlocuit de funcțiile de pe server,
// iar lista de răspunsuri nu mai ajunge în browser. Restul interfeței rămâne la fel.
(function () {
  'use strict';
  var Q = window.GEO2_INTREBARI || [], PTS = window.GEO2_PUNCTE || [0, 10, 20, 40, 70, 100];
  var ROUNDS = 7, ROUND_MS = 30000;
  var $ = function (id) { return document.getElementById(id); };
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- stocare locală ----------
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function getJ(k, d) { try { var v = JSON.parse(store.get(k)); return v == null ? d : v; } catch (e) { return d; } }
  function setJ(k, v) { store.set(k, JSON.stringify(v)); }
  function roDay(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date()); }
  function dayBefore(s) { var d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
  var KEY_DAILY = 'hm-geo2-zi:', KEY_STATS = 'hm-geo2-stats';

  // ---------- motorul (prototip) ----------
  var Motor = {
    norm: function (s) {
      return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/[-'’.,]/g, ' ').replace(/\s+/g, ' ').trim();
    },
    index: function (q) {
      if (!q._idx) {
        q._idx = new Map();
        q.ans.forEach(function (a, i) { [a[0]].concat(a.slice(2)).forEach(function (n) { q._idx.set(Motor.norm(n), i); }); });
      }
      return q._idx;
    },
    // potrivire exactă pe numele oficial sau pe aliasurile verificate (fără „corectare” aproximativă)
    check: function (q, text, found) {
      var k = Motor.norm(text);
      if (!k) return { s: 'gol' };
      var i = Motor.index(q).get(k);
      if (i === undefined) return { s: 'nu' };
      if (found.indexOf(i) !== -1) return { s: 'dublu', name: q.ans[i][0] };
      return { s: 'ok', i: i, name: q.ans[i][0], tier: q.ans[i][1], pts: PTS[q.ans[i][1]] };
    }
  };
  window.GEO2_MOTOR = Motor;   // pentru teste

  // ---------- alegerea întrebărilor ----------
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pick7(order) {   // cel mult o întrebare din aceeași categorie, cât se poate
    var out = [], cats = {};
    order.forEach(function (q) { if (out.length < ROUNDS && !cats[q.cat]) { out.push(q); cats[q.cat] = 1; } });
    order.forEach(function (q) { if (out.length < ROUNDS && out.indexOf(q) === -1) out.push(q); });
    return out;
  }
  function dailyQs(day) { return pick7(Q.slice().sort(function (a, b) { return hash(day + a.id) - hash(day + b.id); })); }
  function randomQs() {
    var a = Q.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return pick7(a);
  }
  window.GEO2_ZI = dailyQs;   // pentru teste

  // ---------- sunet ----------
  var muted = store.get('hm-muted') === '1', actx = null;
  function beep(f, d, v, type) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(v || .05, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + .02);
    } catch (e) {}
  }
  function chord(tier) { [523, 659, 784, 988, 1175].slice(0, 1 + tier).forEach(function (f, j) { setTimeout(function () { beep(f, .16, .045); }, j * 55); }); }
  function renderSound() {
    var b = $('g2-sound'); b.setAttribute('aria-pressed', String(!muted)); b.setAttribute('aria-label', muted ? 'Sunet oprit' : 'Sunet pornit');
  }

  // ---------- ecrane ----------
  var VIEWS = ['v-home', 'v-lobby', 'v-play', 'v-end'];
  function show(id) { VIEWS.forEach(function (v) { $(v).hidden = v !== id; }); try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function chip(name, tier, miss) { var li = el('li', 'g2-chip r' + tier + (miss ? ' miss' : '')); li.append(document.createTextNode(name), el('b', '', (miss ? '' : '+') + PTS[tier])); return li; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function fmt(n) { return n.toLocaleString('ro-RO'); }
  function live(t) { $('g2-live').textContent = ''; setTimeout(function () { $('g2-live').textContent = t; }, 30); }

  // ---------- ecranul de start ----------
  var RO_DAYS = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];
  var RO_MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  function stats() { return getJ(KEY_STATS, { exp: 0, ans: 0, bestDaily: 0, bestFree: 0, streak: { last: '', n: 0 } }); }
  function streakNow(s) { var t = roDay(); return s.streak && (s.streak.last === t || s.streak.last === dayBefore(t)) ? s.streak.n : 0; }
  var DEMO_BOARD = [['Exploratoarea', 1840], ['Busola99', 1610], ['HartaMuta', 1495], ['GeoMihai', 1320], ['Ana.M', 1210], ['Cartograful', 1105], ['DeltaDunării', 980], ['Atlas7', 905]];
  function board(host, mine) {
    host.textContent = '';
    var rows = DEMO_BOARD.slice(), placed = false;
    rows.forEach(function (r) {
      if (!placed && mine && mine >= r[1]) { var me = el('li', 'me'); me.append(el('span', '', 'Tu'), el('b', '', fmt(mine))); host.append(me); placed = true; }
      var li = el('li'); li.append(el('span', '', r[0]), el('b', '', fmt(r[1]))); host.append(li);
    });
    if (mine && !placed) { var me2 = el('li', 'me'); me2.append(el('span', '', 'Tu'), el('b', '', fmt(mine))); host.append(me2); }
  }
  function renderHome() {
    // data din România (ziua săptămânii, ziua, luna), indiferent de fusul orar al dispozitivului
    var parts = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Bucharest', weekday: 'long', day: 'numeric', month: 'numeric' }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    var wd = RO_DAYS[['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(parts.weekday)] || '';
    $('g2-date').textContent = wd.charAt(0).toUpperCase() + wd.slice(1) + ', ' + parts.day + ' ' + RO_MONTHS[(+parts.month) - 1];
    var today = getJ(KEY_DAILY + roDay(), null), btn = $('g2-play-daily');
    if (today && today.status === 'done') { $('g2-daily-status').textContent = 'Ai terminat expediția de azi: ' + fmt(today.total) + ' puncte.'; btn.innerHTML = 'Vezi rezultatul <span aria-hidden="true">→</span>'; }
    else if (today) { $('g2-daily-status').textContent = 'Ai început expediția de azi. Încercarea oficială s-a consumat.'; btn.innerHTML = 'Vezi rezultatul <span aria-hidden="true">→</span>'; }
    else { $('g2-daily-status').textContent = 'Încă nejucată azi.'; btn.innerHTML = 'Începe expediția <span aria-hidden="true">→</span>'; }
    var s = stats(), ul = $('g2-stats'); ul.textContent = '';
    [[s.bestDaily, 'record zilnic'], [streakNow(s), 'zile la rând'], [s.ans, 'răspunsuri corecte'], [s.exp, 'expediții']].forEach(function (x) { var li = el('li'); li.append(el('b', '', fmt(x[0])), el('span', '', x[1])); ul.append(li); });
    board($('g2-board-home'), today && today.total);
  }
  function countdown() {
    var t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()).split(':');
    var s = Math.max(0, 86400 - (+t[0] * 3600 + +t[1] * 60 + +t[2]));   // shortcut: greșește cu o oră doar între 00:00 și 03:00 în nopțile de schimbare a orei
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    $('g2-cd').textContent = two(Math.floor(s / 3600)) + ':' + two(Math.floor(s % 3600 / 60)) + ':' + two(s % 60);
  }

  // ---------- globul (harta lumii pe o bandă care se rotește) ----------
  function globe() {
    var host = document.querySelector('#g2-globe .g2-globe-strip'); if (!host) return;
    fetch('harta-lume.json').then(function (r) { return r.json(); }).then(function (d) {
      var paths = d.shapes.map(function (s) { return '<path d="' + s.d + '"/>'; }).join('');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + d.w + ' ' + d.h + '" width="' + d.w + '" height="' + d.h + '"><rect width="100%" height="100%" fill="#2F7FA6"/><g fill="#E6B13A" stroke="#2B2118" stroke-width="0.7" stroke-linejoin="round">' + paths + '</g></svg>';
      var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      for (var i = 0; i < 2; i++) { var img = new Image(); img.alt = ''; img.src = url; host.append(img); }
    }).catch(function () {});
  }

  // ---------- jocul ----------
  var G = null, tickTimer = 0, botTimer = 0;
  var MODE_LABEL = { daily: 'Expediția zilei', free: 'Expediție liberă', duel: 'Duel' };
  function start(mode) {
    var qs = mode === 'daily' ? dailyQs(roDay()) : randomQs();
    G = { mode: mode, day: roDay(), qs: qs, r: 0, total: 0, rounds: [], deadline: 0, open: false, opp: mode === 'duel' ? { name: 'Adversar simulat', total: 0, rounds: [] } : null };
    if (mode === 'daily') setJ(KEY_DAILY + G.day, { status: 'started', total: 0, rounds: [] });   // o singură încercare oficială: se consumă la început
    $('g2-modechip').textContent = MODE_LABEL[mode];
    $('g2-score').textContent = '0';
    $('g2-opp').hidden = !G.opp;
    if (G.opp) { $('g2-opp-name').textContent = G.opp.name; $('g2-opp-score').textContent = '0'; $('g2-opp-fill').style.width = '0'; }
    show('v-play');
    intro();
  }
  function route(host, cur, doneUpTo) {
    host.textContent = '';
    for (var i = 0; i < ROUNDS; i++) host.append(el('li', i < doneUpTo ? 'done' : i === cur ? 'now' : ''));
  }
  function overlay(kicker, title, body, btnText, onNext, routeState) {
    $('g2-ov-kicker').textContent = kicker; $('g2-ov-h').textContent = title;
    var b = $('g2-ov-body'); b.textContent = ''; body.forEach(function (n) { b.append(n); });
    route($('g2-ov-route'), routeState[0], routeState[1]);
    var nx = $('g2-ov-next'); nx.hidden = !btnText;
    if (btnText) { nx.innerHTML = btnText + ' <span aria-hidden="true">→</span>'; nx.onclick = function () { onNext(); }; }
    $('g2-overlay').hidden = false;
    if (btnText) setTimeout(function () { nx.focus(); }, 50);
  }
  function hideOverlay() { $('g2-overlay').hidden = true; }

  // „Etapa 3 / 7 · Fluvii” și numărătoarea 3-2-1
  function intro() {
    var q = G.qs[G.r];
    $('g2-round').textContent = 'Etapa ' + (G.r + 1) + ' / ' + ROUNDS;
    route($('g2-route'), G.r, G.r);
    $('g2-cat').textContent = q.cat; $('g2-q').textContent = q.q; $('g2-qmeta').textContent = '';
    $('g2-chips').textContent = ''; $('g2-empty').hidden = false;
    $('g2-found-n').textContent = '0 răspunsuri'; $('g2-found-pts').textContent = '0 p în această etapă';
    setTimer(ROUND_MS);
    var n = REDUCED ? 1 : 3, cnt = el('p', 'g2-count', String(n)), cat = el('p', 'g2-cat', q.cat);
    overlay('Etapa ' + (G.r + 1) + ' / ' + ROUNDS, 'Pregătește-te', [cat, cnt], null, null, [G.r, G.r]);
    beep(660, .12, .04);
    var t = setInterval(function () {
      n--;
      if (n <= 0) { clearInterval(t); hideOverlay(); beginRound(); return; }
      cnt.textContent = String(n); cnt.style.animation = 'none'; void cnt.offsetWidth; cnt.style.animation = ''; beep(660, .12, .04);
    }, 800);
  }
  function setTimer(ms) {
    var sec = Math.ceil(ms / 1000), frac = ms / ROUND_MS;
    $('g2-sec').textContent = String(sec);
    $('g2-t-fg').style.strokeDashoffset = String(326.7 * (1 - frac));
    var t = $('g2-timer'); t.classList.toggle('warn', sec <= 10 && sec > 5); t.classList.toggle('low', sec <= 5 && ms > 0);
  }
  function beginRound() {
    G.rounds[G.r] = { found: [], pts: 0, tries: 0 };
    G.deadline = Date.now() + ROUND_MS; G.open = true;
    var inp = $('g2-input'); inp.disabled = false; $('g2-send').disabled = false; inp.value = ''; inp.focus();
    var lastSec = 31;
    tickTimer = setInterval(function () {
      var left = Math.max(0, G.deadline - Date.now()), sec = Math.ceil(left / 1000);
      setTimer(left);
      if (sec !== lastSec) {
        if (sec <= 5 && sec > 0) beep(1040, .05, .03, 'square');
        if (sec === 10 || sec === 5) live('Mai ai ' + sec + ' secunde');
        lastSec = sec;
      }
      if (left <= 0) endRound();
    }, 100);
    if (G.opp) botRound();
  }
  function flash(text, cls) {
    var f = $('g2-flash'); f.textContent = text; f.className = 'g2-flash on' + (cls ? ' ' + cls : '');
    clearTimeout(flash.t); flash.t = setTimeout(function () { f.className = 'g2-flash'; }, 1300);
  }
  function shake() { var b = $('g2-form'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  function popPts(pts, tier) {
    if (REDUCED) return;
    var r = $('g2-input').getBoundingClientRect(), p = el('span', 'g2-pop r' + tier, '+' + pts);
    p.style.left = (r.left + Math.min(r.width - 60, 40 + Math.random() * 80)) + 'px'; p.style.top = (r.top - 10) + 'px';
    document.body.append(p); setTimeout(function () { p.remove(); }, 950);
  }
  function submit(text) {
    if (!G || !G.open) return;
    if (Date.now() >= G.deadline) { endRound(); return; }   // nimic după expirarea timpului
    var q = G.qs[G.r], R = G.rounds[G.r], res = Motor.check(q, text, R.found);
    var inp = $('g2-input');
    if (res.s === 'gol') return;
    R.tries++;
    if (res.s === 'ok') {
      R.found.push(res.i); R.pts += res.pts; G.total += res.pts;
      $('g2-empty').hidden = true;
      $('g2-chips').prepend(chip(res.name, res.tier));
      $('g2-found-n').textContent = plural(R.found.length, 'răspuns', 'răspunsuri');
      $('g2-found-pts').textContent = fmt(R.pts) + ' p în această etapă';
      var sc = $('g2-score'); sc.textContent = fmt(G.total); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
      popPts(res.pts, res.tier); chord(res.tier); flash(res.tier >= 4 ? 'Răspuns rar! +' + res.pts : '+' + res.pts + ' · ' + res.name, 'ok');
      live('Acceptat: ' + res.name + ', ' + res.pts + ' de puncte');
      try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
      inp.value = '';
    } else {
      flash(res.s === 'dublu' ? res.name + ' e deja pe listă' : 'Nu e pe lista noastră');
      shake(); beep(180, .14, .04, 'triangle'); inp.select();
    }
  }
  function endRound() {
    if (!G || !G.open) return;
    G.open = false; clearInterval(tickTimer); clearTimeout(botTimer); setTimer(0);
    var inp = $('g2-input'); inp.disabled = true; $('g2-send').disabled = true; inp.blur();
    beep(392, .25, .05); setTimeout(function () { beep(294, .35, .05); }, 160);
    var q = G.qs[G.r], R = G.rounds[G.r];
    if (G.mode === 'daily') setJ(KEY_DAILY + G.day, { status: 'started', total: G.total, rounds: G.rounds.map(slim) });
    var best = R.found.slice().sort(function (a, b) { return q.ans[b][1] - q.ans[a][1]; })[0];
    var body = [el('p', 'g2-ov-pts', '+' + fmt(R.pts)), el('p', 'g2-note', plural(R.found.length, 'răspuns găsit', 'răspunsuri găsite') + ' din ' + q.ans.length + ' posibile')];
    if (best !== undefined) { var ul = el('ul', 'g2-chips'); ul.append(chip(q.ans[best][0], q.ans[best][1])); body.push(el('p', 'g2-small', 'Cea mai bună găsire'), ul); }
    if (G.opp) body.push(el('p', 'g2-note', 'Adversarul: +' + fmt(G.opp.rounds[G.r] || 0) + ' în această etapă'));
    var last = G.r === ROUNDS - 1;
    overlay('Etapa ' + (G.r + 1) + ' / ' + ROUNDS + ' încheiată', R.pts ? (R.pts >= 200 ? 'Excelent!' : 'Bună etapă!') : 'Timpul a expirat', body,
      last ? 'Vezi rezultatul' : 'Următoarea etapă', function () { hideOverlay(); if (last) finish(); else { G.r++; intro(); } }, [-1, G.r + 1]);
  }
  function slim(R) { return R ? { found: R.found, pts: R.pts } : null; }

  // adversar simulat (doar în previzualizare): găsește răspunsuri la intervale aleatoare
  function botRound() {
    var q = G.qs[G.r], left = q.ans.map(function (a, i) { return i; }), got = 0;
    G.opp.rounds[G.r] = 0;
    (function next() {
      botTimer = setTimeout(function () {
        if (!G || !G.open || !left.length) return;
        left.sort(function (a, b) { return q.ans[a][1] - q.ans[b][1] + (Math.random() - .5) * 3; });
        var i = left.shift(), pts = PTS[q.ans[i][1]];
        got++; G.opp.rounds[G.r] += pts; G.opp.total += pts;
        $('g2-opp-score').textContent = fmt(G.opp.total);
        $('g2-opp-fill').style.width = Math.min(100, 100 * G.opp.total / Math.max(G.opp.total, G.total, 1)) + '%';
        next();
      }, 2200 + Math.random() * 3300);
    })();
  }

  var RANKS = [[0, 'Început de drum'], [350, 'Drumeț'], [800, 'Explorator'], [1300, 'Cartograf'], [1900, 'Navigator'], [2600, 'Legendă a hărții']];
  function rankOf(t) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (t >= x[0]) r = x[1]; }); return r; }
  function finish() {
    var s = stats(), found = 0;
    G.rounds.forEach(function (R) { if (R) found += R.found.length; });
    s.exp++; s.ans += found;
    if (G.mode === 'daily') {
      s.bestDaily = Math.max(s.bestDaily, G.total);
      var t = roDay(); if (s.streak.last !== t) { s.streak = { last: t, n: s.streak.last === dayBefore(t) ? s.streak.n + 1 : 1 }; }
      setJ(KEY_DAILY + G.day, { status: 'done', total: G.total, rounds: G.rounds.map(slim), qs: G.qs.map(function (q) { return q.id; }) });
    } else if (G.mode === 'free') s.bestFree = Math.max(s.bestFree, G.total);
    setJ(KEY_STATS, s);
    renderEnd(G.mode, G.qs, G.rounds, G.total, G.opp);
  }
  function renderEnd(mode, qs, rounds, total, opp) {
    show('v-end');
    $('g2-end-mode').textContent = MODE_LABEL[mode];
    $('g2-end-h').textContent = mode === 'daily' ? 'Expediția zilei, încheiată' : 'Expediție încheiată';
    $('g2-rank').textContent = rankOf(total);
    var tb = $('g2-total'), t0 = performance.now(), dur = REDUCED ? 1 : 1100;
    (function up(now) { var k = Math.min(1, (now - t0) / dur); tb.textContent = fmt(Math.round(total * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(up); })(t0);
    var dr = $('g2-duelres'); dr.hidden = !opp;
    if (opp) dr.textContent = (total > opp.total ? '🏆 Ai câștigat duelul' : total < opp.total ? 'Adversarul a câștigat' : 'Egalitate') + ': ' + fmt(total) + ' – ' + fmt(opp.total);
    $('g2-again').innerHTML = (mode === 'daily' ? 'Joacă o expediție liberă' : 'Joacă din nou') + ' <span aria-hidden="true">→</span>';
    $('g2-again').onclick = function () { start(mode === 'duel' ? 'duel' : 'free'); };
    var j = $('g2-journal'); j.textContent = '';
    qs.forEach(function (q, n) {
      var R = rounds[n] || { found: [], pts: 0 }, li = el('li', 'g2-jcard'), head = el('header');
      var titles = el('div'); titles.append(el('h3', '', q.q), el('span', 'g2-small', q.cat + ' · ' + plural(R.found.length, 'răspuns', 'răspunsuri') + ' din ' + q.ans.length));
      head.append(el('span', 'g2-jn', String(n + 1)), titles, el('span', 'g2-jpts', fmt(R.pts)));
      li.append(head);
      var got = el('ul', 'g2-chips');
      R.found.slice().sort(function (a, b) { return q.ans[b][1] - q.ans[a][1]; }).forEach(function (i) { got.append(chip(q.ans[i][0], q.ans[i][1])); });
      if (R.found.length) li.append(got);
      var miss = q.ans.map(function (a, i) { return i; }).filter(function (i) { return R.found.indexOf(i) === -1 && q.ans[i][1] >= 4; }).slice(0, 6);
      if (miss.length) { var mu = el('ul', 'g2-chips'); miss.forEach(function (i) { mu.append(chip(q.ans[i][0], q.ans[i][1], true)); }); li.append(el('p', 'g2-jmiss', 'Răspunsuri rare ratate'), mu); }
      if (q.info) li.append(el('p', 'g2-jinfo', q.info));
      j.append(li);
    });
    board($('g2-board-end'), mode === 'daily' ? total : null);
    $('g2-share').onclick = function () {
      var sq = rounds.map(function (R) { var p = R ? R.pts : 0; return p === 0 ? '⬛' : p < 100 ? '🟫' : p < 200 ? '🟩' : p < 350 ? '🟦' : p < 500 ? '🟪' : '🟨'; }).join('');
      var txt = 'GeoExpediția ' + (mode === 'daily' ? roDay().split('-').reverse().join('.') : '(liberă)') + '\n' + sq + '\n' + fmt(total) + ' puncte · ' + rankOf(total) + '\nhartopia.ro/geoexpeditia.html';
      try { if (navigator.share) { navigator.share({ text: txt }).catch(function () {}); return; } navigator.clipboard.writeText(txt).then(function () { $('g2-share').textContent = 'Copiat ✓'; setTimeout(function () { $('g2-share').textContent = 'Distribuie'; }, 2000); }); } catch (e) {}
    };
  }

  // ---------- duel (camera, prototip) ----------
  var CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function openLobby() {
    var c = ''; for (var i = 0; i < 5; i++) c += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    $('g2-code').textContent = c; $('g2-join-msg').textContent = '';
    show('v-lobby');
  }

  // ---------- tastatura de pe telefon: bara de răspuns rămâne deasupra ei ----------
  function keyboard() {
    var vv = window.visualViewport; if (!vv) return;
    var upd = function () { var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', kb + 'px'); };
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd);
  }

  // ---------- evenimente ----------
  function goHome() { if (G && G.open) { G.open = false; clearInterval(tickTimer); clearTimeout(botTimer); } hideOverlay(); G = null; renderHome(); show('v-home'); }
  $('g2-play-daily').addEventListener('click', function () {
    var d = getJ(KEY_DAILY + roDay(), null);
    if (d) {
      var ids = d.qs || dailyQs(roDay()).map(function (q) { return q.id; });
      var qs = ids.map(function (id) { return Q.filter(function (q) { return q.id === id; })[0]; }).filter(Boolean);
      renderEnd('daily', qs, d.rounds || [], d.total || 0, null);
      if (d.status !== 'done') $('g2-end-h').textContent = 'Expediția de azi a fost întreruptă';
      return;
    }
    start('daily');
  });
  $('g2-play-free').addEventListener('click', function () { start('free'); });
  $('g2-play-duel').addEventListener('click', openLobby);
  $('g2-duel-demo').addEventListener('click', function () { start('duel'); });
  $('g2-copy').addEventListener('click', function () {
    var link = location.origin + location.pathname + '?duel=' + $('g2-code').textContent;
    try { navigator.clipboard.writeText(link).then(function () { $('g2-copy').textContent = 'Copiat ✓'; setTimeout(function () { $('g2-copy').textContent = 'Copiază linkul'; }, 1800); }); } catch (e) {}
  });
  $('g2-join').addEventListener('submit', function (e) { e.preventDefault(); $('g2-join-msg').textContent = 'În previzualizare camerele nu sunt încă conectate. Încearcă duelul de probă.'; });
  $('g2-form').addEventListener('submit', function (e) { e.preventDefault(); submit($('g2-input').value); });
  document.querySelectorAll('[data-home]').forEach(function (b) { b.addEventListener('click', goHome); });
  $('g2-logo').addEventListener('click', function (e) { e.preventDefault(); goHome(); });
  $('g2-sound').addEventListener('click', function () { muted = !muted; store.set('hm-muted', muted ? '1' : '0'); renderSound(); if (!muted) beep(660, .1, .04); });
  $('g2-reset').addEventListener('click', function () { store.del(KEY_DAILY + roDay()); renderHome(); });

  renderSound(); renderHome(); globe(); keyboard(); countdown(); setInterval(countdown, 1000);
})();
