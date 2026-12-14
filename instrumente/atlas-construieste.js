// Construiește datele Atlasului Timpului (atlas/date/lume/*.json, atlas/date/romania/*.json, atlas/date/index.json).
// Rulare:  npm i d3-geo d3-geo-projection osmtogeojson   (într-un folder de lucru, nu în site)
//          node instrumente/atlas-construieste.js <historical-basemaps/geojson> <natural-earth> <cache-ohm> <node_modules>
// Surse (nu se publică brut; doar rezultatul simplificat):
//   historical-basemaps, Andre Ourednik, GPL-3.0: https://github.com/aourednik/historical-basemaps (world_*.geojson)
//   Natural Earth 1:50m, domeniu public: ne_50m_admin_0_countries, ne_50m_admin_0_breakaway_disputed_areas, ne_50m_land
//   OpenHistoricalMap, CC0: granițe datate pentru modul România (descărcate prin Overpass, păstrate în cache)
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const [HB, NE, OHM, NM] = process.argv.slice(2);
const g = require(path.join(NM, 'd3-geo')), gp = require(path.join(NM, 'd3-geo-projection')), osm2geo = require(path.join(NM, 'osmtogeojson'));
const { lod, rings, polysOf, labelPoint, simpGeom, inRing } = require('./geo-comun');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'atlas', 'date');
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const W = 1000;
fs.mkdirSync(path.join(OUT, 'lume'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'romania'), { recursive: true });

// ---------- denumiri românești: țările de azi din Natural Earth + tari.js, plus dicționarul scris de mână ----------
const TARI = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'tari.js'), 'utf8'))(w); const m = {}; w.HM_TARI.forEach(r => { m[r[6]] = r[0]; }); return m; })();
const EXTRA = { GRL: 'Groenlanda', KOS: 'Kosovo', PSX: 'Palestina', SAH: 'Sahara Occidentală', TWN: 'Taiwan', SOL: 'Somaliland', CYN: 'Ciprul de Nord', NCL: 'Noua Caledonie', PRI: 'Puerto Rico', FLK: 'Insulele Falkland', ATF: 'Teritoriile Australe Franceze', ESH: 'Sahara Occidentală', HKG: 'Hong Kong', ATA: 'Antarctica', FRO: 'Insulele Feroe' };
const NE50 = J(path.join(NE, 'ne_50m_admin_0_countries.geojson')).features;
const numeRo = {};
NE50.forEach(f => {
  const p = f.properties, ro = TARI[p.ADM0_A3] || EXTRA[p.ADM0_A3]; if (!ro) return;
  [p.NAME, p.NAME_LONG, p.ADMIN, p.NAME_EN, p.NAME_SORT, p.FORMAL_EN, p.BRK_NAME, p.GEOUNIT].forEach(n => { if (n) numeRo[n] = ro; });
});
Object.assign(numeRo, { 'United States': 'Statele Unite ale Americii', 'Czech Republic': 'Cehia', 'Zaire': 'Zair', 'Burma': 'Birmania', 'Swaziland': 'Eswatini', 'Ivory Coast': 'Coasta de Fildeș', 'Tanzania, United Republic of': 'Tanzania', 'Gambia, The': 'Gambia', 'Macedonia': 'Macedonia de Nord' });
Object.assign(numeRo, J(path.join(OUT, 'nume-ro-manual.json')));
fs.writeFileSync(path.join(OUT, 'nume-ro.json'), JSON.stringify(numeRo));

// ---------- tipul entității, după denumire (clasificare automată; fișele verificate au prioritate în aplicație) ----------
function tip(n, s, an, stateNames) {
  if (/city-states|City/i.test(n)) return 'oras-stat';
  if (/culture|hunter|gatherer|farmer|pastoral|nomad|peoples|tribes|cultures|complex|Focus|chiefdoms|Aryans|Austronesians|Papuans|Siberians|neolithic/i.test(n)) return 'popor';
  if (/Viceroyalty|Colony|\((GB|UK|IT|France|Portugal|Belgium|Spain|Germany|Netherlands|Japan|USA)\)/.test(n)) return 'colonie';
  if (an >= 1492 && s && s !== n && stateNames.has(s)) return 'colonie';
  if (/USSR|Soviet|Federation|Federal|Yugoslavia/i.test(n)) return 'federatie';
  if (/Empire|Caliphate|Khaganate|Raj\b/i.test(n)) return 'imperiu';
  if (/Republic/i.test(n)) return 'republica';
  if (/Confederation|Commonwealth|Union|League|Alliance|Confederacy|Horde/i.test(n)) return 'uniune';
  if (/Kingdom|Principality|Duchy|Sultanate|Khanate|Emirate|Tsardom|Shogunate|kingdoms|Dynasty/i.test(n)) return 'regat';
  if (an < 1000 && /[a-z]s$/.test(n)) return 'popor';   // etnonime la plural: Dacians, Avars, Franks...
  if (an >= 1815) return 'stat';
  if (an < 476) return 'antic';
  return 'altul';
}

// ---------- entități: îmbinate după nume, simplificate pe două niveluri ----------
function entities(features, P, an, tol, opts) {
  const by = new Map();
  features.forEach(f => {
    const n = opts.name(f); if (!n) return;
    const pr = P(f.geometry); const ps = polysOf(pr); if (!ps.length) return;
    const k = opts.key ? opts.key(f) : n;
    const e = by.get(k) || { n, ps: [], props: f.properties, f };
    e.ps.push(...ps); by.set(k, e);
  });
  const stateNames = new Set([...by.values()].map(e => e.n));
  const out = [];
  let i = 0;
  for (const e of by.values()) {
    const rs = e.ps.flat();
    const s = { p0: lod(rs, tol[0], true, 0.8), p1: lod(rs, tol[1], true, 0.15) };
    if (!s.p0.length && !s.p1.length) continue;
    const lp = labelPoint(e.ps);
    const extra = opts.extra ? opts.extra(e, stateNames) : {};
    out.push(Object.assign({ id: 'e' + (i++), n: e.n, lp }, extra, s));
  }
  return out;
}

// ---------- harta lumii ----------
const proj = g.geoNaturalEarth1().fitWidth(W, { type: 'Sphere' });
const H = Math.round(g.geoPath(proj).bounds({ type: 'Sphere' })[1][1]);
const PW = o => o ? simpGeom(gp.geoProject(o, proj)) : null;
const TOLW = [0.32, 0.06];
const momente = [], index = {};
const anDin = f => { const m = f.match(/world_(bc)?(\d+)\.geojson$/); return m ? (m[1] ? -(+m[2]) : +m[2]) : null; };
const fisiere = fs.readdirSync(HB).filter(f => anDin(f) !== null && anDin(f) >= -3000).sort((a, b) => anDin(a) - anDin(b));
for (const f of fisiere) {
  const an = anDin(f), fe = J(path.join(HB, f)).features;
  const ents = entities(fe, PW, an, TOLW, {
    name: x => x.properties.NAME,
    extra: (e, sn) => {
      const p = e.props, o = { b: p.BORDERPRECISION || 1, t: tip(e.n, p.SUBJECTO, an, sn) };
      if (p.SUBJECTO && p.SUBJECTO !== e.n) o.s = p.SUBJECTO;
      const w = p.wikipedia || p.weblnks; if (w && /^https?:\/\/[a-z]+\.wikipedia\.org\//.test(w)) o.w = w;
      return o;
    }
  });
  const prec = { 1: 0, 2: 0, 3: 0 }; ents.forEach(e => { prec[e.b > 3 ? 3 : e.b < 1 ? 1 : e.b]++; });
  fs.writeFileSync(path.join(OUT, 'lume', an + '.json'), JSON.stringify({ an, sursa: 'hb', e: ents }));
  momente.push({ an, sursa: 'hb', n: ents.length, prec });
  ents.forEach(e => { (index[e.n] = index[e.n] || []).push(an); });
  console.error('lume', an, ents.length, fs.statSync(path.join(OUT, 'lume', an + '.json')).size);
}
// 2026: Natural Earth, frontiere de facto, plus teritoriile disputate
{
  const an = 2026;
  const ents = entities(NE50, PW, an, TOLW, {
    name: x => x.properties.NAME_LONG || x.properties.NAME, key: x => x.properties.ADM0_A3,
    extra: e => ({ b: 3, t: 'stat', iso: e.props.ADM0_A3, ...(e.props.SOVEREIGNT !== e.props.ADMIN && e.props.TYPE === 'Dependency' ? { t: 'colonie', s: e.props.SOVEREIGNT } : {}) })
  });
  const dis = entities(J(path.join(NE, 'ne_50m_admin_0_breakaway_disputed_areas.geojson')).features, PW, an, TOLW, {
    name: x => x.properties.NAME_LONG || x.properties.NAME || x.properties.BRK_NAME, key: x => x.properties.BRK_A3 + (x.properties.NAME || ''),
    extra: e => ({ b: 1, t: 'disputat', s: e.props.SOVEREIGNT, nota: e.props.NOTE_BRK || '' })
  });
  dis.forEach((d, i) => { d.id = 'd' + i; });
  fs.writeFileSync(path.join(OUT, 'lume', an + '.json'), JSON.stringify({ an, sursa: 'ne', e: ents, dis }));
  momente.push({ an, sursa: 'ne', n: ents.length, prec: { 1: 0, 2: 0, 3: ents.length } });
  ents.forEach(e => { (index[e.n] = index[e.n] || []).push(an); });
  console.error('lume 2026', ents.length, 'disputate', dis.length);
}
// uscatul (fundal): Natural Earth land
fs.writeFileSync(path.join(OUT, 'lume', 'uscat.json'), JSON.stringify({ w: W, h: H, p: J(path.join(NE, 'ne_50m_land.geojson')).features.map(f => lod(rings(PW(f.geometry)), 0.3, true, 0.8)).flat() }));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ w: W, h: H, momente, nume: index }));

// ---------- modul România: OpenHistoricalMap la date exacte (+ historical-basemaps unde OHM nu are date) ----------
const BB = [18.5, 42.2, 31.6, 49.8];
const projR = g.geoAzimuthalEqualArea().rotate([-25, -46]).fitWidth(W, { type: 'Polygon', coordinates: [[[BB[0], BB[1]], [BB[2], BB[1]], [BB[2], BB[3]], [BB[0], BB[3]], [BB[0], BB[1]]].reverse()] });
const bR = g.geoPath(projR).bounds({ type: 'MultiPoint', coordinates: [[BB[0], BB[1]], [BB[2], BB[1]], [BB[2], BB[3]], [BB[0], BB[3]], [25, BB[1]], [25, BB[3]]] });
const HR = Math.round(bR[1][1]);
projR.clipExtent([[-20, -20], [W + 20, HR + 20]]);
const PR = o => o ? simpGeom(gp.geoProject(o, projR)) : null;
const TOLR = [0.4, 0.12];
const meta = [...J(path.join(OHM, 'meta2.json')).elements, ...J(path.join(OHM, 'meta34.json')).elements];
const PROV = /^(Transylvania|Bukovina|Bessarabia Governorate|Dacia|Dacia Apulensis|Dacia Porolissensis|Dacia Inferior|Banat of Temeswar|Temesvár eyalet|Scythia Minor|Moesia Inferior)$/;
function dnum(s) { if (!s) return null; const m = String(s).match(/^(-?)(\d{1,4})(?:-(\d\d))?(?:-(\d\d))?/); if (!m) return null; const y = +m[2] * (m[1] ? -1 : 1); return y + ((+m[3] || 1) - 1) / 12 + ((+m[4] || 1) - 1) / 365; }
// GeoJSON standard (RFC 7946) are inelele exterioare în sens trigonometric; d3 le vrea invers, altfel poligonul înseamnă „tot globul minus forma”
function rewind(geom) {
  const fix = poly => g.geoArea({ type: 'Polygon', coordinates: poly }) > 2 * Math.PI ? poly.map(r => r.slice().reverse()) : poly;
  if (geom.type === 'Polygon') return { type: 'Polygon', coordinates: fix(geom.coordinates) };
  return { type: 'MultiPolygon', coordinates: geom.coordinates.map(fix) };
}
function ohmGeom(id) {
  const f = path.join(OHM, 'r_' + id + '.json');
  if (!fs.existsSync(f)) {
    execFileSync('curl', ['-s', '--max-time', '300', '-o', f, 'https://overpass-api.openhistoricalmap.org/api/interpreter', '--data-urlencode', 'data=[out:json][timeout:280];relation(' + id + ');out geom;']);
    if (!J(f).elements) throw new Error('OHM fără răspuns pentru ' + id);
  }
  const gj = osm2geo(J(f));
  const feat = gj.features.find(x => x.id === 'relation/' + id && /Polygon/.test(x.geometry.type));
  return feat ? rewind(feat.geometry) : null;
}
const RO = J(path.join(OUT, 'romania.json')).lista;
const hbFile = an => path.join(HB, 'world_' + (an < 0 ? 'bc' + (-an) : an) + '.geojson');
for (const m of RO) {
  let ents;
  if (m.sursa === 'hb') {
    ents = entities(J(hbFile(m.an)).features, PR, m.an, TOLR, {
      name: x => x.properties.NAME,
      extra: (e, sn) => ({ b: e.props.BORDERPRECISION || 1, t: tip(e.n, e.props.SUBJECTO, m.an, sn), l: 2 })
    });
  } else {
    const D = dnum(m.data);
    const valid = meta.filter(e => {
      const t = e.tags, lv = t.admin_level, n = t['name:en'] || t.name;
      if (lv === '4' && !PROV.test(n)) return false;
      const a = dnum(t.start_date), b = dnum(t.end_date);
      return a !== null && a <= D && (b === null || D < b);
    });
    const feats = [];
    for (const e of valid) {
      const geom = ohmGeom(e.id); if (!geom) { console.error('  fără geometrie', e.id, e.tags.name); continue; }
      feats.push({ geometry: geom, properties: e.tags, id: e.id });
    }
    ents = entities(feats, PR, Math.floor(D), TOLR, {
      name: x => x.properties['name:en'] || x.properties.name, key: x => x.id,
      extra: (e, sn) => {
        const t = e.props, lv = +t.admin_level;
        const o = { l: lv, ro: t['name:ro'] || undefined, ohm: e.f.id, d: [t.start_date, t.end_date || null], b: (t.fixme || t['fixme:s']) ? 1 : 2,
          t: lv === 4 ? 'provincie' : lv === 3 ? 'vasal' : tip(e.n, null, Math.floor(D), sn) };
        if (t.wikidata && /^Q\d+$/.test(t.wikidata)) o.wd = t.wikidata;
        if (t.start_event) o.ev0 = t.start_event; if (t.end_event) o.ev1 = t.end_event;
        return o;
      }
    });
    ents.sort((a, b) => a.l - b.l);   // statele dedesubt, principatele și provinciile deasupra
  }
  fs.writeFileSync(path.join(OUT, 'romania', m.k + '.json'), JSON.stringify({ k: m.k, w: W, h: HR, e: ents }));
  console.error('romania', m.k, ents.length, ents.map(e => e.n + (e.l ? '/' + e.l : '')).join(', ').slice(0, 300));
}
fs.writeFileSync(path.join(OUT, 'romania', 'uscat.json'), JSON.stringify({ w: W, h: HR, p: J(path.join(NE, 'ne_50m_land.geojson')).features.map(f => lod(rings(PR(f.geometry)), 0.3, true, 0.5)).flat() }));
console.error('gata');
