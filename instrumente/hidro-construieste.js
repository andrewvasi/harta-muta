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
const { dp, enc, rings, lod, inRing, inPoly, polysOf, edgeDist, area, labelPoint, lineLabel, simpGeom } = require('./geo-comun');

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
const P = o => simpGeom(gp.geoProject(o, proj));

const TOL = { country: [0.45, 0.1], lake: [0.25, 0.06], sea: [0.45, 0.1], river: [0.35, 0.08] };
function shape(geomProj, kind, closed) {
  const rs = rings(geomProj);
  return { p0: lod(rs, TOL[kind][0], closed, kind === 'lake' ? 0 : 1.2), p1: lod(rs, TOL[kind][1], closed, kind === 'lake' ? 0 : 0.3) };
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
