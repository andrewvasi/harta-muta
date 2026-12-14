// Construiește datele cartografice pentru jocurile Hidrografia Europei (hidro/*.json).
// Rulare:  npm i d3-geo d3-geo-projection   (într-un folder de lucru, nu în site)
//          node instrumente/hidro-construieste.js <folder-cu-date-sursă> <folder-node_modules>
// Date sursă (se descarcă o dată, nu se publică):
//   Natural Earth 10m (domeniu public), https://github.com/nvkelso/natural-earth-vector/tree/master/geojson:
//     ne_10m_admin_0_countries, ne_10m_rivers_lake_centerlines, ne_10m_lakes, ne_10m_lakes_europe, ne_10m_geography_marine_polys
//   IHO Sea Areas v3, Flanders Marine Institute (2018), Marine Regions, CC BY 4.0 → iho_europa.json
//     (WFS MarineRegions:iho, ariile din lista MARI de mai jos)
// Proiecția: Lambert azimutală echivalentă centrată în 52°N 10°E (ca ETRS89-LAEA, EPSG:3035).
// Fiecare formă are două niveluri de detaliu: p0 (harta întreagă) și p1 (la zoom). Coordonatele sunt
// întregi = pixeli × 10, codate diferențial pe fiecare inel/linie.
'use strict';
const T0 = Date.now(); const log = m => console.error('[' + Math.round((Date.now() - T0) / 1000) + 's] ' + m);
const fs = require('fs'), path = require('path');
const SRC = process.argv[2], NM = process.argv[3];
const g = require(path.join(NM, 'd3-geo')), gp = require(path.join(NM, 'd3-geo-projection'));
const OUT = path.join(__dirname, '..', 'hidro');
const L = f => JSON.parse(fs.readFileSync(path.join(SRC, f)));
const F = require(path.join(__dirname, '..', 'hidro', 'fapte.js'));   // date verificate (nume, țări, vărsare...)

// ---------- proiecția și cadrul ----------
const W = 1000;
const frame = { type: 'MultiPoint', coordinates: [] };
for (let lo = -26; lo <= 62; lo += 2) frame.coordinates.push([lo, 29.5], [lo, 81.5]);
for (let la = 29.5; la <= 81.5; la += 1) frame.coordinates.push([-26, la], [62, la]);
const proj = g.geoAzimuthalEqualArea().rotate([-10, -52]).fitWidth(W, frame);
const bb = g.geoPath(proj).bounds(frame);
proj.translate([proj.translate()[0] - bb[0][0], proj.translate()[1] - bb[0][1]]);
const H = Math.round(bb[1][1] - bb[0][1]);
proj.clipExtent([[0, 0], [W, H]]);
function simpGeom(o) {
  if (!o) return o;
  const t = o.type, c = o.coordinates, sr = r => dp(r, 0.05);
  if (t === 'Polygon') return { type: t, coordinates: c.map(sr) };
  if (t === 'MultiPolygon') return { type: t, coordinates: c.map(p => p.map(sr)) };
  if (t === 'LineString') return { type: t, coordinates: sr(c) };
  if (t === 'MultiLineString') return { type: t, coordinates: c.map(sr) };
  if (t === 'GeometryCollection') return { type: t, geometries: o.geometries.map(simpGeom) };
  return o;
}
const P = o => simpGeom(gp.geoProject(o, proj));

// ---------- geometrie plană ----------
function dp(pts, tol) {   // Douglas-Peucker
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let mx = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const ex = px - ax - t * dx, ey = py - ay - t * dy, d = ex * ex + ey * ey;
      if (d > mx) { mx = d; mi = i; }
    }
    if (mx > tol * tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function enc(pts) { const o = []; let px = 0, py = 0; for (const [x, y] of pts) { const X = Math.round(x * 10), Y = Math.round(y * 10); if (o.length && X === px && Y === py) continue; o.push(X - px, Y - py); px = X; py = Y; } return o; }
function rings(geom) {   // listă de inele / linii, coordonate plane
  if (!geom) return [];
  const t = geom.type, c = geom.coordinates;
  if (t === 'Polygon') return c; if (t === 'MultiPolygon') return c.flat();
  if (t === 'LineString') return [c]; if (t === 'MultiLineString') return c;
  if (t === 'GeometryCollection') return geom.geometries.flatMap(rings);
  return [];
}
function lod(rs, tol, closed, minSize) {
  const out = [];
  for (const r of rs) {
    let s = dp(r, tol);
    if (closed) {
      if (s.length < 4) continue;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (Math.max(x1 - x0, y1 - y0) < minSize) continue;
      if (s.length > 1 && s[0][0] === s[s.length - 1][0] && s[0][1] === s[s.length - 1][1]) s = s.slice(0, -1);
    } else if (s.length < 2) continue;
    const e = enc(s); if (e.length >= (closed ? 6 : 4)) out.push(e);
  }
  return out;
}
const TOL = { country: [0.45, 0.1], lake: [0.25, 0.06], sea: [0.45, 0.1], river: [0.35, 0.08] };
function shape(geomProj, kind, closed) {
  const rs = rings(geomProj);
  return { p0: lod(rs, TOL[kind][0], closed, kind === 'lake' ? 0 : 1.2), p1: lod(rs, TOL[kind][1], closed, kind === 'lake' ? 0 : 0.3) };
}
function inRing(x, y, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function inPoly(x, y, polys) { return polys.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h))); }
function polysOf(geom) { if (!geom) return []; if (geom.type === 'Polygon') return [geom.coordinates]; if (geom.type === 'MultiPolygon') return geom.coordinates; if (geom.type === 'GeometryCollection') return geom.geometries.flatMap(polysOf); return []; }
function segDist(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let t = L2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }
function edgeDist(x, y, rs) { let m = 1e9; for (const r of rs) for (let i = 1; i < r.length; i++) m = Math.min(m, segDist(x, y, r[i - 1], r[i])); return m; }
function area(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(s / 2); }
function labelPoint(polys) {   // punctul cel mai depărtat de margini, în cea mai mare bucată (aproximare polylabel)
  let best = null;
  const big = polys.slice().sort((a, b) => area(b[0]) - area(a[0]))[0];
  if (!big) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of big[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const n = 40;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / n;
    if (!inPoly(x, y, [big])) continue;
    const d = edgeDist(x, y, big); if (!best || d > best[2]) best = [x, y, d];
  }
  return best ? [Math.round(best[0] * 10) / 10, Math.round(best[1] * 10) / 10] : null;
}
function lineLabel(rs) {   // mijlocul celei mai lungi bucăți
  let best = null, bl = 0;
  for (const r of rs) { let l = 0; for (let i = 1; i < r.length; i++) l += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); if (l > bl) { bl = l; best = r; } }
  if (!best) return null;
  let acc = 0; for (let i = 1; i < best.length; i++) { const s = Math.hypot(best[i][0] - best[i - 1][0], best[i][1] - best[i - 1][1]); if (acc + s >= bl / 2) { const t = (bl / 2 - acc) / s; return [Math.round((best[i - 1][0] + t * (best[i][0] - best[i - 1][0])) * 10) / 10, Math.round((best[i - 1][1] + t * (best[i][1] - best[i - 1][1])) * 10) / 10]; } acc += s; }
  return null;
}
const geoBox = { lo0: -40, lo1: 75, la0: 25, la1: 86 };
function touchesFrame(f) { const b = g.geoBounds(f); return !(b[1][0] < geoBox.lo0 || b[0][0] > geoBox.lo1 || b[1][1] < geoBox.la0 || b[0][1] > geoBox.la1) || (b[0][0] > b[1][0]); }

// ---------- țări ----------
const TARI = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '..', 'tari.js'), 'utf8'))(w); const m = {}; w.HM_TARI.forEach(r => { m[r[6]] = r[0]; }); return m; })();
const EXTRA = { GRL: 'Groenlanda', KOS: 'Kosovo', FRO: 'Insulele Feroe', IMN: 'Insula Man', JEY: 'Jersey', GGY: 'Guernsey', GIB: 'Gibraltar', PSX: 'Palestina', SAH: 'Sahara Occidentală', ALD: 'Finlanda', CYN: 'Cipru', SOL: null, ESB: 'Cipru', WSB: 'Cipru', CNM: 'Cipru' };
const MERGE = { ALD: 'FIN', CYN: 'CYP', ESB: 'CYP', WSB: 'CYP', CNM: 'CYP', KAB: 'KAZ', BRT: 'GBR' };
const cntGeo = {};
L('ne_10m_admin_0_countries.geojson').features.forEach(f => {
  if (!touchesFrame(f)) return;
  let k = f.properties.ADM0_A3; k = MERGE[k] || k;
  const pr = P(f.geometry); if (!pr || !polysOf(pr).length) return;
  (cntGeo[k] = cntGeo[k] || []).push(...polysOf(pr));
});
const countries = Object.keys(cntGeo).map(k => {
  const n = TARI[k] || EXTRA[k]; if (!n) return null;
  const geom = { type: 'MultiPolygon', coordinates: cntGeo[k] };
  const s = shape(geom, 'country', true); if (!s.p0.length && !s.p1.length) return null;
  return Object.assign({ id: k, n: n, lp: labelPoint(cntGeo[k]) }, s);
}).filter(Boolean);

log('țări: ' + countries.length);
// ---------- râuri ----------
const RIV = L('ne_10m_rivers_lake_centerlines.geojson').features;
function riverGeom(sel) {
  const lines = [];
  RIV.forEach(f => {
    const nm = [f.properties.name, f.properties.name_en, f.properties.name_alt].filter(Boolean);
    if (!nm.some(n => sel.nume.includes(n.trim()))) return;
    const b = g.geoBounds(f), [lo0, la0, lo1, la1] = sel.box;
    const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
    if (cx < lo0 || cx > lo1 || cy < la0 || cy > la1) return;
    lines.push(...rings(f.geometry));
  });
  return { type: 'MultiLineString', coordinates: lines };
}
// ---------- lacuri ----------
const LAK = L('ne_10m_lakes.geojson').features.concat(L('ne_10m_lakes_europe.geojson').features);
const MAR = L('ne_10m_geography_marine_polys.geojson').features;
function lakeGeom(sel) {
  if (sel.ne_mare) return MAR.find(f => f.properties.name === sel.ne_mare).geometry;
  if (sel.nume) { const f = LAK.find(x => x.properties.name === sel.nume); if (!f) throw new Error('lac negăsit: ' + sel.nume); return f.geometry; }
  const [lo, la] = sel.punct;
  const hits = LAK.filter(f => polysOf(f.geometry).some(p => inRing(lo, la, p[0])));
  if (!hits.length) throw new Error('lac negăsit: ' + sel.id);
  return hits.sort((a, b) => (a.properties.scalerank || 0) - (b.properties.scalerank || 0))[0].geometry;
}
// ---------- mări (IHO) ----------
const IHO = L('iho_europa.json').features;
function seaGeom(names) { const ps = []; names.forEach(n => { const f = IHO.find(x => x.properties.name === n); if (!f) throw new Error('IHO lipsă: ' + n); ps.push(...polysOf(f.geometry)); }); return { type: 'MultiPolygon', coordinates: ps }; }

// ---------- verificări (raport) ----------
const report = [];
const cntPolys = {};
countries.forEach(c => {
  const ps = cntGeo[c.id].map(p => p.map(r => dp(r, 0.15)));
  cntPolys[c.id] = ps.map(p => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; p[0].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); return { p: p, b: [x0, y0, x1, y1] }; });
});
function nearCountries(x, y, r) {
  const o = [];
  for (const k in cntPolys) for (const q of cntPolys[k]) {
    const b = q.b; if (x < b[0] - r || x > b[2] + r || y < b[1] - r || y > b[3] + r) continue;
    if (inPoly(x, y, [q.p]) || edgeDist(x, y, q.p) < r) { o.push(k); break; }
  }
  return o;
}

function build(kind) {
  log('construiesc ' + kind);
  const out = [];
  if (kind === 'fluvii') F.fluvii.forEach(it => {
    const geo = riverGeom(it.sel), pr = P(geo), rs = rings(pr);
    if (!rs.length) throw new Error('râu negăsit: ' + it.id);
    const s = shape(pr, 'river', false);
    // țările atinse de curs: puncte la fiecare ~1 px, cu toleranță de 1 px (râurile-graniță ating ambele maluri)
    const seen = {};
    rs.forEach(r => { for (let i = 1; i < r.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]))); for (let t = 0; t < n; t++) { const x = r[i - 1][0] + (r[i][0] - r[i - 1][0]) * t / n, y = r[i - 1][1] + (r[i][1] - r[i - 1][1]) * t / n; nearCountries(x, y, 0.6).forEach(k => { seen[k] = (seen[k] || 0) + 1; }); } } });
    const got = Object.keys(seen).sort((a, b) => seen[b] - seen[a]);
    const miss = it.tari.filter(k => !seen[k]), extra = got.filter(k => it.tari.indexOf(k) === -1);
    report.push(`fluviu ${it.id}: declarat [${it.tari}] · geometrie [${got.map(k => k + ':' + seen[k])}]` + (miss.length ? ` · LIPSĂ ${miss}` : '') + (extra.length ? ` · în plus ${extra}` : ''));
    out.push(Object.assign({ id: it.id, lp: lineLabel(rs) }, s));
  });
  if (kind === 'lacuri') F.lacuri.forEach(it => {
    const pr = P(lakeGeom(it.sel)), ps = polysOf(pr), s = shape(pr, 'lake', true);
    const seen = {}; ps.forEach(p => p[0].forEach(([x, y]) => nearCountries(x, y, 0.8).forEach(k => { seen[k] = 1; })));
    const got = Object.keys(seen), miss = it.tari.filter(k => !seen[k]), extra = got.filter(k => it.tari.indexOf(k) === -1);
    report.push(`lac ${it.id}: declarat [${it.tari}] · pe mal [${got}]` + (miss.length ? ` · LIPSĂ ${miss}` : '') + (extra.length ? ` · în plus ${extra}` : '') + ` · arie ${Math.round(ps.reduce((a, p) => a + area(p[0]), 0) * 10) / 10} px²`);
    out.push(Object.assign({ id: it.id, lp: labelPoint(ps) }, s));
  });
  if (kind === 'mari') F.mari.forEach(it => {
    const pr = P(seaGeom(it.sel.iho)), ps = polysOf(pr), s = shape(pr, 'sea', true);
    const seen = {}; ps.forEach(p => p.forEach(r => { r = dp(r, 0.3); for (let i = 0; i < r.length; i++) nearCountries(r[i][0], r[i][1], 1.2).forEach(k => { seen[k] = (seen[k] || 0) + 1; }); }));
    const got = Object.keys(seen).filter(k => seen[k] >= 3), miss = it.riverane.filter(k => !seen[k]), extra = got.filter(k => it.riverane.indexOf(k) === -1);
    report.push(`mare ${it.id}: declarat [${it.riverane}] · țărm [${got}]` + (miss.length ? ` · LIPSĂ ${miss}` : '') + (extra.length ? ` · în plus ${extra}` : ''));
    out.push(Object.assign({ id: it.id, lp: labelPoint(ps) }, s));
  });
  return out;
}
// decor: apele care nu sunt în joc (Kattegat, Canalul Mânecii...) și Caspica în jocul de mări
function decorSeas() { return F.mariDecor.map(n => shape(P(seaGeom([n])), 'sea', true)); }

const base = { w: W, h: H, proiectie: 'LAEA 52N 10E (ca EPSG:3035)', tari: countries };
const lakes = build('lacuri');   // în jocul de fluvii, lacurile sunt doar decor
const files = {
  'harta-europa.json': base,
  'fluvii.json': { forme: build('fluvii'), decor: { lacuri: lakes.map(x => ({ p0: x.p0, p1: x.p1 })) } },
  'lacuri.json': { forme: lakes },
  'mari.json': { forme: build('mari'), decor: { ape: decorSeas(), lacuri: lakes.map(x => ({ p0: x.p0, p1: x.p1 })) } }
};
for (const f in files) { fs.writeFileSync(path.join(OUT, f), JSON.stringify(files[f])); console.log(f, fs.statSync(path.join(OUT, f)).size, 'B'); }
fs.writeFileSync(path.join(__dirname, 'hidro-raport.txt'), report.join('\n') + '\n');
console.log(report.join('\n'));
console.log('timp', Math.round(process.uptime()), 's');
