// Hartopia: globul viu din prima pagină.
// Proiecție ortografică desenată în SVG din glob.json (aceleași contururi ca harta lumii, instrumente/glob-construieste.js).
// Se încarcă după pagină, doar când globul e pe ecran; se rotește lent (nu și la „mișcare redusă”), se poate trage cu degetul/mausul.
// Fiecare continent: hover = evidențiere + etichetă cu coordonatele punctului; clic/Enter = panoul de explorare.
(function () {
  'use strict';
  var host = document.getElementById('av-globe'); if (!host) return;
  var NS = 'http://www.w3.org/2000/svg', D = Math.PI / 180;
  var CX = 200, CY = 200, R = 150;
  var NAMES = { E: 'Europa', A: 'Asia', F: 'Africa', N: 'America de Nord și Centrală', S: 'America de Sud', O: 'Australia și Oceania' };
  var CENTER = { E: [15, 50], A: [88, 38], F: [20, 4], N: [-98, 38], S: [-60, -16], O: [140, -22] };   // [lon, lat] spre care se întoarce globul
  var ORDER = ['E', 'A', 'F', 'N', 'S', 'O'];
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lon0 = 25, lat0 = 22, data = null, paths = {}, grat = null, svg = null, tip = null, panel = null;
  var running = false, visible = true, hover = false, last = 0, raf = 0, sel = null, anim = null, drag = null;

  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

  // pregătire: pentru fiecare punct păstrăm λ, sin φ, cos φ
  function prep(raw) {
    var out = {};
    ORDER.forEach(function (k) {
      out[k] = (raw[k] || []).map(function (r) {
        var n = r.length / 2, L = new Float64Array(n), S = new Float64Array(n), C = new Float64Array(n);
        for (var i = 0; i < n; i++) { L[i] = r[2 * i] / 10 * D; var p = r[2 * i + 1] / 10 * D; S[i] = Math.sin(p); C[i] = Math.cos(p); }
        return { L: L, S: S, C: C, n: n };
      });
    });
    return out;
  }
  // un inel în coordonate de ecran, tăiat la orizont: părțile din spate se lipesc pe marginea discului
  function ringD(r, l0, s0, c0) {
    var d = '', vis = 0, i, x, y, z, px = 0, py = 0, pz = 0, out = [];
    for (i = 0; i < r.n; i++) {
      var dl = r.L[i] - l0, cl = Math.cos(dl);
      x = r.C[i] * Math.sin(dl); y = c0 * r.S[i] - s0 * r.C[i] * cl; z = s0 * r.S[i] + c0 * r.C[i] * cl;
      if (i > 0 && (z > 0) !== (pz > 0)) {   // traversare a orizontului: punctul exact de pe margine
        var t = pz / (pz - z), ix = px + (x - px) * t, iy = py + (y - py) * t, m = Math.sqrt(ix * ix + iy * iy) || 1;
        out.push(ix / m, iy / m);
      }
      if (z > 0) { out.push(x, y); vis++; }
      else { var mm = Math.sqrt(x * x + y * y) || 1; out.push(x / mm, y / mm); }
      px = x; py = y; pz = z;
    }
    if (!vis) return '';
    for (i = 0; i < out.length; i += 2) d += (i ? 'L' : 'M') + (CX + R * out[i]).toFixed(1) + ',' + (CY - R * out[i + 1]).toFixed(1);
    return d + 'Z';
  }
  function gratD(l0, s0, c0) {   // meridiane și paralele la 30°, doar partea vizibilă
    var d = '', lines = [], a, b;
    for (a = -180; a < 180; a += 30) { var m = []; for (b = -90; b <= 90; b += 6) m.push([a, b]); lines.push(m); }
    for (b = -60; b <= 60; b += 30) { var p = []; for (a = -180; a <= 180; a += 6) p.push([a, b]); lines.push(p); }
    lines.forEach(function (ln) {
      var pen = false;
      ln.forEach(function (q) {
        var dl = q[0] * D - l0, ph = q[1] * D, cp = Math.cos(ph), sp = Math.sin(ph), cl = Math.cos(dl);
        var z = s0 * sp + c0 * cp * cl;
        if (z <= 0.02) { pen = false; return; }
        d += (pen ? 'L' : 'M') + (CX + R * cp * Math.sin(dl)).toFixed(1) + ',' + (CY - R * (c0 * sp - s0 * cp * cl)).toFixed(1); pen = true;
      });
    });
    return d;
  }
  function draw() {
    var l0 = lon0 * D, s0 = Math.sin(lat0 * D), c0 = Math.cos(lat0 * D);
    ORDER.forEach(function (k) { paths[k].setAttribute('d', data[k].map(function (r) { return ringD(r, l0, s0, c0); }).join('')); });
    grat.setAttribute('d', gratD(l0, s0, c0));
  }
  // de pe ecran (coordonate SVG) la lat/lon, pentru eticheta de coordonate
  function invert(sx, sy) {
    var x = (sx - CX) / R, y = (CY - sy) / R, rho = Math.sqrt(x * x + y * y);
    if (rho > 1) return null;
    var c = Math.asin(rho), sc = Math.sin(c), cc = Math.cos(c), p0 = lat0 * D;
    var lat = rho ? Math.asin(cc * Math.sin(p0) + y * sc * Math.cos(p0) / rho) : p0;
    var lon = lon0 * D + Math.atan2(x * sc, rho * Math.cos(p0) * cc - y * Math.sin(p0) * sc);
    lon = ((lon / D + 540) % 360) - 180;
    return [lat / D, lon];
  }
  function svgXY(e) { var m = svg.getScreenCTM(); if (!m) return null; var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(m.inverse()); }

  // ---------- mișcare ----------
  function loop(t) {
    raf = 0;
    var dt = last ? Math.min(64, t - last) : 16; last = t;
    if (anim) {
      var k = Math.min(1, (t - anim.t0) / anim.dur), e = 1 - Math.pow(1 - k, 3);
      lon0 = anim.l + anim.dl * e; lat0 = anim.p + (anim.tp - anim.p) * e;
      if (k >= 1) anim = null;
    } else if (!hover && !drag && !sel && !reduce) lon0 -= dt * 0.006;   // ~6° pe secundă, spre est ca Pământul
    draw();
    if (shouldRun()) raf = requestAnimationFrame(loop); else { running = false; last = 0; }
  }
  function shouldRun() { return visible && !document.hidden && (anim || drag || (!hover && !sel && !reduce)); }
  function kick() { if (!running && data && visible) { running = true; last = 0; raf = requestAnimationFrame(loop); } }
  function turnTo(k) {
    var c = CENTER[k], dl = ((c[0] - lon0) % 360 + 540) % 360 - 180;
    anim = { t0: performance.now(), dur: reduce ? 1 : 900, l: lon0, dl: dl, p: lat0, tp: Math.max(-35, Math.min(45, c[1])) };
    kick();
  }

  // ---------- etichetă și panou ----------
  function stats(k) {
    var T = window.HM_TARI || [], list = T.filter(function (r) { return r[2] === k; });
    if (!list.length) return null;
    var big = list.reduce(function (a, b) { return b[3] > a[3] ? b : a; }), pop = list.reduce(function (a, b) { return b[4] > a[4] ? b : a; });
    var sum = list.reduce(function (s, r) { return s + r[4]; }, 0);
    return { n: list.length, big: big[0], pop: pop[0], sum: sum };
  }
  function fmt(n) { return n.toLocaleString('ro-RO', { maximumFractionDigits: 0 }); }
  function showTip(k, e) {
    var s = stats(k), xy = svgXY(e), ll = xy && invert(xy.x, xy.y), G = window.HartopiaGeo;
    tip.textContent = '';
    var b = document.createElement('strong'); b.textContent = NAMES[k]; tip.appendChild(b);
    if (s) tip.appendChild(document.createTextNode(s.n + ' de țări'));
    if (ll && G) { var c = document.createElement('span'); c.className = 'av-label'; c.textContent = G.fmt(ll[0], ll[1]); tip.appendChild(c); }
    var r = host.getBoundingClientRect();
    tip.style.left = Math.min(r.width - 10, Math.max(10, e.clientX - r.left)) + 'px';
    tip.style.top = (e.clientY - r.top) + 'px';
    tip.hidden = false;
  }
  function light(k) { ORDER.forEach(function (x) { paths[x].classList.toggle('hot', x === k); }); }
  function openPanel(k) {
    sel = k; light(k); tip.hidden = true;
    ORDER.forEach(function (x) { paths[x].classList.toggle('dim', x !== k); paths[x].setAttribute('aria-expanded', String(x === k)); });
    var s = stats(k);
    panel.querySelector('.av-gp-t').textContent = NAMES[k];
    var ul = panel.querySelector('.av-gp-f'); ul.textContent = '';
    if (s) [['Țări', s.n], ['Cea mai mare', s.big], ['Cea mai populată', s.pop], ['Populație', '≈ ' + fmt(s.sum) + ' mil.']].forEach(function (f) {
      var li = document.createElement('li'), a = document.createElement('span'), v = document.createElement('b');
      a.className = 'av-label'; a.textContent = f[0]; v.textContent = f[1]; li.appendChild(a); li.appendChild(v); ul.appendChild(li);
    });
    panel.setAttribute('data-k', k);
    panel.hidden = false;
    turnTo(k);
  }
  function closePanel(back) {
    if (!sel) return;
    var k = sel; sel = null; panel.hidden = true; light(null);
    ORDER.forEach(function (x) { paths[x].classList.remove('dim'); paths[x].setAttribute('aria-expanded', 'false'); });
    if (back && paths[k]) paths[k].focus();
    kick();
  }

  // ---------- construire ----------
  function build(raw) {
    data = prep(raw);
    host.textContent = '';
    svg = el('svg', { viewBox: '0 0 400 400', class: 'av-globe-svg', role: 'group', 'aria-label': 'Globul: alege un continent ca să-l explorezi' }, host);
    var defs = el('defs', {}, svg), g = el('radialGradient', { id: 'avg-shade', cx: '38%', cy: '32%', r: '75%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': '.16' }, g);
    el('stop', { offset: '60%', 'stop-color': '#fff', 'stop-opacity': '0' }, g);
    el('stop', { offset: '100%', 'stop-color': '#000', 'stop-opacity': '.38' }, g);
    el('circle', { cx: CX, cy: CY, r: 186, class: 'hg-orbit' }, svg);
    el('circle', { cx: CX, cy: CY, r: R, class: 'av-g-sea' }, svg);
    grat = el('path', { class: 'av-g-grat' }, svg);
    ORDER.forEach(function (k) {
      var p = paths[k] = el('path', { class: 'av-g-land', 'data-k': k, tabindex: '0', role: 'button', 'aria-label': NAMES[k] + ': explorează', 'aria-expanded': 'false' }, svg);
      p.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hover = true; if (!sel) light(k); } });
      p.addEventListener('pointermove', function (e) { if (!drag || !drag.moved) showTip(k, e); });
      p.addEventListener('pointerleave', function () { tip.hidden = true; if (!sel) light(null); });
      p.addEventListener('focus', function () { if (!sel) light(k); });
      p.addEventListener('blur', function () { if (!sel) light(null); });
      p.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel(k); panel.querySelector('button').focus(); } });
    });
    el('circle', { cx: CX, cy: CY, r: R, fill: 'url(#avg-shade)', 'pointer-events': 'none' }, svg);
    el('circle', { cx: CX, cy: CY, r: R, class: 'hg-rim', 'pointer-events': 'none' }, svg);
    tip = document.createElement('div'); tip.className = 'av-globe-tip'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true'); host.appendChild(tip);
    panel = document.getElementById('av-gpanel');
    if (panel) {
      panel.querySelector('.av-gp-x').addEventListener('click', function () { closePanel(true); });
      panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); closePanel(true); } });
      Array.prototype.forEach.call(panel.querySelectorAll('[data-gp]'), function (b) {
        b.addEventListener('click', function () { var H = window.HartopiaHome; if (H) H.play(b.getAttribute('data-gp'), panel.getAttribute('data-k')); });
      });
    }
    // trage pentru a roti; un clic fără mișcare deschide continentul
    svg.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, l: lon0, p: lat0, moved: false, k: e.target.getAttribute('data-k') };
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
      anim = null; kick();
    });
    svg.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; tip.hidden = true; host.classList.add('dragging'); }
      if (drag.moved) { var s = 180 / (svg.getBoundingClientRect().width || 300); lon0 = drag.l - dx * s; lat0 = Math.max(-60, Math.min(70, drag.p + dy * s)); }
    });
    function end() {
      if (!drag) return;
      var d = drag; drag = null; host.classList.remove('dragging');
      if (!d.moved) { if (d.k) { if (sel === d.k) closePanel(false); else openPanel(d.k); } else closePanel(false); }
      kick();
    }
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    host.addEventListener('pointerleave', function () { hover = false; kick(); });
    document.addEventListener('visibilitychange', kick);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }).observe(host);
    host.classList.add('live');
    draw(); kick();
  }
  window.HartopiaGlob = { open: function (k) { if (data) openPanel(k); }, close: function () { closePanel(false); }, state: function () { return { lon: lon0, lat: lat0, sel: sel, running: running }; } };

  function load() { fetch('glob.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(build).catch(function () {}); }
  // după ce pagina s-a încărcat, ca să nu întârzie prima afișare
  function later() { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(load, { timeout: 1500 }); }
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
})();
