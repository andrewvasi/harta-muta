// Testele Hartopia: node teste/ruleaza.js   (are nevoie de Playwright cu Chromium).
// Pornește un server local pentru fișierele site-ului, rulează toate testele și iese cu cod 1 dacă vreunul pică.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, path.normalize(p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  let fail = 0, pass = 0;
  const ok = (name, cond, extra) => { cond ? pass++ : fail++; console.log((cond ? '  ✓ ' : '  ✗ ') + name + (extra !== undefined && !cond ? '  [' + extra + ']' : '')); };
  const only = process.argv[2];
  for (const mod of ['unitar', 'navigare', 'acasa', 'geo2', 'hidro', 'atlas', 'atlas-viu']) {
    if (only && only !== mod) continue;
    console.log('\n' + mod);
    try { await require('./' + mod)(browser, base, ok); }
    catch (e) { fail++; console.log('  ✗ ' + mod + ' s-a oprit: ' + (e && e.message || e).split('\n')[0]); }
  }
  await browser.close(); server.close();
  console.log(`\n${pass} trecute, ${fail} picate`);
  process.exit(fail ? 1 : 0);
})();
