// Victuals & meal planner page: plan grid (B), day card, recipe, swap, shopping ticks, diets, people, new plan, cleaning, Night, phone fit. Fresh server on 8091.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8091', OUT = process.argv[2] || '/tmp';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const sid = await require('./lib/session')(B);
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addCookies([{ name: 'cn_sid', value: sid, url: B }]);
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => d.accept());
  await pg.goto(B + '/'); ok(await pg.locator('#moreSheet a[href="/victuals.html"]').count() === 1, 'the More sheet has Victuals & meal planner');
  await pg.goto(B + '/victuals.html'); await pg.waitForSelector('.v-cell');
  ok(await pg.locator('.v-cell').count() === 21 && /12 people/.test(await pg.locator('#vSub').innerText()), 'Week 1 grid: 7 days x 3 meals, 12 people');
  ok(/Prawn/i.test(await pg.locator('.v-cell').nth(2).innerText()), 'day 1 dinner is the first ARC dinner (prawn curry)');
  await pg.click('[data-week="1"]'); ok(/D8/.test(await pg.locator('.v-gd').first().innerText()), 'Week 2 starts at D8');
  await pg.click('[data-week="0"]');
  await pg.locator('.v-cell').nth(2).click(); ok(await pg.locator('#vSheet').isVisible() && /Day 1/.test(await pg.locator('#vSheetIn').innerText()), 'tapping a day opens the day card');
  await pg.click('[data-recipe]:visible >> nth=2'); await pg.waitForSelector('.v-list');
  ok(await pg.locator('.v-list li').count() >= 5 && /for 12 people/i.test(await pg.locator('#vSheetIn').innerText()), 'recipe shows ingredients for 12 people');
  await pg.click('[data-backto]'); await pg.click('[data-swap]:visible >> nth=2'); await pg.waitForSelector('.v-alt');
  const alts = await pg.locator('.v-alt').count(); const target = pg.locator('.v-alt:not([aria-current=true])').first(); const picked = await target.innerText(); await target.click();
  ok(alts >= 10 && /Day 1/.test(await pg.locator('#vSheetIn').innerText()), 'swap offers ' + alts + ' dinners and returns to the day');
  await pg.click('[data-close]'); await pg.waitForTimeout(900);
  const srv = await (await fetch(B + '/api/victuals', { headers: { Cookie: 'cn_sid=' + sid } })).json();
  ok(srv.state && srv.state.plan[0].d !== 'prawn-curry', 'the swap was saved to the server');
  // shopping
  await pg.click('[data-tab="shop"]'); await pg.waitForSelector('.v-row');
  const groups = await pg.locator('.v-card .v-lab').allInnerTexts(); ok(['DRIED GOODS', 'FISH & MEAT', 'DAIRY & EGGS', 'FRUIT & VEG'].every(g => groups.some(x => x.toUpperCase() === g)), 'shopping list has the four aisles');
  const before = await pg.locator('.v-row').count(); const firstKey = await pg.locator('.v-row').first().getAttribute('data-tick');
  await pg.locator('.v-row').first().click(); ok(/1 of \d+ ticked/.test(await pg.locator('.v-note').first().innerText()), 'ticking an item counts it');
  await pg.reload(); await pg.waitForSelector('.v-cell'); await pg.click('[data-tab="shop"]'); ok(await pg.locator('.v-row[aria-checked=true]').count() === 1, 'the tick is still there after a reload');
  await pg.click('[data-f="dairy"]'); const dRows = await pg.locator('.v-row').count(); ok(dRows > 0 && dRows < before, 'the aisle filter narrows the list (' + dRows + ' of ' + before + ')');
  await pg.click('[data-f="all"]');
  // people and diets change the list
  const riceQty = async () => (await pg.locator('.v-row:has-text("Rice, long")').first().innerText().catch(() => '')) || '';
  await pg.click('[data-tab="setup"]'); for (let i = 0; i < 6; i++) await pg.click('[data-step="people"][data-d="-1"]'); ok(/6 people/.test(await pg.locator('#vSub').innerText()), 'people can be changed (now 6)');
  await pg.click('[data-step="v"][data-d="1"]'); await pg.click('[data-step="pe"][data-d="1"]'); await pg.click('[data-step="gf"][data-d="1"]'); await pg.click('[data-step="nuts"][data-d="1"]');
  await pg.click('[data-tab="shop"]'); const txt = await pg.locator('#vMain').innerText();
  ok(/vegetarians/i.test(txt) && /pescatarians/i.test(txt) && /gluten-free/i.test(txt), 'diets add swap items to the list');
  await pg.click('[data-tab="plan"]'); ok(await pg.locator('.v-cell .nut').count() > 0, 'a nut allergy marks the meals that contain nuts');
  await pg.click('[data-tab="setup"]'); await pg.click('[data-do="gen"]'); await pg.waitForSelector('.v-cell');
  ok(await pg.locator('.v-cell').count() === 21 && await pg.locator('.v-cell .nut').count() === 0, 'a new plan with a nut allergy has no nut recipes');
  await pg.click('[data-tab="clean"]'); ok(/Toilet rolls/.test(await pg.locator('#vMain').innerText()) && await pg.locator('.v-row').count() <= 30, 'cleaning and basics are short lists');
  await pg.click('[data-tab="shop"]'); await pg.fill('#vaName', 'Rum'); await pg.fill('#vaQty', '2'); await pg.click('#vAdd button[type=submit]'); ok(/Rum/.test(await pg.locator('#vMain').innerText()), 'you can add your own item');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits a phone');
  await pg.click('[data-tab="plan"]'); await pg.screenshot({ path: OUT + '/victuals-plan.png', fullPage: true });
  await pg.evaluate(() => { document.documentElement.classList.add('night'); }); await pg.waitForTimeout(400); await pg.screenshot({ path: OUT + '/victuals-night.png' });
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await br.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
