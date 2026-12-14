// Atlasul Timpului: datele, axa temporală, fișa, evoluția, filtrele, comparația, modul România, quiz-ul.
module.exports = async (browser, base, ok) => {
  const errs = [];
  const block = p => p.route(/googlesyndication|jsdelivr/, r => r.abort());
  const p = await browser.newPage({ viewport: { width: 1400, height: 860 } });
  p.on('pageerror', e => errs.push('desktop: ' + e.message));
  await block(p);
  const go = async q => { await p.goto(base + 'atlasul-timpului/harta/' + (q || ''), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.ATLAS_APP && ATLAS_APP.atlas.momente && (ATLAS_APP.harta.map || ATLAS_APP.stare.mod !== 'exploreaza')); await p.waitForTimeout(600); };
  // aduce entitatea în stânga hărții (panoul lateral acoperă dreapta), apoi dă clic pe ea
  const click = async (h, id) => { const s = await p.evaluate(([h, id]) => { const m = ATLAS_APP[h].map, lp = m.countries[id].lp, v = m.vb; m.fly([lp[0] - v[2] * 0.3, lp[1] - v[3] / 2, v[2], v[3]], true); return 0; }, [h, id]); await click0(h, id); };
  const click0 = async (h, id) => { const s = await p.evaluate(([h, id]) => { const m = ATLAS_APP[h].map, c = m.countries[id], t = m.svg.getScreenCTM(); return [t.a * c.lp[0] + t.e, t.d * c.lp[1] + t.f]; }, [h, id]); await p.mouse.click(s[0], s[1]); await p.waitForTimeout(250); };

  // ---------- datele ----------
  await go('?an=1914');
  const d = await p.evaluate(async () => {
    const a = ATLAS_APP.atlas, out = { momente: a.momente.length, probleme: [] };
    const ix = a.index.nume;
    Object.keys(a.fise).filter(k => k[0] !== '_').forEach(k => { if (!a.fise[k].nume.some(n => ix[n])) out.probleme.push('fișă fără hartă: ' + k); });
    Object.keys(a.erori).forEach(y => { if (!a.momente.some(m => String(m.an) === y)) out.probleme.push('erori pentru un an fără hartă: ' + y); });
    for (const m of a.romania) { const r = await a.regiune(m.k); if (r[0].e.length < 3) out.probleme.push('moment România cu prea puține entități: ' + m.k); }
    // schimbările din quiz chiar se văd în date
    [['Czechoslovakia', 1914, 1920], ['Byzantine Empire', 1492, 1400], ['Germany', 1815, 1878], ['USSR', 1994, 1960], ['Western Roman Empire', 600, 400]].forEach(([n, fara, cu]) => { const ani = ix[n] || []; if (ani.indexOf(cu) === -1 || ani.indexOf(fara) !== -1) out.probleme.push('schimbare quiz neconfirmată: ' + n); });
    const z = await a.lume(2026); out.dis = z[0].dis.length;
    return out;
  });
  ok('atlas: 50 de hărți ale lumii (49 istorice + 2026)', d.momente === 50, d.momente);
  ok('atlas: fișe, erori, momentele României și quiz-ul se potrivesc cu datele', d.probleme.length === 0, d.probleme.join('; '));
  ok('atlas: 2026 are teritoriile disputate separat', d.dis > 10, d.dis);

  // ---------- un an fără hartă: arătăm cea mai apropiată și o spunem ----------
  await go('?an=1918');
  ok('anul 1918 afișează harta din 1920 și spune asta', (await p.locator('#at-an').textContent()) === '1918' && /1920/.test(await p.locator('#at-nota').textContent()) && /Nu desenăm granițe/.test(await p.locator('#at-nota').textContent()));
  await go('?an=1914');
  ok('erorile cunoscute ale hărții din 1914 sunt semnalate', await p.locator('#at-erori-btn').isVisible());
  await p.click('#at-next'); await p.waitForTimeout(700);
  ok('butonul „următor” trece la harta din 1920', (await p.evaluate(() => ATLAS_APP.stare.moment)) === 1920);

  // ---------- selecție, fișă, evoluție ----------
  await go('?an=1600');
  const ot = await p.evaluate(() => ATLAS_APP.harta.idDupaNume(['Ottoman Empire']));
  await click('harta', ot);
  ok('clic pe teritoriu: fișa Imperiului Otoman', /Imperiul Otoman/.test(await p.locator('#at-side h2').textContent()) && /Istanbul/.test(await p.locator('#at-side').textContent()));
  ok('teritoriul selectat e evidențiat și etichetat', await p.evaluate(id => ATLAS_APP.harta.map.countries[id].el.classList.contains('sel'), ot) && (await p.locator('#at-map text.hx-lab').count()) === 1);
  await p.click('text=Vezi evoluția acestei entități');
  const nEvo = await p.locator('#at-evo .at-chip').count();
  ok('evoluția Imperiului Otoman: multe hărți', nEvo >= 15, nEvo);
  await p.locator('#at-evo .at-chip', { hasText: /^1815$/ }).click(); await p.waitForTimeout(900);
  ok('evoluție: harta trece la 1815 și păstrează entitatea selectată', (await p.evaluate(() => ATLAS_APP.stare.moment)) === 1815 && /Imperiul Otoman/.test(await p.locator('#at-side h2').textContent()));

  // ---------- filtre ----------
  await p.locator('#at-filtre .at-chip', { hasText: /^Imperiu$/ }).click(); await p.waitForTimeout(200);
  const f = await p.evaluate(() => { const m = ATLAS_APP.harta.map; let dim = 0, imp = 0; for (const k in m.countries) { const e = m.countries[k].el; if (e.getAttribute('data-t') === 'imperiu' && !e.hasAttribute('data-dim')) imp++; if (e.hasAttribute('data-dim')) dim++; } return { dim, imp }; });
  ok('filtrul Imperii estompează restul', f.imp > 0 && f.dim > 10, JSON.stringify(f));

  // ---------- compară ----------
  await go('?mod=compara&a=1914&b=1920');
  await p.waitForFunction(() => ATLAS_APP.hb.map && ATLAS_APP.ha.map); await p.waitForTimeout(500);
  ok('compară: două hărți și lista schimbărilor', /Cehoslovacia/.test(await p.locator('#at-side').textContent()) && /Ce s-a întâmplat/.test(await p.locator('#at-side').textContent()));
  const box = await p.locator('#at-cmp').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 4 }); await p.mouse.up();
  ok('compară: separatorul se trage', /inset\(0px 0px 0px 2\d/.test(await p.evaluate(() => getComputedStyle(document.getElementById('at-cmp-b')).clipPath)));
  await p.evaluate(() => ATLAS_APP.ha.map.zoomBy(3));
  ok('compară: cele două hărți au aceeași vedere', await p.evaluate(() => ATLAS_APP.ha.map.vb.join() === ATLAS_APP.hb.map.vb.join()));

  // ---------- România ----------
  await go('?mod=romania&k=1940');
  const ro = await p.evaluate(() => Object.values(ATLAS_APP.harta.ents).map(e => ATLAS_APP.atlas.nume(e)));
  ok('România 1940: Regatul României și vecinii, din OpenHistoricalMap', ro.indexOf('Regatul României') !== -1 && ro.length >= 5, ro.join(', '));
  ok('România 1940: textul momentului', /Dictatul de la Viena/.test(await p.locator('#at-side').textContent()));
  await p.locator('#at-side .at-chip', { hasText: /^1858$/ }).click(); await p.waitForTimeout(900);
  ok('România: momentul 1858 arată Moldova și Țara Românească', await p.evaluate(() => ['Principality of Moldavia', 'Principality of Wallachia'].every(n => Object.values(ATLAS_APP.harta.ents).some(e => e.n === n))));
  const prv = await p.evaluate(() => ATLAS_APP.harta.idDupaNume(['Principality of Moldavia']));
  await click('harta', prv);
  ok('România: fișa unui principat are sursa OpenHistoricalMap și datele conturului', /openhistoricalmap\.org\/relation/.test(await p.locator('#at-side').innerHTML()) && /1856/.test(await p.locator('#at-side').textContent()));

  // ---------- quiz ----------
  for (const [niv, pct] of [[3, 3000], [0, 1000]]) {
  await go('?mod=quiz');
  await p.locator('[data-n="' + niv + '"]').click();
  const tipuri = new Set();
  for (let i = 0; i < 10; i++) {
    await p.waitForFunction(() => { const q = ATLAS_QUIZ._stare().Q; return q && !q.gata && document.getElementById('at-q-fb'); });
    const q = await p.evaluate(() => { const Q = ATLAS_QUIZ._stare().Q; return { ok: Q.ok, atinge: Q.atinge, tip: Q.tip }; });
    tipuri.add(q.tip);
    if (q.atinge) { const id = await p.evaluate(n => ATLAS_APP.harta.idDupaNume(n), q.atinge); await click('harta', id); }
    else await p.evaluate(t => [...document.querySelectorAll('.at-opt')].find(b => b.textContent === t).click(), q.ok);
    await p.click('#at-q-next');
  }
  ok('quiz ' + (niv ? 'expert' : 'începător') + ': 10 din 10, ' + pct + ' de puncte, tipuri: ' + [...tipuri].join(','), /10 din 10/.test(await p.locator('#at-side h2').textContent()) && new RegExp(pct + ' puncte').test(await p.locator('#at-side').textContent()) && tipuri.size >= (niv ? 5 : 3));
  }
  ok('quiz: recordul intră în progresul Hartopia', await p.evaluate(() => +localStorage.getItem('hm-best-atlas') === 3000));
  await p.close();

  // ---------- telefon ----------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mp = await ctx.newPage(); mp.on('pageerror', e => errs.push('mobil: ' + e.message)); await block(mp);
  await mp.goto(base + 'atlasul-timpului/harta/?an=1914'); await mp.waitForFunction(() => window.ATLAS_APP && ATLAS_APP.harta.map); await mp.waitForTimeout(500);
  const mb = await mp.locator('#at-map').boundingBox();
  ok('telefon: harta ocupă cel puțin jumătate din ecran', mb && mb.height > 844 * 0.45, mb && mb.height);
  ok('telefon: pagina nu se derulează lateral', await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const rid = await mp.evaluate(() => ATLAS_APP.harta.idDupaNume(['Russian Empire']));
  const rs = await mp.evaluate(id => { const m = ATLAS_APP.harta.map, c = m.countries[id], t = m.svg.getScreenCTM(); return [t.a * c.lp[0] + t.e, t.d * c.lp[1] + t.f]; }, rid);
  await mp.touchscreen.tap(rs[0], rs[1]); await mp.waitForTimeout(400);
  ok('telefon: atingerea deschide fișa', /Imperiul Rus/.test(await mp.locator('#at-side').textContent()));
  await ctx.close();

  // ---------- prezentarea și prima pagină ----------
  const pp = await browser.newPage(); pp.on('pageerror', e => errs.push('prezentare: ' + e.message)); await block(pp);
  await pp.goto(base + 'atlasul-timpului/'); await pp.waitForTimeout(1200);
  ok('prezentare: titlul, harta istorică din fundal și butonul de pornire', /ATLASUL TIMPULUI/.test(await pp.locator('h1').textContent()) && (await pp.locator('#at-hero-map svg.hx-svg').count()) >= 1 && (await pp.locator('a.at-cta').getAttribute('href')) === '/atlasul-timpului/harta/');
  await pp.goto(base); await pp.waitForTimeout(500);
  ok('prima pagină Hartopia duce la Atlasul Timpului', (await pp.locator('#atlas a.hp-atlas').getAttribute('href')) === 'atlasul-timpului/');
  await pp.close();
  ok('atlas: fără erori JavaScript', errs.length === 0, errs.join(' | '));
};
