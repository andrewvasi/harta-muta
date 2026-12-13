// Teste pentru logica cu risc: potrivirea răspunsurilor, unirea progresului, deconectarea, datele despre țări, ziua.
module.exports = async (browser, base, ok) => {
  const ctx = await browser.newContext();
  const errs = [];

  // ---------- prima pagină citește rezultatul zilei din GeoExpediția (ora României) ----------
  const late = await browser.newContext();
  const lp = await late.newPage();
  await lp.clock.install({ time: new Date('2026-12-12T22:30:00Z') });   // 00:30 în România: deja ziua nouă
  await lp.goto(base, { waitUntil: 'domcontentloaded' }); await lp.waitForTimeout(300);
  await lp.evaluate(() => localStorage.setItem('hm-geo2-zi:2026-12-13', JSON.stringify({ status: 'done', total: 1420 })));
  await lp.reload({ waitUntil: 'domcontentloaded' }); await lp.waitForTimeout(500);
  ok('00:30 în România: prima pagină afișează scorul zilei noi', /1\.420/.test(await lp.locator('#hm-status').textContent()), await lp.locator('#hm-status').textContent());
  await late.close();

  const geo = await ctx.newPage();
  await geo.goto(base, { waitUntil: 'domcontentloaded' });   // tari.js e folosit de prima pagină
  // ---------- tari.js ----------
  const t = await geo.evaluate(() => window.HM_TARI);
  ok('tari.js: 194 de țări', t.length === 194);
  ok('tari.js: nume unice', new Set(t.map(r => r[0])).size === 194);
  ok('tari.js: coduri ISO unice', new Set(t.map(r => r[6])).size === 194);
  ok('tari.js: continente valide', t.every(r => 'EAFNSO'.includes(r[2])));

  // ---------- cont.js: unirea progresului ----------
  const home = await ctx.newPage();
  home.on('pageerror', e => errs.push('index: ' + e.message));
  await home.goto(base, { waitUntil: 'domcontentloaded' });
  const merged = await home.evaluate(() => window.HM_CONT.merge(
    { xp: 120, badges: ['first', 's3'], bests: { capitale: 8, steaguri: 5 }, streak: { last: '2026-12-10', n: 4 }, extras: { geoBest: 300, geoDays: { last: '2026-12-11', n: 2 } } },
    { xp: 90, badges: ['first', 'daily'], bests: { capitale: 6, vecini: 9 }, streak: { last: '2026-12-11', n: 1 }, extras: { geoBest: 410, geoDays: { last: '2026-12-09', n: 5 } } }));
  ok('merge: XP-ul cel mai mare', merged.xp === 120);
  ok('merge: insignele se adună, fără dubluri', merged.badges.length === 3 && ['first', 's3', 'daily'].every(b => merged.badges.includes(b)));
  ok('merge: recordul maxim pe fiecare joc', merged.bests.capitale === 8 && merged.bests.steaguri === 5 && merged.bests.vecini === 9);
  ok('merge: seria cea mai recentă', merged.streak.last === '2026-12-11');
  ok('merge: recordul GeoExpediției maxim', merged.extras.geoBest === 410);
  ok('merge: nu pierde nimic cu un profil gol', (await home.evaluate(() => window.HM_CONT.merge({ xp: 50, badges: ['first'], bests: { capitale: 7 }, streak: {}, extras: {} }, { xp: 0, badges: [], bests: {}, streak: {}, extras: {} }))).xp === 50);
  await ctx.close();

  // ---------- cont.js: deconectarea nu șterge progresul nesalvat ----------
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.addInitScript(() => {
    // Supabase simulat: doar ce folosește cont.js la încărcare și la ieșire
    window.supabase = { createClient: () => ({
      auth: { onAuthStateChange: fn => { window.__auth = fn; }, signOut: () => { window.__auth('SIGNED_OUT', null); return Promise.resolve({}); } },
      from: () => ({ update: () => ({ eq: () => Promise.resolve({}) }) })
    }) };
  });
  await p2.goto(base, { waitUntil: 'domcontentloaded' });
  await p2.evaluate(() => window.HM_CONT.load());
  await p2.evaluate(() => { localStorage.setItem('hm-xp', '777'); localStorage.setItem('hm-badges', '["first"]'); window.__auth('SIGNED_OUT', null); });
  ok('deconectare involuntară: progresul rămâne', await p2.evaluate(() => localStorage.getItem('hm-xp')) === '777');
  await p2.evaluate(() => window.HM_CONT.signOut());
  ok('ieșire cerută de utilizator: progresul local e șters', await p2.evaluate(() => localStorage.getItem('hm-xp')) === null);
  await c2.close();

  ok('fără erori JavaScript', errs.length === 0, errs.join(' | '));
};
