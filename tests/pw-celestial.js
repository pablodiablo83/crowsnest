// Celestial page: Sky, Times, Stars, time slider, UTC in brackets, manual position, Night, phone fit, dashboard tile. Fresh server on 8091.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8091', OUT = process.argv[2] || '/tmp';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const NOW = Date.UTC(2026, 10, 28, 20, 40);
(async () => {
  const sid = await require('./lib/session')(B);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  async function mk(fix) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' }); await ctx.addCookies([{ name: 'cn_sid', value: sid, url: B }]);
    await ctx.addInitScript(n => { window.__NOW = n; }, NOW); if (fix) await ctx.addInitScript(f => { try { localStorage.setItem('cn_fix', JSON.stringify(f)); } catch (e) {} }, fix);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e))); return { ctx, pg };
  }
  let { ctx, pg } = await mk({ lat: 25.693, lon: -22.525 });
  await pg.goto(B + '/celestial.html'); await pg.waitForSelector('.c-chart');
  ok(/25°41\.6′N 022°31\.5′W/.test(await pg.locator('#cSub').innerText()), 'position line reads degrees and decimal minutes');
  const stars = await pg.locator('circle[data-star]').count(); ok(stars > 400, 'Sky draws the stars above the horizon (' + stars + ')');
  ok(await pg.locator('path.cs-ln').count() === 1 && await pg.locator('[data-body="Moon"]').count() === 0, 'constellation lines are drawn; the Moon (rises 22:58 UTC) is not yet up');
  await pg.locator('#cOff').fill('240'); ok(await pg.locator('[data-body="Moon"]').count() === 1, 'four hours later the Moon is drawn'); await pg.click('#cNow');
  ok(await pg.locator('circle[data-planet]').count() >= 1, 'a planet is above the horizon (Saturn)');
  ok(/Now · 15:40 \(20:40 UTC\)/.test(await pg.locator('#cWhen').innerText()), 'time shows phone time first and UTC in brackets');
  await pg.click('[data-layer="lines"]'); ok(await pg.locator('path.cs-ln').count() === 0, 'the Lines switch hides the constellations');
  await pg.click('[data-layer="lines"]');
  // slider moves time; Now resets
  await pg.locator('#cOff').fill('120'); ok(/\+2 h · 17:40 \(22:40 UTC\)/.test(await pg.locator('#cWhen').innerText()), 'the slider moves +2 h');
  await pg.click('#cNow'); ok(/Now/.test(await pg.locator('#cWhen').innerText()), 'Now resets the slider');
  // Times
  await pg.click('[data-tab="times"]'); await pg.waitForSelector('.tl-now', { state: 'attached' });
  const t = await pg.locator('#cMain').innerText();
  ok(/Sunrise[\s\S]*\(\d\d:\d\d UTC\)/.test(t) && /Sunset[\s\S]*UTC\)/.test(t), 'Times lists sunrise and sunset as phone time with (UTC)');
  ok(/Nautical begins/.test(t) && /Astronomical ends/.test(t) && /Moonrise/.test(t) && /Moonset/.test(t) && /Next full moon/.test(t) && /Day length/.test(t), 'twilight, moon times, day length and next moons are listed');
  ok(/Sunset[^\n]*\n?[^\n]*\(1[89]:\d\d UTC\)/.test(t) || /\(18:\d\d UTC\)/.test(t), 'sunset at 25.7N 22.5W is about 18:38 UTC');
  // Stars
  await pg.click('[data-tab="stars"]'); await pg.waitForSelector('[data-nav]');
  ok(await pg.locator('[data-nav]').count() >= 12 && await pg.locator('.cs-nav').count() === await pg.locator('.cs-num').count(), 'Stars lists numbered navigational stars matching the chart');
  ok(/Nautical twilight/.test(await pg.locator('#cMain').innerText()) && /Saturn/.test(await pg.locator('#cMain').innerText()), 'nautical twilight advice and planets are shown');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth) , 'no sideways scroll at 390 px');
  const sz = await pg.evaluate(() => [...document.querySelectorAll('.c-seg button,.c-chip,#cNow,#cOff')].every(e => e.getBoundingClientRect().height >= 43 || e.offsetParent === null));
  ok(sz, 'tab buttons and the slider are at least 44 pt tall');
  await pg.screenshot({ path: OUT + '/celestial-stars.png' });
  await pg.click('[data-tab="sky"]'); await pg.screenshot({ path: OUT + '/celestial-sky.png' });
  await pg.evaluate(() => { document.documentElement.classList.add('night'); }); await pg.waitForTimeout(450);
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('.c-seg button[aria-pressed=true]')).color) !== 'rgb(240, 197, 138)', 'Night changes the selected tab colour');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join('|'));
  await ctx.close();
  // no position anywhere (fresh server has none): manual entry
  ({ ctx, pg } = await mk(null));
  await pg.goto(B + '/celestial.html'); await pg.waitForSelector('#cPos:not([hidden])');
  ok(await pg.locator('#cTime').isHidden(), 'without a position the page asks for one');
  await pg.fill('#cLat', '51.48'); await pg.fill('#cLon', '0'); await pg.click('#cSet'); await pg.waitForSelector('.c-chart');
  ok(/51°28\.8′N 000°00\.0′E/.test(await pg.locator('#cSub').innerText()), 'a typed position is used');
  await pg.click('[data-tab="times"]'); ok(/Sunrise[\s\S]*Sunset/.test(await pg.locator('#cMain').innerText()), 'Times work for a typed position');
  ok(!pg.errs.length, 'no page errors (manual) ' + pg.errs.join('|')); await ctx.close();
  // polar night (Svalbard at 28 Nov): no sunrise or sunset, said plainly
  ({ ctx, pg } = await mk({ lat: 78, lon: 15 })); await pg.goto(B + '/celestial.html'); await pg.waitForSelector('.c-chart'); await pg.click('[data-tab="times"]');
  ok(/Polar night/.test(await pg.locator('#cMain').innerText()) && /none today/.test(await pg.locator('#cMain').innerText()), 'polar night is stated and sunrise shows none today');
  ok(!pg.errs.length, 'no page errors (polar)'); await ctx.close();
  // dashboard tile
  ({ ctx, pg } = await mk({ lat: 25.693, lon: -22.525 })); await pg.goto(B + '/'); await pg.waitForFunction(() => /Sun(rise|set)/.test(document.getElementById('celBig').textContent));
  const big = await pg.locator('#celBig').innerText(), sub = await pg.locator('#celSub').innerText();
  ok(/^Sun(rise|set) \d\d:\d\d$/.test(big) && /\(\d\d:\d\d UTC\) · Moon \d+%/.test(sub), 'dashboard tile: next sun event in phone time, UTC in brackets, Moon % (' + big + ' | ' + sub + ')');
  ok(await pg.locator('#celCard').getAttribute('href') === '/celestial.html' && await pg.locator('#celPic svg').count() === 1, 'the tile links to Celestial and has its picture');
  ok(await pg.locator('#moreSheet a[href="/celestial.html"]').count() === 1, 'the More sheet links to Celestial');
  ok(!pg.errs.length, 'no page errors (dashboard) ' + pg.errs.join('|')); await ctx.close();
  await br.close(); process.exit(fails ? 1 : 0);
})();
