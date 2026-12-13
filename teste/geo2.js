// GeoExpediția: verificarea răspunsurilor, datele, ziua, cronometrul, modurile de joc, istoricul, pagina veche.
module.exports = async (browser, base, ok) => {
  const URL = base + 'geoexpeditia.html';
  const errs = [];
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });

  // ---------- verificarea răspunsurilor ----------
  const chk = (id, text, found) => p.evaluate(([id, text, found]) => { const q = GEO2_INTREBARI.find(x => x.id === id); return GEO2_MOTOR.check(q, text, found || []); }, [id, text, found]);
  let r = await chk('ue-membri', 'România'); ok('răspuns corect acceptat', r.s === 'ok' && r.pts === 10);
  r = await chk('ue-membri', 'romania'); ok('fără diacritice', r.s === 'ok' && r.name === 'România');
  r = await chk('ue-membri', '  ROMÂNIA  '); ok('litere mari și spații în plus', r.s === 'ok');
  r = await chk('ue-membri', 'Olanda'); ok('alias acceptat (Olanda → Țările de Jos)', r.s === 'ok' && r.name === 'Țările de Jos');
  r = await chk('ue-membri', 'Republica Cehă'); ok('denumire oficială acceptată (Republica Cehă → Cehia)', r.s === 'ok' && r.name === 'Cehia');
  r = await chk('ue-membri', 'Elveția'); ok('țară reală, dar nu din UE: respinsă', r.s === 'nu');
  r = await chk('ue-membri', 'Slovenia'); ok('Slovenia acceptată ca Slovenia', r.s === 'ok' && r.name === 'Slovenia');
  r = await chk('tari-asia', 'Austria'); ok('„Austria” respinsă la țări din Asia (fără potrivire aproximativă)', r.s === 'nu');
  r = await chk('ue-membri', 'Romanya'); ok('greșeală de tastare: respinsă, nu ghicită', r.s === 'nu');
  const ol = await chk('ue-membri', 'Olanda');
  r = await chk('ue-membri', 'Țările de Jos', [ol.i]); ok('același răspuns printr-un alt alias: nu se punctează de două ori', r.s === 'dublu');
  r = await chk('ue-membri', '   '); ok('text gol ignorat', r.s === 'gol');
  r = await chk('mari-europa', 'neagra'); ok('mări fără „Marea” (neagra → Marea Neagră)', r.s === 'ok' && r.name === 'Marea Neagră');
  r = await chk('munti-romania', 'Munții Făgăraș'); ok('munți cu „Munții” în față', r.s === 'ok' && r.name === 'Făgăraș');
  r = await chk('rauri-europa', 'Dunare'); ok('alias fără articol (Dunare → Dunărea)', r.s === 'ok' && r.name === 'Dunărea');
  ok('punctajele: 10 / 20 / 40 / 70 / 100', JSON.stringify(await p.evaluate(() => GEO2_PUNCTE)) === '[0,10,20,40,70,100]');

  // ---------- datele ----------
  const data = await p.evaluate(() => GEO2_INTREBARI.map(q => ({ id: q.id, n: q.ans.length, tiers: q.ans.every(a => a[1] >= 1 && a[1] <= 5), dup: (() => { const seen = {}; for (const a of q.ans) for (const n of [a[0], ...a.slice(2)]) { const k = GEO2_MOTOR.norm(n); if (seen[k] && seen[k] !== a[0]) return n; seen[k] = a[0]; } return null; })() })));
  ok('fiecare întrebare are cel puțin 15 răspunsuri', data.every(d => d.n >= 15), data.filter(d => d.n < 15).map(d => d.id).join(','));
  ok('trepte de raritate valide (1–5)', data.every(d => d.tiers));
  ok('niciun alias folosit de două răspunsuri ale aceleiași întrebări', data.every(d => !d.dup), data.filter(d => d.dup).map(d => d.id + ':' + d.dup).join(','));
  ok('ID-uri unice', new Set(data.map(d => d.id)).size === data.length);

  // ---------- expediția zilei: deterministă ----------
  const z = await p.evaluate(() => [GEO2_ZI('2026-12-12').map(q => q.id), GEO2_ZI('2026-12-12').map(q => q.id), GEO2_ZI('2026-12-13').map(q => q.id), new Set(GEO2_ZI('2026-12-12').map(q => q.cat)).size]);
  ok('aceeași zi → aceleași 7 întrebări', z[0].join() === z[1].join() && z[0].length === 7);
  ok('7 întrebări diferite', new Set(z[0]).size === 7);
  ok('zile diferite → altă expediție', z[0].join() !== z[2].join());
  ok('7 categorii diferite într-o expediție', z[3] === 7);

  // ---------- fusul orar: 00:30 în România = ziua nouă ----------
  const late = await browser.newContext(); const lp = await late.newPage();
  await lp.clock.install({ time: new Date('2026-12-12T22:30:00Z') });
  await lp.goto(URL, { waitUntil: 'domcontentloaded' });
  ok('la 00:30 ora României data afișată e ziua nouă', /13 decembrie/.test(await lp.textContent('#g2-date')));
  await late.close();

  // ---------- jocul: o etapă ----------
  const ready = () => p.waitForFunction(() => !document.getElementById('g2-input').disabled, null, { timeout: 8000 });
  const answers = () => p.evaluate(() => GEO2_INTREBARI.find(x => x.q === document.getElementById('g2-q').textContent).ans.map(a => a[0]));
  const send = async t => { await p.fill('#g2-input', t); await p.press('#g2-input', 'Enter'); };
  await p.click('#g2-play-free'); await ready();
  const a = await answers();
  await send(a[0]); await send(a[1]); await send(a[0]); await send('Atlantida');
  ok('2 răspunsuri corecte → 2 etichete (dublura și greșeala nu apar)', await p.locator('#g2-chips li').count() === 2);
  ok('scorul se actualizează', +(await p.textContent('#g2-score')).replace(/\D/g, '') > 0);
  ok('câmpul rămâne activ și golit după un răspuns corect', await p.evaluate(() => !document.getElementById('g2-input').disabled));
  // timpul expiră: răspunsurile de după nu se mai punctează
  await p.evaluate(() => { const d = Date.now; Date.now = () => d() + 31000; window.__restore = () => { Date.now = d; }; });
  await send(a[2]);
  ok('după expirarea timpului: răspunsul NU e acceptat', await p.locator('#g2-chips li').count() === 2);
  ok('după expirarea timpului: câmpul se închide', await p.evaluate(() => document.getElementById('g2-input').disabled));
  await p.evaluate(() => window.__restore());
  ok('apare rezumatul etapei', await p.isVisible('#g2-overlay #g2-ov-next'));

  // restul etapelor, până la final
  const finishRounds = async (from) => {
    for (let i = from; i < 7; i++) {
      if (i > from) { await ready(); const x = await answers(); await send(x[0]); await p.evaluate(() => { const d = Date.now; Date.now = () => d() + 31000; setTimeout(() => { Date.now = d; }, 400); }); }
      await p.waitForSelector('#g2-overlay:not([hidden]) #g2-ov-next:not([hidden])', { timeout: 6000 });
      await p.click('#g2-ov-next');
    }
    await p.waitForSelector('#v-end:not([hidden])');
  };
  await finishRounds(0);
  ok('după 7 etape: ecranul final', await p.isVisible('#v-end'));
  ok('ecranul final are 7 carduri de etapă', await p.locator('#g2-journal > li').count() === 7);
  await p.waitForTimeout(1300);
  ok('totalul final = suma etapelor', +(await p.textContent('#g2-total')).replace(/\D/g, '') === (await p.evaluate(() => [...document.querySelectorAll('.g2-jpts')].reduce((s, e) => s + +e.textContent.replace(/\D/g, ''), 0))));

  // ---------- expediția zilei: o singură încercare ----------
  await p.click('[data-home] >> nth=0').catch(() => {});
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.click('#g2-play-daily'); await ready();
  ok('expediția zilei pornește', await p.textContent('#g2-modechip') === 'Expediția zilei');
  await p.goto(URL, { waitUntil: 'domcontentloaded' });   // reîncărcare în mijlocul expediției
  ok('după reîncărcare: încercarea de azi e consumată', /început/.test(await p.textContent('#g2-daily-status')));
  await p.click('#g2-play-daily');
  ok('a doua apăsare arată rezultatul, nu o expediție nouă', await p.isVisible('#v-end'));

  // ---------- duel (adversar simulat) ----------
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.click('#g2-play-duel');
  ok('camera de duel are cod de 5 caractere', /^[A-Z0-9]{5}$/.test(await p.textContent('#g2-code')));
  await p.click('#g2-duel-demo'); await ready();
  ok('în duel apare bara adversarului', await p.isVisible('#g2-opp'));
  await p.evaluate(() => { const d = Date.now; Date.now = () => d() + 31000; setTimeout(() => { Date.now = d; }, 400); });
  await finishRounds(0);
  ok('finalul duelului compară scorurile', /–/.test(await p.textContent('#g2-duelres')));
  await ctx.close();

  // ---------- telefon ----------
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  m.on('pageerror', e => errs.push('telefon: ' + e.message));
  await m.goto(URL, { waitUntil: 'domcontentloaded' }); await m.waitForTimeout(400);
  ok('telefon: fără derulare orizontală pe start', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await m.click('#g2-play-free'); await m.waitForFunction(() => !document.getElementById('g2-input').disabled, null, { timeout: 8000 });
  ok('telefon: fără derulare orizontală în joc', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok('telefon: câmpul de răspuns e vizibil, jos', await m.evaluate(() => { const r = document.getElementById('g2-form').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > innerHeight / 2; }));
  ok('telefon: textul din câmp are minimum 16px (fără zoom automat pe iPhone)', await m.evaluate(() => parseFloat(getComputedStyle(document.getElementById('g2-input')).fontSize) >= 16));
  await m.close();

  // ---------- pe site: fără date demonstrative, istoric real, adresa veche redirecționează ----------
  const h = await browser.newPage();
  await h.goto(URL, { waitUntil: 'domcontentloaded' });
  ok('fără clasament demonstrativ', await h.locator('text=Exploratoarea').count() === 0);
  ok('istoric gol: mesaj de început', /Încă nu ai jucat/.test(await h.textContent('#g2-hist-home')));
  ok('pagina are text explicativ pentru Google (secțiunea Despre)', (await h.textContent('.g2-info')).split(/\s+/).length > 250);
  ok('pagina se poate indexa și are canonical', await h.evaluate(() => !document.querySelector('meta[name=robots]') && document.querySelector('link[rel=canonical]').href === 'https://hartopia.ro/geoexpeditia.html'));
  await h.click('#g2-play-free'); await h.waitForFunction(() => !document.getElementById('g2-input').disabled, null, { timeout: 8000 });
  for (let i = 0; i < 7; i++) {
    if (i > 0) await h.waitForFunction(() => !document.getElementById('g2-input').disabled, null, { timeout: 8000 });
    await h.evaluate(() => { const d = Date.now; Date.now = () => d() + 31000; setTimeout(() => { Date.now = d; }, 400); });
    await h.waitForSelector('#g2-overlay:not([hidden]) #g2-ov-next:not([hidden])', { timeout: 6000 }); await h.click('#g2-ov-next');
  }
  await h.waitForSelector('#v-end:not([hidden])');
  ok('după o expediție apare în istoric', await h.locator('#g2-hist-end li').count() === 1 && /Expediție liberă/.test(await h.textContent('#g2-hist-end')));
  await h.goto(base + 'geoexpeditia-2.html', { waitUntil: 'load' }); await h.waitForTimeout(500);
  ok('adresa veche geoexpeditia-2.html duce la geoexpeditia.html', /\/geoexpeditia\.html$/.test(h.url()));
  await h.close();

  ok('fără erori JavaScript', errs.length === 0, errs.join(' | '));
};
