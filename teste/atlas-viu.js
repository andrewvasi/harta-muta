// Atlasul viu: proiecțiile, globul, mini-expediția, „Descoperă”, căutarea rapidă, modul concentrare, cursorul geografic, tema
// și verificările comune pe toate paginile (stil, script, fără derulare orizontală pe telefon, fără erori).
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
module.exports = async (browser, BASE, ok) => {
  // ---------- proiecțiile (fără browser): ducere-întoarcere pe fiecare hartă ----------
  const G = require('../geo-proiectii.js');
  let worst = 0;
  for (const name of ['lume', 'europa', 'romania-istoric', 'judete'])
    for (const [lat, lon] of [[44.43, 26.1], [48.85, 2.35], [55.75, 37.6], [45.6, 24.74], [41.9, 12.45]]) {
      const xy = G.proj[name].fwd(lat, lon), ll = G.proj[name].inv(xy[0], xy[1]);
      worst = Math.max(worst, Math.abs(ll[0] - lat), Math.abs(ll[1] - lon));
    }
  ok('proiecții: inversa reface punctul (eroare ' + worst.toExponential(1) + '°)', worst < 1e-6);
  const buc = G.proj.lume.fwd(44.43, 26.1);
  ok('proiecții: Bucureștiul cade în conturul României din harta-lume', buc[0] > 550 && buc[0] < 575 && buc[1] > 104 && buc[1] < 120, buc.join(','));
  ok('proiecții: distanța București–Paris ≈ 1870 km', Math.abs(G.dist([44.43, 26.1], [48.85, 2.35]) - 1870) < 40);
  const glob = JSON.parse(fs.readFileSync(path.join(ROOT, 'glob.json')));
  ok('glob.json: șase continente, sub 60 KB', ['E', 'A', 'F', 'N', 'S', 'O'].every(k => glob[k] && glob[k].length) && fs.statSync(path.join(ROOT, 'glob.json')).size < 60000);

  const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/googlesyndication|umami|supabase\.co|jsdelivr/, r => r.abort());
  const vis = s => p.locator(s).first().isVisible();
  const home = async (q = '') => { await p.goto(BASE + q, { waitUntil: 'load' }); await p.waitForTimeout(900); };

  // ---------- globul ----------
  await home(); await p.waitForFunction(() => document.querySelector('#av-globe.live'), null, { timeout: 8000 }).catch(() => {});
  ok('glob: se desenează', await p.locator('#av-globe.live .av-g-land').count() === 6);
  const s0 = await p.evaluate(() => HartopiaGlob.state().lon); await p.waitForTimeout(600);
  ok('glob: se rotește singur', await p.evaluate(() => HartopiaGlob.state().lon) !== s0);
  await p.evaluate(() => HartopiaGlob.open('F')); await p.waitForTimeout(1100);
  const nF = await p.evaluate(() => HM_TARI.filter(r => r[2] === 'F').length);
  ok('glob: panoul Africii cu numărul real de țări', await vis('#av-gpanel') && (await p.textContent('#av-gpanel')).includes(String(nF)));
  ok('glob: s-a întors spre Africa', Math.abs(await p.evaluate(() => HartopiaGlob.state().lon) - 20) < 2);
  await p.locator('#av-gpanel [data-gp="harta"]').click(); await p.waitForTimeout(1200);
  ok('glob: „Găsește pe hartă” pornește jocul pe Africa', await vis('#play') && (await p.getAttribute('#map', 'aria-label')).includes('Africa'));
  await home();
  await p.waitForFunction(() => document.querySelector('#av-globe.live'), null, { timeout: 8000 }).catch(() => {});
  await p.locator('.av-g-land[data-k="E"]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('glob: continentul se deschide din tastatură', await vis('#av-gpanel') && (await p.textContent('#av-gp-t')) === 'Europa');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('glob: Esc închide panoul', !(await vis('#av-gpanel')));

  // ---------- mini-expediția ----------
  let flags = 0;
  for (let i = 0; i < 5; i++) {
    if (await vis('#hq-flag')) flags++;
    await p.locator('#hq-opts .opt').first().click(); await p.waitForTimeout(80);
    if (i === 0) ok('quiz: progresul marchează răspunsul', await p.locator('#hq-prog li.ok, #hq-prog li.bad').count() === 1);
    await p.locator('#hq-next').click(); await p.waitForTimeout(80);
  }
  ok('quiz: după 5 întrebări apare rezultatul', await vis('#hq-end') && /^\d\/5$/.test(await p.textContent('#hq-end-n')));
  ok('quiz: 2 din 5 întrebări sunt cu steag', flags === 2, String(flags));
  await p.locator('#hq-again').click();
  ok('quiz: o nouă mini-expediție', await vis('#hq-stage') && (await p.textContent('#hq-score')) === '0/5');

  // ---------- Descoperă ----------
  const titles = new Set();
  for (let i = 0; i < 30; i++) { titles.add(await p.textContent('#dis-t')); await p.locator('#hf-next').click(); }
  ok('descoperă: ' + titles.size + ' descoperiri diferite, fiecare cu sursă', titles.size >= 25 && (await p.textContent('#dis-src')).startsWith('Sursa: '));
  await p.locator('#descopera').scrollIntoViewIfNeeded(); await p.waitForTimeout(1800);
  ok('descoperă: mini-harta cu reper', await p.locator('#dis-map svg .dis-pin').count() === 1);

  // ---------- legături directe noi ----------
  await home('?tara=FRA'); await p.waitForTimeout(1800);
  ok('?tara=FRA arată Franța pe harta lumii', (await p.textContent('#wm-name')) === 'Franța');
  await home('?cat=ro'); await p.waitForTimeout(400);
  ok('?cat=ro filtrează catalogul', await p.getAttribute('#game-filters [data-f="ro"]', 'aria-pressed') === 'true');
  await home('?joc=harta&zona=A'); await p.waitForTimeout(1200);
  ok('?joc=harta&zona=A pornește direct pe Asia', await vis('#play') && (await p.getAttribute('#map', 'aria-label')).includes('Asia'));
  await home('?joc=colectie');
  ok('?joc=colectie deschide pașaportul', await vis('#col'));

  // ---------- căutarea rapidă ----------
  await home();
  await p.keyboard.press('Control+k'); await p.waitForTimeout(200);
  ok('căutare: Ctrl+K deschide', await vis('.av-cmd[open]'));
  ok('căutare: sugestii fără text', await p.locator('.av-cmd-item').count() >= 6);
  await p.keyboard.type('cluj'); await p.waitForTimeout(150);
  ok('căutare: județul Cluj, cu reședința', (await p.textContent('.av-cmd-list')).includes('reședința Cluj-Napoca'));
  await p.fill('.av-cmd-in', 'braz'); await p.waitForTimeout(500);
  ok('căutare: țările (Brazilia)', (await p.locator('.av-cmd-item').first().textContent()).includes('Brazilia'));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp');
  ok('căutare: tastele săgeți mută selecția', await p.locator('.av-cmd-item[aria-selected="true"]').count() === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('căutare: Esc închide', !(await vis('.av-cmd[open]')));
  await p.keyboard.press('Control+k'); await p.fill('.av-cmd-in', 'zzqqxx'); await p.waitForTimeout(100);
  ok('căutare: niciun rezultat inventat', await p.locator('.av-cmd-item').count() === 0 && await vis('.av-cmd-empty'));
  await p.fill('.av-cmd-in', 'steaguri'); await p.waitForTimeout(100);
  await Promise.all([p.waitForURL(/joc=steaguri|\/$/), p.keyboard.press('Enter')]); await p.waitForTimeout(900);
  ok('căutare: Enter deschide jocul', await vis('#cont'));
  // toate adresele din căutare există
  const urls = await p.evaluate(() => [...new Set(HartopiaAV.searchData.map(x => x[3].split('#')[0]))]);
  const bad = [];
  for (const u of urls) { const r = await p.request.get(new URL(u, BASE).href); if (r.status() !== 200) bad.push(u + ' ' + r.status()); }
  ok('căutare: toate cele ' + urls.length + ' adrese răspund 200', bad.length === 0, bad.join(', '));
  const anchors = await p.evaluate(() => HartopiaAV.searchData.filter(x => x[3].includes('#')).map(x => x[3]));
  const g = fs.readFileSync(path.join(ROOT, 'ghiduri/regiunile-istorice-ale-romaniei/index.html'), 'utf8');
  ok('căutare: ancorele regiunilor istorice există', anchors.every(a => g.includes('id="' + a.split('#')[1] + '"')));

  // ---------- modul concentrare și cursorul geografic ----------
  await home('?joc=harta&zona=E'); await p.waitForTimeout(1500);
  const bb = await p.locator('#map').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(200);
  ok('cursor geografic: coordonate pe hartă', /\d+°\d\d′[NS] \d+°\d\d′[EV]/.test(await p.textContent('#mapbox .av-hud')));
  ok('cursor geografic: scara în km', /km/.test(await p.textContent('#mapbox .av-hud-sc')));
  await p.locator('#play [data-av-focus]').click(); await p.waitForTimeout(200);
  ok('concentrare: ascunde bara de sus', await p.evaluate(() => document.documentElement.classList.contains('av-focus')) && !(await vis('#topbar')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('concentrare: Esc revine', await vis('#topbar'));
  await p.locator('#play [data-av-focus]').click(); await p.locator('#back').click(); await p.waitForTimeout(300);
  ok('concentrare: se oprește la ieșirea din joc', !(await p.evaluate(() => document.documentElement.classList.contains('av-focus'))));
  await home();
  ok('cursor geografic: nu apare pe prima pagină fără hartă', await p.locator('.av-hud.on').count() === 0);

  // ---------- tema ----------
  await p.locator('#h-set').click(); await p.locator('[data-av-theme]').click();
  await home();
  ok('tema „hârtie” se păstrează la reîncărcare', await p.getAttribute('html', 'data-theme') === 'light');
  await p.evaluate(() => HartopiaAV.theme('dark')); await home();
  ok('tema implicită: atlasul de noapte', await p.getAttribute('html', 'data-theme') === null && await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sea').trim().toUpperCase()) === '#17120F');
  await ctx.close();

  // ---------- toate paginile ----------
  const pages = execSync('git ls-files "*.html"', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => f && f !== 'geoexpeditia-2.html');
  const miss = pages.filter(f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'); return !s.includes('atlas-viu.css') || !s.includes('atlas-viu.js'); });
  ok('toate cele ' + pages.length + ' pagini au sistemul de design', miss.length === 0, miss.join(', '));
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const m = await mob.newPage(); const merr = [], wide = [];
  m.on('pageerror', e => merr.push(e.message));
  await m.route(/googlesyndication|umami|supabase\.co|jsdelivr/, r => r.abort());
  for (const f of pages) {
    await m.goto(BASE + f.replace(/index\.html$/, ''), { waitUntil: 'load' }); await m.waitForTimeout(150);
    const w = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (w > 1) wide.push(f + ' +' + w);
  }
  ok('telefon: nicio pagină nu derulează orizontal', wide.length === 0, wide.join(', '));
  await m.goto(BASE + 'ghiduri/'); await m.locator('.av-bar [data-av-search]').tap(); await m.waitForTimeout(200);
  ok('telefon: butonul de căutare deschide căutarea', await m.locator('.av-cmd[open]').isVisible());
  await mob.close();
  ok('fără erori în pagini', errs.length + merr.length === 0, errs.concat(merr).join(' | '));
};
