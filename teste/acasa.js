// Prima pagină: meniul, setările, cardurile recomandate, categoriile, provocarea zilei.
module.exports = async (browser, BASE, ok) => {
  const errs = [];
  for (const [w, label] of [[1366, 'desk'], [390, 'mob']]) {
    const p = await browser.newPage({ viewport: { width: w, height: 844 } });
    p.on('pageerror', e => errs.push(label + ': ' + e.message));
    const vis = s => p.locator(s).first().isVisible();
    const home = async () => { await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700); };
    await home();
    ok(label + ' h1 is hero headline', (await p.locator('h1').count()) === 1 && /Descoperă/.test(await p.locator('h1').textContent()));
    ok(label + ' date filled', /\d+ \w+/.test(await p.locator('#h-date').textContent()), await p.locator('#h-date').textContent());
    ok(label + ' countdown', /^\d\d:\d\d:\d\d$/.test(await p.locator('#h-cd').textContent()));
    ok(label + ' goal rendered', await p.locator('#h-goal .goal').count() === 1);
    ok(label + ' category counts', (await p.locator('[data-count="lume"]').textContent()).includes('jocuri'));
    // featured
    for (const [g, scr] of [['capitale', '#cont'], ['harta', '#cont'], ['steaguri', '#cont'], ['duel', '#duel']]) {
      await home(); await p.locator(`.h-fc [data-game="${g}"]`).click(); await p.waitForTimeout(400);
      ok(label + ' featured ' + g, await vis(scr));
    }
    // card body click also triggers (stretched button)
    await home(); { const h = p.locator('.h-fc-xl h3'); await h.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); const bb = await h.boundingBox(); await p.mouse.click(bb.x + 20, bb.y + bb.height / 2); } await p.waitForTimeout(400);
    ok(label + ' featured card body click', await vis('#cont'));
    // category → filter catalog
    await home(); await p.locator('[data-cat="ro"]').click(); await p.waitForTimeout(900);
    const shown = await p.locator('#tiles > .tile:not([hidden]):not(.daily)').count();
    ok(label + ' category filters catalog', shown === 4 && await p.locator('#game-filters [data-f="ro"]').getAttribute('aria-pressed') === 'true', String(shown));
    // final CTA
    await home(); await p.locator('.h-final [data-game]').click(); await p.waitForTimeout(400);
    ok(label + ' final CTA', await vis('#cont'));
    // settings menu
    await home();
    await p.locator('#h-set').click(); ok(label + ' settings opens', await vis('#h-setmenu'));
    const before = await p.locator('#snd').getAttribute('aria-pressed'); await p.locator('#snd').click();
    ok(label + ' sound toggle in menu', before !== await p.locator('#snd').getAttribute('aria-pressed'));
    await p.locator('#snd').click();
    await p.keyboard.press('Escape'); ok(label + ' settings closes on Esc', !(await vis('#h-setmenu')));
    // nav
    if (w < 1000) {
      ok(label + ' nav hidden by default', !(await vis('#h-nav')));
      await p.locator('#h-burger').click(); ok(label + ' burger opens nav', await vis('#h-nav'));
      await p.locator('#h-nav [data-go="provocare"]').click(); await p.waitForTimeout(2500);
      ok(label + ' nav closes after click', !(await vis('#h-nav')));
    } else {
      await p.locator('#h-nav [data-go="provocare"]').click(); await p.waitForTimeout(2500);
    }
    await p.waitForTimeout(2000);   // derularea lină pe o pagină lungă
    const top = await p.locator('#provocare').evaluate(e => e.getBoundingClientRect().top);
    ok(label + ' nav scrolls to daily', top > 0 && top < 160, String(Math.round(top)));
    // nav from game screen returns home
    await p.goto(BASE + '?joc=judete'); await p.waitForTimeout(800);
    if (w < 1000) await p.locator('#h-burger').click();
    await p.locator('#h-nav [data-go="exploreaza"]').click(); await p.waitForTimeout(1200);
    ok(label + ' nav from game → home section', await vis('#home') && !(await vis('#play')));
    ok(label + ' no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(await p.evaluate(() => document.documentElement.scrollWidth)));
    await p.close();
  }
  ok('no page errors', errs.length === 0, errs.join(' | '));
   
};
