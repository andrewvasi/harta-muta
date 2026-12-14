// Hidrografia Europei: datele, harta și cele trei jocuri (fluvii, lacuri, mări).
module.exports = async (browser, base, ok) => {
  const JOCURI = [['fluvii', 'fluviile-europei'], ['lacuri', 'lacurile-europei'], ['mari', 'marile-europei']];
  const errs = [];
  const block = p => p.route(/googlesyndication|jsdelivr/, r => r.abort());
  async function open(p, slug, q) { await p.goto(base + 'jocuri/' + slug + '/' + (q || ''), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.HIDRO_JOC); }
  async function center(p, x, y, w) {
    await p.evaluate(([x, y, w]) => {
      const el = document.getElementById('hx-map'), r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'center' });
      const m = HIDRO_JOC.map(), a = m.aspect(); m.fly([x - w / 2, y - w * a / 2, w, w * a], true);
    }, [x, y, w]);
  }
  async function screen(p, x, y) { return p.evaluate(([x, y]) => { const c = HIDRO_JOC.map().svg.getScreenCTM(); return [c.a * x + c.e, c.d * y + c.f]; }, [x, y]); }
  async function tapMap(p, x, y, touch) { const s = await screen(p, x, y); if (touch) await p.touchscreen.tap(s[0], s[1]); else await p.mouse.click(s[0], s[1]); await p.waitForTimeout(120); }
  // un punct sigur pe formă: centrul etichetei la suprafețe, mijlocul celei mai lungi bucăți la fluvii
  const pointOf = (p, id) => p.evaluate(id => { const m = HIDRO_JOC.map(), s = m.shapes[id]; if (m.kind === 'area') return s.lp; const r = s.rs.reduce((a, b) => b.length > a.length ? b : a); return r[Math.floor(r.length / 2)]; }, id);
  const cpoint = (p, k) => p.evaluate(k => HIDRO_JOC.map().countries[k].lp, k);
  async function answerRight(p, touch) {
    const Q = await p.evaluate(() => { const Q = HIDRO_JOC.state().Q; return { tip: Q.tip, a: Q.ans, n: Q.item.n }; });
    const t = Q.a.type;
    if (t === 'shape') { const pt = await pointOf(p, Q.a.id); await center(p, pt[0], pt[1], 120); await tapMap(p, pt[0], pt[1], touch); }
    else if (t === 'choice') await p.locator('#hx-ans .hx-opt').nth(Q.a.ok).click();
    else if (t === 'text') { await p.fill('#hx-inp', Q.n.replace(/ \(.*\)/, '')); await p.press('#hx-inp', 'Enter'); }
    else if (t === 'country1') { const pt = await cpoint(p, Q.a.ok[0]); await center(p, pt[0], pt[1], 150); await tapMap(p, pt[0], pt[1], touch); }
    else if (t === 'countries') { for (const k of Q.a.req) { const pt = await cpoint(p, k); await center(p, pt[0], pt[1], 150); await tapMap(p, pt[0], pt[1], touch); } await p.click('#hx-check'); }
    await p.waitForTimeout(120);
    return Q;
  }

  // ---------- datele: fiecare element din fapte.js are geometrie, țările există pe hartă ----------
  const p = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  p.on('pageerror', e => errs.push('desktop: ' + e.message));
  await block(p);
  await open(p, 'fluviile-europei');
  const data = await p.evaluate(async () => {
    const F = window.HIDRO_FAPTE, get = f => fetch('/hidro/' + f).then(r => r.json());
    const base = await get('harta-europa.json'), out = { cnt: base.tari.length, probleme: [] };
    const C = {}; base.tari.forEach(c => { C[c.id] = 1; });
    for (const [k, f] of [['fluvii', 'fluvii.json'], ['lacuri', 'lacuri.json'], ['mari', 'mari.json']]) {
      const g = await get(f), by = {}; g.forme.forEach(s => { by[s.id] = s; });
      out[k] = F[k].length;
      const ids = F[k].map(x => x.id); if (new Set(ids).size !== ids.length) out.probleme.push(k + ': id-uri duble');
      F[k].forEach(x => {
        const s = by[x.id];
        if (!s || !s.p1.length || !s.p0.length || !s.lp) out.probleme.push(k + ' fără geometrie: ' + x.id);
        (x.tari || x.riverane).forEach(c => { if (!C[c] && ['MCO', 'MLT', 'LIE', 'IMN', 'FRO'].indexOf(c) === -1) out.probleme.push(k + ' ' + x.id + ': țară lipsă pe hartă ' + c); });
        if (k === 'fluvii' && !F.VARSARE[x.mare]) out.probleme.push('vărsare necunoscută: ' + x.id);
        if (!x.info || !x.n) out.probleme.push('fără text: ' + x.id);
      });
    }
    return out;
  });
  ok('hidro: date pentru 24 de fluvii, 22 de lacuri, 17 mări', data.fluvii === 24 && data.lacuri === 22 && data.mari === 17, JSON.stringify(data));
  ok('hidro: fiecare element are geometrie reală și țări existente', data.probleme.length === 0, data.probleme.join('; '));
  ok('hidro: harta de bază are țările Europei', data.cnt > 60, data.cnt);
  ok('hidro: Dunărea e o linie cu sute de puncte, nu un marker', await p.evaluate(() => fetch('/hidro/fluvii.json').then(r => r.json()).then(d => { const s = d.forme.find(x => x.id === 'dunarea'); return s.p1.reduce((a, r) => a + r.length / 2, 0) > 150; })));

  // ---------- fiecare joc: toate tipurile de întrebări, cu atingeri reale pe hartă ----------
  for (const [joc, slug] of JOCURI) {
    await open(p, slug);
    await p.evaluate(() => localStorage.clear());
    await p.reload(); await p.waitForFunction(() => window.HIDRO_JOC);
    ok(joc + ': ecranul de start are 5 moduri și 3 niveluri', (await p.locator('#hx-s-mod .hx-mode').count()) === 5 && (await p.locator('#hx-s-niv button').count()) === 3);
    await p.locator('#hx-s-niv button').nth(2).click();   // Avansat: toate tipurile
    await p.locator('#hx-s-n button').nth(0).click();
    await p.click('#hx-go'); await p.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q);
    await p.waitForTimeout(300);
    ok(joc + ': harta s-a încărcat', await p.locator('#hx-map.loaded svg.hx-svg').count() === 1);
    const tipuri = {}; let bune = 0;
    for (let i = 0; i < 10; i++) {
      const Q = await answerRight(p, false);
      const last = await p.evaluate(() => { const S = HIDRO_JOC.state(); return S.answered && S.log[S.log.length - 1].ok; });
      tipuri[Q.tip] = 1; if (last) bune++; else console.log('    greșit:', joc, Q.tip, await p.locator('#hx-fb-m').textContent());
      await p.click('#hx-next'); await p.waitForTimeout(80);
    }
    ok(joc + ': 10 din 10 corecte prin atingeri pe hartă', bune === 10, bune);
    ok(joc + ': au apărut toate tipurile de întrebări', Object.keys(tipuri).length === 5, Object.keys(tipuri).join(','));
    ok(joc + ': rezultatul final 100%', (await p.locator('#hx-r-pct').textContent()) === '100%');
    ok(joc + ': rezultatele au categorii', (await p.locator('#hx-r-cats li').count()) >= 4);
    ok(joc + ': recordul și XP-ul se salvează în progresul Hartopia', await p.evaluate(j => +localStorage.getItem('hm-best-' + j) > 0 && +localStorage.getItem('hm-xp') > 0 && JSON.parse(localStorage.getItem('hm-badges')).indexOf('p-' + j) !== -1, joc));
  }

  // ---------- răspuns greșit pe hartă: forma corectă verde, cea atinsă roșie, ambele cu nume ----------
  await open(p, 'fluviile-europei');
  await p.locator('#hx-s-niv button').nth(0).click();
  await p.locator('#hx-s-mod .hx-mode').nth(1).click();   // Găsește fluviul
  await p.click('#hx-go'); await p.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q); await p.waitForTimeout(300);
  const tgt = await p.evaluate(() => HIDRO_JOC.state().Q.ans.id), wrongId = tgt === 'volga' ? 'tamisa' : 'volga';
  ok('înainte de răspuns nu apare niciun nume pe hartă', (await p.locator('#hx-map text').count()) === 0);
  // evidențiere discretă la trecerea mouse-ului, fără nume
  const wp = await pointOf(p, wrongId); await center(p, wp[0], wp[1], 140);
  const ws = await screen(p, wp[0], wp[1]); await p.mouse.move(ws[0], ws[1]); await p.waitForTimeout(100);
  ok('hover evidențiază cursul, fără să-i dezvăluie numele', await p.evaluate(id => HIDRO_JOC.map().shapes[id].g.classList.contains('hov'), wrongId) && (await p.locator('#hx-map text').count()) === 0);
  await tapMap(p, wp[0], wp[1]);
  ok('răspuns greșit: forma atinsă roșie, cea corectă verde', await p.evaluate(([a, b]) => { const m = HIDRO_JOC.map(); return m.shapes[a].g.classList.contains('bad') && m.shapes[b].g.classList.contains('ok'); }, [wrongId, tgt]));
  ok('răspuns greșit: ambele forme primesc nume', (await p.locator('#hx-map text.hx-lab').count()) === 2);
  ok('răspuns greșit: seria revine la 0', (await p.locator('#hx-streak').textContent()) === '0');

  // ---------- două forme apropiate (Main se varsă în Rin): nu ghicim, mărim harta ----------
  await open(p, 'fluviile-europei');
  await p.locator('#hx-s-niv button').nth(2).click(); await p.locator('#hx-s-mod .hx-mode').nth(1).click();
  await p.click('#hx-go'); await p.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q); await p.waitForTimeout(300);
  const conf = await p.evaluate(() => {   // capătul Mainului cel mai apropiat de Rin
    const m = HIDRO_JOC.map(), G = HidroHarta.geom, main = m.shapes.main.rs, rin = m.shapes.rin.rs;
    let best = null; main.forEach(r => [r[0], r[r.length - 1]].forEach(pt => { const d = G.lineDist(pt[0], pt[1], rin, false); if (!best || d < best.d) best = { d, pt }; }));
    return best.pt;
  });
  await p.evaluate(() => { const m = HIDRO_JOC.map(); m.fly(m.home.slice(), true); document.getElementById('hx-map').scrollIntoView({ block: 'center' }); });
  const w0 = await p.evaluate(() => HIDRO_JOC.map().vb[2]);
  await tapMap(p, conf[0], conf[1]);
  const after = await p.evaluate(() => ({ w: HIDRO_JOC.map().vb[2], ans: HIDRO_JOC.state().answered, msg: HIDRO_JOC.map().msg.textContent }));
  ok('zonă comună Rin–Main: harta se mărește și cere o nouă atingere', !after.ans && after.w < w0 && /mai multe forme/.test(after.msg), JSON.stringify(after));

  // ---------- țările riverane: o țară lipsă și una în plus sunt arătate ----------
  await open(p, 'marile-europei');
  await p.locator('#hx-s-niv button').nth(1).click(); await p.locator('#hx-s-mod .hx-mode').nth(4).click();
  await p.click('#hx-go'); await p.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q); await p.waitForTimeout(300);
  const rq = await p.evaluate(() => HIDRO_JOC.state().Q.ans.req);
  for (const k of rq.slice(1)) { const pt = await cpoint(p, k); await center(p, pt[0], pt[1], 150); await tapMap(p, pt[0], pt[1]); }
  const extra = rq.indexOf('CHE') === -1 ? 'CHE' : 'AUT';
  { const pt = await cpoint(p, extra); await center(p, pt[0], pt[1], 150); await tapMap(p, pt[0], pt[1]); }
  await p.click('#hx-check'); await p.waitForTimeout(150);
  const fbm = await p.locator('#hx-fb-m').textContent();
  ok('riverane: lipsa și țara greșită sunt explicate', /Lipsesc/.test(fbm) && /Nu sunt corecte/.test(fbm), fbm);
  ok('riverane: țara lipsă e marcată pe hartă', await p.evaluate(k => HIDRO_JOC.map().countries[k].el.classList.contains('miss'), rq[0]));

  // ---------- Bacalaureat: separat pe fiecare joc, 20 de întrebări, rezultate pe categorii ----------
  await open(p, 'lacurile-europei', '?mod=bac'); await p.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q);
  const bac = await p.evaluate(() => { const S = HIDRO_JOC.state(); return { n: S.n, cats: [...new Set(S.qs.map(q => q.cat))] }; });
  ok('Bacalaureat lacuri: 20 de întrebări din toate categoriile', bac.n === 20 && bac.cats.length >= 4, JSON.stringify(bac));

  // ---------- cronometrul: la expirare răspunsul e greșit ----------
  const tp = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  tp.on('pageerror', e => errs.push('timer: ' + e.message));
  await block(tp); await tp.clock.install();
  await open(tp, 'marile-europei');
  await tp.locator('#hx-s-niv button').nth(1).click();
  await tp.check('#hx-s-timp');
  await tp.click('#hx-go'); await tp.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q);
  ok('cronometrul apare la Mediu', await tp.locator('#hx-timer').isVisible());
  await tp.clock.fastForward(31000); await tp.waitForTimeout(100);
  ok('cronometru: după 30 s întrebarea e pierdută', /Timpul a expirat/.test(await tp.locator('#hx-fb-m').textContent()));
  await tp.close();

  // ---------- telefon: atingere pe suprafața unui lac ----------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const mp = await ctx.newPage(); mp.on('pageerror', e => errs.push('mobil: ' + e.message)); await block(mp);
  await open(mp, 'lacurile-europei');
  await mp.locator('#hx-s-niv button').nth(0).click(); await mp.locator('#hx-s-mod .hx-mode').nth(1).click();
  await mp.click('#hx-go'); await mp.waitForFunction(() => HIDRO_JOC.state() && HIDRO_JOC.state().Q); await mp.waitForTimeout(300);
  await answerRight(mp, true);
  ok('telefon: lacul se alege prin atingere', await mp.evaluate(() => { const S = HIDRO_JOC.state(); return S.answered && S.log[0].ok; }));
  const box = await mp.locator('#hx-map').boundingBox();
  ok('telefon: harta are cel puțin 40% din ecran', box && box.height >= 844 * 0.4, box && box.height);
  await ctx.close();

  // ---------- pagina categoriei ----------
  await p.goto(base + 'jocuri/hidrografia-europei/', { waitUntil: 'domcontentloaded' });
  ok('pagina Hidrografia Europei are cele trei jocuri', (await p.locator('a.hx-card').count()) === 3);
  await p.close();
  ok('hidro: fără erori JavaScript', errs.length === 0, errs.join(' | '));
};
