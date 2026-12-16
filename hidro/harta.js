// Hidrografia Europei: motorul cartografic comun (SVG vectorial, fără biblioteci externe).
// Desenează țările, apele de decor și stratul jocului (fluvii = linii, lacuri și mări = suprafețe),
// cu zoom, deplasare, două niveluri de detaliu și selecție după geometria reală, nu după puncte.
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var LOD_ZOOM = 2.2;   // peste acest zoom folosim geometria detaliată (p1)
  var MAX_ZOOM = 18;

  function el(t, a, p) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
  function pathD(rings, close) {
    var o = '';
    for (var j = 0; j < rings.length; j++) {
      var r = rings[j], x = 0, y = 0;
      for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o += (i ? 'L' : 'M') + x / 10 + ' ' + y / 10; }
      if (close) o += 'Z';
    }
    return o;
  }
  function points(rings) {
    return rings.map(function (r) { var o = [], x = 0, y = 0; for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push([x / 10, y / 10]); } return o; });
  }
  function bbox(rs) {
    var b = [1e9, 1e9, -1e9, -1e9];
    rs.forEach(function (r) { r.forEach(function (p) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }); });
    return b;
  }
  function segDist(px, py, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    var t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  function lineDist(x, y, rs, closed) {
    var m = 1e9;
    for (var j = 0; j < rs.length; j++) {
      var r = rs[j];
      for (var i = 1; i < r.length; i++) { var d = segDist(x, y, r[i - 1], r[i]); if (d < m) m = d; }
      if (closed && r.length > 2) { var d2 = segDist(x, y, r[r.length - 1], r[0]); if (d2 < m) m = d2; }
    }
    return m;
  }
  function inside(x, y, rs) {   // par-impar pe toate inelele: merge și pentru găuri și pentru insule
    var c = false;
    for (var j = 0; j < rs.length; j++) {
      var r = rs[j];
      for (var i = 0, k = r.length - 1; i < r.length; k = i++) {
        if ((r[i][1] > y) !== (r[k][1] > y) && x < (r[k][0] - r[i][0]) * (y - r[i][1]) / (r[k][1] - r[i][1]) + r[i][0]) c = !c;
      }
    }
    return c;
  }

  // opts: { base, layer, kind: 'line' | 'area', layerBelowLand: bool, decor: { ape, lacuri } }
  function HidroHarta(host, opts) {
    var self = this;
    this.host = host; this.kind = opts.kind;
    this.onPick = function () {}; this.onMsg = function () {};
    this.mode = 'none'; this.multi = false;
    var W = opts.base.w, H = opts.base.h;
    this.full = [0, 0, W, H];
    var svg = this.svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'hx-svg', role: 'img', 'aria-label': 'Harta Europei', preserveAspectRatio: 'xMidYMid meet', 'data-proj': opts.proj || 'europa' });
    el('rect', { x: -W, y: -H, width: W * 3, height: H * 3, class: 'hx-ocean' }, svg);
    this.paths = [];   // toate căile, ca să schimbăm nivelul de detaliu
    function addPath(parent, shp, close, cls) {
      var p = el('path', { class: cls }, parent);
      p.__d0 = pathD(shp.p0 && shp.p0.length ? shp.p0 : shp.p1, close);
      p.__d1 = pathD(shp.p1 && shp.p1.length ? shp.p1 : shp.p0, close);
      p.setAttribute('d', p.__d0);
      self.paths.push(p);
      return p;
    }
    var gDecorSea = el('g', { class: 'hx-decor-sea' }, svg);
    var gLayerSea = el('g', { class: 'hx-layer hx-layer-' + opts.cls }, svg);
    var gLand = this.gLand = el('g', { class: 'hx-land' }, svg);
    var gDecorLake = el('g', { class: 'hx-decor-lake' }, svg);
    var gLayer = opts.layerBelowLand ? gLayerSea : el('g', { class: 'hx-layer hx-layer-' + opts.cls }, svg);
    this.gLayer = gLayer;
    this.gLabels = el('g', { class: 'hx-labels', 'pointer-events': 'none' }, svg);

    ((opts.decor && opts.decor.ape) || []).forEach(function (s) { addPath(gDecorSea, s, true, 'hx-dsea'); });
    this.countries = {};
    opts.base.tari.forEach(function (c) {
      var p = addPath(gLand, c, true, 'hx-c');
      var rs = points(c.p1 && c.p1.length ? c.p1 : c.p0);
      self.countries[c.id] = { id: c.id, n: c.n, el: p, rs: rs, bb: bbox(rs), lp: c.lp };
    });
    ((opts.decor && opts.decor.lacuri) || []).forEach(function (s) { addPath(gDecorLake, s, true, 'hx-dlake'); });

    this.shapes = {};
    opts.layer.forEach(function (s) {
      var g = el('g', { class: 'hx-s', 'data-id': s.id }, gLayer);
      var close = opts.kind === 'area';
      if (!close) addPath(g, s, false, 'hx-halo');
      var p = addPath(g, s, close, 'hx-f');
      var rs = points(s.p1 && s.p1.length ? s.p1 : s.p0);
      self.shapes[s.id] = { id: s.id, g: g, el: p, rs: rs, bb: bbox(rs), lp: s.lp };
    });

    this.box = document.createElement('div'); this.box.className = 'hx-mapbox';
    this.box.appendChild(svg);
    var ctr = document.createElement('div'); ctr.className = 'hx-zoom';
    ctr.innerHTML = '<button type="button" data-z="in" aria-label="Mărește harta">+</button><button type="button" data-z="out" aria-label="Micșorează harta">−</button><button type="button" data-z="fit" aria-label="Vezi toată harta"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>';
    this.box.appendChild(ctr);
    this.msg = document.createElement('p'); this.msg.className = 'hx-mapmsg'; this.msg.setAttribute('aria-live', 'polite'); this.msg.hidden = true;
    this.box.appendChild(this.msg);
    host.appendChild(this.box);
    ctr.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var z = b.getAttribute('data-z');
      if (z === 'in') self.zoomBy(1.7); else if (z === 'out') self.zoomBy(1 / 1.7); else self.fly(self.home.slice());
    });
    this.vb = this.full.slice(); this.home = this.full.slice(); this.lod = 0;
    this.reduced = false; try { this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    this.input();
    this.setView(this.full.slice());
  }
  var P = HidroHarta.prototype;

  // ---------- vedere ----------
  P.setView = function (v) {
    this.vb = v;
    this.svg.setAttribute('viewBox', v.map(function (n) { return Math.round(n * 100) / 100; }).join(' '));
    var lod = v[2] < this.full[2] / LOD_ZOOM ? 1 : 0;
    if (lod !== this.lod) { this.lod = lod; this.paths.forEach(function (p) { p.setAttribute('d', lod ? p.__d1 : p.__d0); }); }
    var fs = Math.max(v[2] / 55, 1.4);
    for (var t = this.gLabels.firstChild; t; t = t.nextSibling) t.setAttribute('font-size', fs);
    this.box.classList.toggle('zoomed', v[2] < this.full[2] * 0.97);
  };
  P.clamp = function (v) {
    var f = this.full, w = Math.max(f[2] / MAX_ZOOM, Math.min(f[2], v[2])), h = w * v[3] / v[2];
    var x = Math.max(f[0] - w * 0.25, Math.min(f[0] + f[2] - w * 0.75, v[0]));
    var y = Math.max(f[1] - h * 0.25, Math.min(f[1] + f[3] - h * 0.75, v[1]));
    return [x, y, w, h];
  };
  P.aspect = function () { var r = this.svg.getBoundingClientRect(); return r.width > 10 && r.height > 10 ? r.height / r.width : this.full[3] / this.full[2]; };
  P.fit = function (bb, pad, minW) {   // vedere care cuprinde bb, cu forma containerului
    var a = this.aspect(), w = Math.max(bb[2] - bb[0], minW || 0) * (1 + 2 * (pad || 0.15)), h = (bb[3] - bb[1]) * (1 + 2 * (pad || 0.15));
    if (h / w > a) w = h / a; h = w * a;
    w = Math.min(w, this.full[2] * 1.15); h = w * a;
    return this.clamp([(bb[0] + bb[2]) / 2 - w / 2, (bb[1] + bb[3]) / 2 - h / 2, w, h]);
  };
  P.fly = function (to, inst) {
    var self = this; cancelAnimationFrame(this.anim);
    if (inst || this.reduced) { this.setView(to); return; }
    var from = this.vb.slice(), t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / 420); k = 1 - Math.pow(1 - k, 3);
      self.setView(from.map(function (v, i) { return v + (to[i] - v) * k; }));
      if (k < 1) self.anim = requestAnimationFrame(step);
    }
    this.anim = requestAnimationFrame(step);
  };
  P.zoomBy = function (f, ax, ay) {
    var v = this.vb; if (ax === undefined) { ax = v[0] + v[2] / 2; ay = v[1] + v[3] / 2; }
    var w = Math.max(this.full[2] / MAX_ZOOM, Math.min(this.full[2] * 1.15, v[2] / f)), k = w / v[2];
    this.setView(this.clamp([ax - (ax - v[0]) * k, ay - (ay - v[1]) * k, w, v[3] * k]));
  };
  P.bbOf = function (ids, countries) {
    var self = this, b = [1e9, 1e9, -1e9, -1e9];
    ids.forEach(function (id) { var s = countries ? self.countries[id] : self.shapes[id]; if (!s) return; b = [Math.min(b[0], s.bb[0]), Math.min(b[1], s.bb[1]), Math.max(b[2], s.bb[2]), Math.max(b[3], s.bb[3])]; });
    return b;
  };
  // vederea de pornire: toate formele vizibile ale jocului
  P.setHome = function (ids) { this.home = this.fit(this.bbOf(ids), 0.06); this.fly(this.home.slice(), true); };
  P.focus = function (ids, countries, minW) { this.fly(this.fit(this.bbOf(ids, countries), 0.35, minW || this.full[2] / 9)); };
  P.reset = function () { this.fly(this.home.slice()); };

  // ---------- conținut ----------
  P.show = function (ids) {
    // celelalte rămân desenate ca apă obișnuită, dar nu se pot alege
    var on = {}; ids.forEach(function (i) { on[i] = 1; });
    for (var id in this.shapes) { this.shapes[id].off = !on[id]; this.shapes[id].g.classList.toggle('off', !on[id]); }
    this.visible = ids.slice();
  };
  P.setMode = function (mode, multi) {
    this.mode = mode; this.multi = !!multi;
    this.box.classList.toggle('m-shape', mode === 'shape');
    this.box.classList.toggle('m-country', mode === 'country');
    this.hover(null);
  };
  P.mark = function (id, cls) { var s = this.shapes[id]; if (!s) return; s.g.classList.add(cls); this.gLayer.appendChild(s.g); };
  P.markCountry = function (id, cls, on) { var c = this.countries[id]; if (c) c.el.classList.toggle(cls, on !== false); };
  P.clear = function () {
    for (var id in this.shapes) this.shapes[id].g.setAttribute('class', 'hx-s' + (this.shapes[id].off ? ' off' : ''));
    for (var k in this.countries) this.countries[k].el.setAttribute('class', 'hx-c');
    this.gLabels.textContent = ''; this.say('');
  };
  P.label = function (id, text, cls, country) {
    var s = country ? this.countries[id] : this.shapes[id]; if (!s) return;
    var p = s.lp || [(s.bb[0] + s.bb[2]) / 2, (s.bb[1] + s.bb[3]) / 2];
    var t = el('text', { x: p[0], y: p[1], class: 'hx-lab ' + (cls || ''), 'text-anchor': 'middle', dy: '-0.4em' }, this.gLabels);
    t.textContent = text;
    this.setView(this.vb);
  };
  P.say = function (m, ms) {
    var self = this; clearTimeout(this.msgT);
    this.msg.textContent = m; this.msg.hidden = !m;
    if (m && ms) this.msgT = setTimeout(function () { self.msg.hidden = true; }, ms);
  };

  // ---------- selecție după geometrie ----------
  P.scale = function () { var m = this.svg.getScreenCTM(); return m && m.a ? 1 / m.a : this.vb[2] / (this.svg.clientWidth || 800); };
  P.toMap = function (cx, cy) {
    var m = this.svg.getScreenCTM(); if (!m) return null;
    var pt = this.svg.createSVGPoint(); pt.x = cx; pt.y = cy; var q = pt.matrixTransform(m.inverse());
    return [q.x, q.y];
  };
  // întoarce { id } sau { ambiguous: true } sau null
  P.hit = function (x, y, touch) {
    var s = this.scale(), out = [];
    if (this.mode === 'shape') {
      var tolPx = this.kind === 'line' ? (touch ? 18 : 8) : (touch ? 14 : 5), tol = tolPx * s;
      var vis = this.visible || Object.keys(this.shapes);
      for (var i = 0; i < vis.length; i++) {
        var sh = this.shapes[vis[i]], b = sh.bb;
        if (x < b[0] - tol || x > b[2] + tol || y < b[1] - tol || y > b[3] + tol) continue;
        var d = this.kind === 'line' ? lineDist(x, y, sh.rs, false) : (inside(x, y, sh.rs) ? 0 : lineDist(x, y, sh.rs, true));
        if (d <= tol) out.push({ id: sh.id, d: d });
      }
    } else if (this.mode === 'country') {
      var tolc = (touch ? 6 : 2) * s;
      for (var k in this.countries) {
        var c = this.countries[k], bc = c.bb;
        if (x < bc[0] - tolc || x > bc[2] + tolc || y < bc[1] - tolc || y > bc[3] + tolc) continue;
        var dc = inside(x, y, c.rs) ? 0 : lineDist(x, y, c.rs, true);
        if (dc <= tolc) out.push({ id: k, d: dc });
      }
    } else return null;
    if (!out.length) return null;
    var objs = this.mode === 'country' ? this.countries : this.shapes;
    var size = function (o) { var bb = objs[o.id].bb; return (bb[2] - bb[0]) * (bb[3] - bb[1]); };
    // forme incluse una în alta (un principat într-un imperiu): câștigă cea mai mică
    out.sort(function (a, b) { return a.d - b.d || (a.d === 0 ? size(a) - size(b) : 0); });
    if (out.length > 1 && out[0].d === 0 && out[1].d === 0) return { id: out[0].id };
    if (out.length > 1) {
      var gap = out[1].d - out[0].d, zoomed = this.vb[2] < this.full[2] / (MAX_ZOOM * 0.8);
      // două forme la fel de aproape de deget: nu ghicim, mărim harta (în afară de cazul în care ești deja în interiorul uneia)
      var clear = (out[0].d === 0 && out[1].d > 0) || gap > 4 * s;
      if (!clear && !zoomed) return { ambiguous: true, ids: out.slice(0, 3).map(function (o) { return o.id; }) };
    }
    return { id: out[0].id };
  };
  P.hover = function (id) {
    if (this.hov === id) return;
    if (this.hov) { var o = this.mode === 'country' ? this.countries[this.hov] : this.shapes[this.hov]; if (o) (o.g || o.el).classList.remove('hov'); }
    this.hov = id;
    if (id) { var n = this.mode === 'country' ? this.countries[id] : this.shapes[id]; if (n) (n.g || n.el).classList.add('hov'); }
    this.svg.style.cursor = id ? 'pointer' : '';
  };
  P.tap = function (cx, cy, touch) {
    var p = this.toMap(cx, cy); if (!p || this.mode === 'none') return;
    var h = this.hit(p[0], p[1], touch);
    if (!h) { this.say(this.mode === 'country' ? 'Atinge o țară.' : 'Atinge chiar forma de pe hartă. Poți mări cu + sau cu două degete.', 2200); return; }
    if (h.ambiguous) {
      this.zoomBy(2.6, p[0], p[1]);
      this.say('Aici sunt mai multe forme apropiate. Am mărit harta: atinge din nou.', 2600);
      return;
    }
    this.say('');
    this.onPick(h.id);
  };
  P.input = function () {
    var self = this, svg = this.svg, ptrs = {}, drag = null, pinch = 0, moved = false;
    function n() { return Object.keys(ptrs).length; }
    function dist() { var k = Object.keys(ptrs); return k.length < 2 ? 0 : Math.hypot(ptrs[k[0]].x - ptrs[k[1]].x, ptrs[k[0]].y - ptrs[k[1]].y); }
    svg.addEventListener('pointerdown', function (e) {
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { svg.setPointerCapture(e.pointerId); } catch (er) {}
      if (n() === 1) { drag = { x: e.clientX, y: e.clientY, vb: self.vb.slice(), s: self.scale() }; moved = false; }
      else { drag = null; pinch = dist(); moved = true; }
    });
    svg.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) {   // doar mouse, fără buton apăsat: evidențiere discretă
        if (e.pointerType === 'mouse' && self.mode !== 'none') { var p = self.toMap(e.clientX, e.clientY), h = p && self.hit(p[0], p[1], false); self.hover(h && h.id ? h.id : null); }
        return;
      }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (n() >= 2) {
        var d = dist(); if (pinch && d) { var k = Object.keys(ptrs), mx = (ptrs[k[0]].x + ptrs[k[1]].x) / 2, my = (ptrs[k[0]].y + ptrs[k[1]].y) / 2, q = self.toMap(mx, my); if (q) self.zoomBy(d / pinch, q[0], q[1]); }
        pinch = d; return;
      }
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) > 7) { moved = true; self.hover(null); }
        if (moved) self.setView(self.clamp([drag.vb[0] - dx * drag.s, drag.vb[1] - dy * drag.s, drag.vb[2], drag.vb[3]]));
      }
    });
    function up(e) {
      var was = ptrs[e.pointerId]; delete ptrs[e.pointerId];
      if (!was) return;
      if (n() === 0) { if (!moved && drag && e.type === 'pointerup') self.tap(e.clientX, e.clientY, e.pointerType !== 'mouse'); drag = null; pinch = 0; }
    }
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') self.hover(null); });
    svg.addEventListener('wheel', function (e) {
      e.preventDefault(); var q = self.toMap(e.clientX, e.clientY);
      if (q) self.zoomBy(Math.exp(-e.deltaY * 0.0016), q[0], q[1]);
    }, { passive: false });
  };

  window.HidroHarta = HidroHarta;
  window.HidroHarta.geom = { inside: inside, lineDist: lineDist, points: points };
})();
