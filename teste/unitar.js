// Teste pentru logica cu risc: potrivirea răspunsurilor, unirea progresului, deconectarea, datele despre țări, ziua.
module.exports = async (browser, base, ok) => {
  const ctx = await browser.newContext();
  const errs = [];

  // ---------- GeoExpediția: potrivirea răspunsurilor ----------
  const geo = await ctx.newPage();
  geo.on('pageerror', e => errs.push('geo: ' + e.message));
  await geo.goto(base + 'geoexpeditia.html', { waitUntil: 'domcontentloaded' });
  const m = (rows, text) => geo.evaluate(([rows, text]) => { const r = match({ rows }, text); return r ? r[0] : null; }, [rows, text]);
  ok('răspuns exact', await m([['Germania', 10], ['Franța', 10]], 'Germania') === 'Germania');
  ok('fără diacritice și litere mici', await m([['Franța', 10], ['România', 10]], 'romania') === 'România');
  ok('spații în plus', await m([['Republica Moldova', 30, 'Moldova']], '  republica   moldova ') === 'Republica Moldova');
  ok('alias', await m([['Țările de Jos', 30, 'Olanda']], 'Olanda') === 'Țările de Jos');
  ok('greșeală mică de tastare acceptată', await m([['Germania', 10]], 'Germnia') === 'Germania');
  for (const [rows, typed] of [[['Australia', 'Japonia'], 'Austria'], [['Slovenia', 'Croația'], 'Slovacia'], [['Slovacia', 'Ungaria'], 'Slovenia'], [['Gambia', 'Mali'], 'Zambia'], [['Islanda', 'Norvegia'], 'Irlanda'], [['Australia'], 'Austria']]) {
    ok(`„${typed}” NU e acceptat ca ${rows[0]}`, await m(rows.map(n => [n, 10]), typed) === null);
  }
  ok('răspuns greșit respins', await m([['Germania', 10]], 'Brazilia') === null);
  ok('text gol respins', await m([['Germania', 10]], '   ') === null);
  ok('răspuns ambiguu respins', await m([['Guineea', 10], ['Guineea-Bissau', 20]], 'Guineea Bisau') !== 'Guineea');

  // ---------- GeoExpediția: datele și ziua ----------
  ok('GeoExpediția folosește tari.js (186 de țări fără ambiguitate de continent)', await geo.evaluate(() => geoData.length === 186 && geoData.every(r => r.length === 5)));
  ok('suprafețele corectate ajung în GeoExpediția', await geo.evaluate(() => geoData.find(r => r[0] === 'SUA')[3] === 9833517));
  ok('provocarea zilei are 7 întrebări diferite', await geo.evaluate(() => { const q = dailyQuestions(); return q.length === 7 && new Set(q.map(x => x.q)).size === 7; }));
  ok('ziua GeoExpediției = data din România', await geo.evaluate(() => day === new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(new Date())));

  // ziua la 00:30 ora României (22:30 UTC): trebuie să fie deja ziua nouă
  const late = await browser.newContext();
  const lp = await late.newPage();
  await lp.clock.install({ time: new Date('2026-12-12T22:30:00Z') });
  await lp.goto(base + 'geoexpeditia.html', { waitUntil: 'domcontentloaded' });
  ok('00:30 în România = ziua nouă la GeoExpediția', await lp.evaluate(() => day) === '2026-12-13');
  await lp.goto(base, { waitUntil: 'domcontentloaded' }); await lp.waitForTimeout(300);
  ok('00:30 în România: prima pagină citește aceeași zi', await lp.evaluate(() => {
    localStorage.setItem('hm-geo-daily-v1:2026-12-13', JSON.stringify({ status: 'done', total: 420 }));
    return true;
  }));
  await lp.reload({ waitUntil: 'domcontentloaded' }); await lp.waitForTimeout(500);
  ok('prima pagină afișează scorul zilei noi', /420/.test(await lp.locator('#hm-status').textContent()));
  await late.close();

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
