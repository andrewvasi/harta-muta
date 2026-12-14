// Navigarea prin jocuri: fiecare card, ecran și link direct funcționează (desktop și telefon).
module.exports = async (browser, BASE, okAll) => {
 for (const W of [1366, 390]) {
  const ok = (n, c, x) => okAll((W > 500 ? 'desktop: ' : 'telefon: ') + n, c, x);
  const ctx = await browser.newContext({ viewport: { width: W, height: 900 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const vis = s => p.locator(s).first().isVisible();
  const home = async () => { await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700); };
  await home();
  ok('home visible', await vis('#home'));
  const nTiles = await p.locator('#tiles > .tile').count(); ok('16 tiles rendered', nTiles === 16, String(nTiles));
  ok('filters rendered', await p.locator('#game-filters > *').count() === 5);
  await p.locator('#game-filters [data-f="ro"]').click();
  const visRo = await p.locator('#tiles > .tile:not([hidden])').count(); ok('filter România', visRo > 0 && visRo < 15, String(visRo));
  await p.locator('#game-filters [data-f="all"]').click();
  ok('home quiz has 4 options', await p.locator('#hq-opts .opt').count() === 4);
  await p.locator('#hq-opts .opt').first().click();
  ok('home quiz feedback', (await p.locator('#hq-fb').textContent()).length > 5);
  ok('mission status', (await p.locator('#hm-status').textContent()).length > 3);
  ok('fact text', (await p.locator('#hf-text').textContent()).length > 10);
  ok('stats row', await p.locator('#stats-row li').count() === 5);
  ok('hello text', (await p.locator('#hello').textContent()).length > 3);
  await p.locator('#hp-world').scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
  ok('world map paths', await p.locator('#wm-map path').count() > 100);
  await p.locator('#wm-rand').click(); await p.waitForTimeout(300);
  ok('surprise country', (await p.locator('#wm-name').textContent()) !== 'Alege o țară');
  // hero start → continent picker for capitale
  await p.evaluate(() => scrollTo(0, 0));
  await p.locator('#hero-start').click(); await p.waitForTimeout(400);
  ok('hero start opens zone picker', await vis('#cont'));
  await p.locator('#cont-tiles .tile').first().click(); await p.waitForTimeout(800);
  ok('capitale game starts', await vis('#play'));
  ok('play has options or map', (await p.locator('#opts .opt').count()) > 0 || await vis('#mapbox'));
  await p.locator('#back').click(); await p.waitForTimeout(400);
  ok('back to home', await vis('#home'));
  // tile direct start (judete is non-zoned)
  const keys = ['zilnic','duel','colectie','drum','capitale','judete','compara','continente','viata','steaguri','vecini','romania','harta','harta-judete','munti','hidro'];
  await p.locator('#tiles > .tile').nth(keys.indexOf('judete')).click(); await p.waitForTimeout(600);
  ok('judete tile starts game', await vis('#play'));
  await p.locator('#back').click(); await p.waitForTimeout(300);
  await p.locator('#tiles > .tile').nth(keys.indexOf('harta')).click(); await p.waitForTimeout(400);
  ok('harta tile opens continent picker', await vis('#cont'));
  await p.locator('#cont-back').click(); await p.waitForTimeout(300);
  await p.locator('#tiles > .tile').nth(keys.indexOf('colectie')).click(); await p.waitForTimeout(400);
  ok('passport opens', await vis('#col'));
  await p.locator('#col-back').click(); await p.waitForTimeout(300);
  await p.locator('#tiles > .tile').nth(keys.indexOf('duel')).click(); await p.waitForTimeout(400);
  ok('duel opens', await vis('#duel'));
  await p.locator('#duel-back').click(); await p.waitForTimeout(300);
  // ro card
  await p.locator('.ro-card[data-play="munti"]').click(); await p.waitForTimeout(1500);
  ok('ro-card munti starts', await vis('#play'));
  await p.locator('#back').click(); await p.waitForTimeout(300);
  // hidrografia Europei: picătura cade în harta vizibilă, 4 variante, la răspuns apare numele
  await p.locator('#tiles > .tile').nth(keys.indexOf('hidro')).click(); await p.waitForTimeout(1500);
  ok('hidro tile starts game', await vis('#play') && await vis('#mapbox'));
  const pin = await p.evaluate(() => {
    const g = document.querySelector('#map .pinbody.drop'); if (!g) return null;
    const vb = document.getElementById('map').getAttribute('viewBox').split(' ').map(Number);
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.parentNode.getAttribute('transform'));
    return { x: +m[1], y: +m[2], vb };
  });
  ok('hidro drop pin inside view', !!pin && pin.x > pin.vb[0] && pin.x < pin.vb[0] + pin.vb[2] && pin.y > pin.vb[1] && pin.y < pin.vb[1] + pin.vb[3], JSON.stringify(pin));
  ok('hidro has 4 options', (await p.locator('#opts .opt').count()) === 4);
  await p.locator('#opts .opt').first().click(); await p.waitForTimeout(500);
  ok('hidro reveal labels the pin', (await p.locator('#map text.mlab').count()) === 1);
  await p.locator('#back').click(); await p.waitForTimeout(300);
  // settings chips toggle
  for (const id of ['tmr','mus','snd']) {
    const before = await p.locator('#' + id).getAttribute('aria-pressed');
    await p.evaluate(i => document.getElementById(i).click(), id);
    const after = await p.locator('#' + id).getAttribute('aria-pressed');
    ok('toggle #' + id, before !== after, before + '→' + after);
    await p.evaluate(i => document.getElementById(i).click(), id);
  }
  // avatar menu
  await p.evaluate(() => document.getElementById('av').click()); await p.waitForTimeout(200);
  ok('avatar menu opens', !(await p.locator('#avmenu').evaluate(e => e.hidden)));
  // mission → geoexpeditia
  await home();
  await Promise.all([p.waitForURL(/geoexpeditia/), p.locator('#hm-go').click()]);
  ok('mission → geoexpeditia', /geoexpeditia/.test(p.url()));
  // drum tile
  await home();
  await Promise.all([p.waitForURL(/drumul/), p.locator('#tiles > .tile').nth(keys.indexOf('drum')).click()]);
  ok('drum tile → drumul.html', /drumul/.test(p.url()));
  // deep link
  await p.goto(BASE + '?joc=judete'); await p.waitForTimeout(800);
  ok('?joc=judete deep link', await vis('#play'));
  await p.goto(BASE + '?joc=capitale'); await p.waitForTimeout(800);
  ok('?joc=capitale deep link', await vis('#cont'));
  await p.goto(BASE + '?joc=duel'); await p.waitForTimeout(800);
  ok('?joc=duel deep link', await vis('#duel'));
  // all links on home resolve
  await home();
  const hrefs = await p.$$eval('a[href]', as => [...new Set(as.map(a => a.href))].filter(h => h.startsWith(location.origin) && !h.includes('#')));
  let bad = [];
  for (const h of hrefs) { const r = await p.request.get(h); if (r.status() !== 200) bad.push(h + ' ' + r.status()); }
  ok('all internal links 200 (' + hrefs.length + ')', bad.length === 0, bad.join(', '));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
 }
};
