// Victuals planner logic (public/victuals-core.js + public/victuals/recipes.json): pure Node, no server.
const fs = require('fs'), path = require('path');
const V = require('../public/victuals-core.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/victuals/recipes.json'), 'utf8'));
const by = V.index(data);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
ok(data.recipes.length === 42 && data.recipes.every(r => r.items.length && r.slot), '42 recipes, each with ingredients and a slot');
ok(new Set(data.recipes.map(r => r.id)).size === 42, 'recipe ids are unique');
const st = V.emptyState(data, 12);
ok(st.plan.length === 14 && st.plan.every(d => by[d.b] && by[d.l] && by[d.d]), 'the default ARC plan has 14 days and every id exists');
// scaling: risotto rice for 12 people = 1 kg x 12/11 per dish; risotto is on the 14-day plan once or twice
let list = V.shopping(st, by);
const q = n => (list.find(x => x.name === n) || {}).qty;
ok(Math.abs(V.shopping(Object.assign({}, st, { people: 11 }), by).find(x => x.name === 'Risotto rice').qty - 1 * st.plan.filter(d => d.d === 'mushroom-risotto').length) < 1e-6, 'at 11 people one risotto needs exactly the 1 kg of your sheet');
const r12 = q('Risotto rice'), r6 = V.shopping(Object.assign({}, st, { people: 6 }), by).find(x => x.name === 'Risotto rice').qty;
ok(Math.abs(r12 / r6 - 2) < 1e-6, 'quantities scale with the number of people (12 vs 6 = double)');
ok(V.buyQty(2.01, 'kg') === 2.25 && V.buyQty(6.1, 'can') === 7 && V.buyQty(0.011, 'jar') === 1 && V.buyQty(3, 'tsp') === 3, 'rounding up: kg to 0.25, cans to whole, spoons to 0.5');
// diets add swap lines and never change the base lines
const dst = Object.assign({}, st, { diets: { v: 2, pe: 1, gf: 1, df: 0, nuts: 0 } });
const dl = V.shopping(dst, by);
ok(dl.some(x => /vegetarians/.test(x.name)) && dl.some(x => /pescatarians/.test(x.name)) && dl.some(x => /Gluten-free/.test(x.name)) && !dl.some(x => /Dairy-free/.test(x.name)), 'diet counts add swap lines (and only for diets in use)');
ok(Math.abs(dl.find(x => x.name === 'Risotto rice').qty - r12) < 1e-9, 'the base ingredients are the same with diets on');
// groups cover every item in 4 categories
const g = V.groups(list);
ok(g.length === 4 && g.reduce((n, x) => n + x.items.length, 0) === list.length, 'every shopping item is in one of the four groups');
// plan generation
const p1 = V.makePlan(data, { seed: 7, diets: { v: 1, pe: 1, gf: 1, df: 0, nuts: 0 } }), p2 = V.makePlan(data, { seed: 7, diets: { v: 1, pe: 1, gf: 1, df: 0, nuts: 0 } });
ok(JSON.stringify(p1) === JSON.stringify(p2), 'the same seed gives the same plan');
ok(p1.length === 14 && p1.every(d => by[d.b].slot === 'b' && by[d.l].slot === 'l' && by[d.d].slot === 'd'), 'generated plan: 14 days, right meal in each slot');
const dn = p1.map(d => by[d.d]);
ok(dn.filter(r => r.tags.v).length >= 4 && dn.filter(r => r.tags.pe).length >= 5 && dn.filter(r => r.tags.gf).length >= 4, 'enough vegetarian, pescatarian and gluten-free dinners');
let rep = 0; for (let i = 0; i < 14; i++) for (let j = Math.max(0, i - 4); j < i; j++) if (p1[j].d === p1[i].d) rep++;
ok(rep === 0, 'no dinner repeats within 5 days');
const pn = V.makePlan(data, { seed: 3, diets: { v: 0, pe: 0, gf: 0, df: 0, nuts: 1 } });
ok(pn.every(d => !by[d.b].tags.nuts && !by[d.l].tags.nuts && !by[d.d].tags.nuts), 'a nut allergy leaves out every recipe with nuts');
const fresh = p1.map(d => (by[d.d].fresh ? 1 : 0) + (by[d.l].fresh ? 1 : 0));
ok(fresh.slice(0, 7).reduce((a, b) => a + b, 0) >= fresh.slice(7).reduce((a, b) => a + b, 0), 'fresh food is used in the first week more than the second');
// day index repeats every 14 days
ok(V.dayIndex('2026-11-22', Date.parse('2026-11-22T10:00:00Z')) === 0 && V.dayIndex('2026-11-22', Date.parse('2026-12-06T10:00:00Z')) === 0 && V.dayIndex('2026-11-22', Date.parse('2026-11-25T10:00:00Z')) === 3, 'the plan day repeats every 14 days from the start date');
// cleaning and basics are small fixed lists
ok(V.cleaning(12, 14).length <= 16 && V.basics(14).length <= 14, 'cleaning and basics stay short');
ok(V.cleaning(12, 14).find(x => x.name === 'Toilet rolls').qty === 34, 'toilet rolls: 0.2 a person a day x 12 x 14 = 34');
// clean() accepts only valid state
const c = V.clean({ people: 99, diets: { v: -3, pe: 4 }, start: 'junk', plan: [{ b: 'ok-id', l: 'BAD ID', d: null }], ticks: { a: true, b: 'x' }, custom: [{ name: 'Rum', qty: 2, cat: 'zzz' }] });
ok(c.people === 12 && c.diets.v === 0 && c.diets.pe === 4 && c.start === null && c.plan[0].l === null && c.ticks.a === true && !c.ticks.b && c.custom[0].cat === 'dry', 'clean() limits people, diets, ids, ticks and custom items');
// every recipe item has a known unit and category
const cats = new Set(['dry', 'meat', 'dairy', 'veg']);
ok(data.recipes.every(r => r.items.every(i => cats.has(i.c) && i.u && i.q > 0)), 'every ingredient has a category, a unit and a positive quantity');
process.exit(fails ? 1 : 0);
