// Funcții geometrice comune pentru scripturile care construiesc hărțile (hidrografie, atlasul istoric).
// Lucrează pe coordonate deja proiectate (pixeli); ieșirea e codată ca în hidro/harta.js: întregi = pixeli × 10, diferențial.
'use strict';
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

module.exports = { dp, enc, rings, lod, inRing, inPoly, polysOf, segDist, edgeDist, area, labelPoint, lineLabel, simpGeom };
