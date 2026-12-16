// Construiește glob.json (globul din prima pagină) din harta-lume.json: aceleași contururi, întoarse în lat/lon.
// Rulare: node instrumente/glob-construieste.js   (fără dependențe)
// Ieșire: { E: [inel, …], A: …, … } pe continente (cheile din harta-lume.json); inel = [lon×10, lat×10, …] întregi.
'use strict';
const fs = require('fs'), path = require('path');
const G = require('../geo-proiectii.js'), { dp } = require('./geo-comun.js');
const ROOT = path.join(__dirname, '..');
const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'harta-lume.json')));
const out = {};
let pts = 0;
for (const sh of src.shapes) {
  if (!sh.k) continue;
  for (const part of sh.d.split(/(?=M)/)) {
    const n = (part.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (n.length < 8) continue;
    const ring = [];
    for (let i = 0; i + 1 < n.length; i += 2) { const ll = G.proj.lume.inv(n[i], n[i + 1]); if (ll) ring.push([ll[1], ll[0]]); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (Math.max(x1 - x0, y1 - y0) < 1.0) continue;          // insulele foarte mici nu se văd pe glob
    const s = dp(ring, 0.35);
    if (s.length < 4) continue;
    const flat = [];
    for (const [x, y] of s) flat.push(Math.round(x * 10), Math.round(y * 10));
    (out[sh.k] = out[sh.k] || []).push(flat); pts += s.length;
  }
}
const file = path.join(ROOT, 'glob.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log('puncte:', pts, 'octeți:', fs.statSync(file).size);
