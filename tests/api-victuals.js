// Victuals planner storage: GET/PUT /api/victuals behind the sign-in gate; master only; validated and cut down. Fresh server on 8091.
const B = process.env.BASE || 'http://localhost:8091';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  ok((await fetch(B + '/api/victuals')).status === 401, 'GET needs a sign-in');
  ok((await fetch(B + '/api/victuals', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status === 401, 'PUT needs a sign-in');
  await require('./lib/session')(B);
  const J = (m, b) => fetch(B + '/api/victuals', { method: m, headers: { 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) });
  let r = await J('GET'); let d = await r.json(); ok(r.status === 200 && d.state === null && r.headers.get('cache-control') === 'no-store', 'nothing stored yet: state is null');
  ok((await J('PUT', {})).status === 400 && (await J('PUT', { state: { people: 6 } })).status === 400, 'a state with no plan is refused');
  const plan = Array.from({ length: 14 }, (_, i) => ({ b: 'cereal-toast', l: 'greek-salad', d: i % 2 ? 'paella' : 'tacos' }));
  r = await J('PUT', { state: { people: 99, diets: { v: 2, pe: -1, gf: 1 }, start: '2026-11-22', plan, ticks: { 'Rice|kg': true, bad: 'x' }, custom: [{ name: 'Rum', qty: 2, unit: 'bottle', cat: 'dry' }, { name: 'x'.repeat(200), qty: 1 }] } });
  d = await r.json(); ok(r.status === 200 && d.state.people === 12 && d.state.diets.pe === 0 && d.state.diets.v === 2 && d.state.ticks['Rice|kg'] === true && !d.state.ticks.bad && d.state.custom[1].name.length === 60 && d.state.updated > 0, 'stored and cleaned (people capped at 12, bad ticks dropped, names cut to 60)');
  d = await (await J('GET')).json(); ok(d.state.plan.length === 14 && d.state.plan[0].d === 'tacos' && d.state.start === '2026-11-22', 'read back the same plan');
  // the assistant answers from it
  const a = await (await fetch(B + '/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'what is for dinner' }) })).json();
  ok(a.skill === 'victuals' && /Dinner today \(day \d+ of 14\): (Tacos|Paella)/.test(a.reply), 'assistant: "what is for dinner" (' + (a.reply || '').slice(0, 60) + ')');
  const a2 = await (await fetch(B + '/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'shopping list' }) })).json();
  ok(a2.skill === 'victuals' && /items/.test(a2.reply), 'assistant: "shopping list"');
  const big = await J('PUT', { state: { plan: Array.from({ length: 300 }, () => ({ b: 'a', l: 'b', d: 'c' })) } }); d = await big.json(); ok(big.status === 200 && d.state.plan.length === 14, 'a 300-day plan is cut to 14');
  const evil = await J('PUT', { state: { plan: [{ b: '<script>', l: '../x', d: 'ok-id' }] } }); d = await evil.json(); ok(d.state.plan[0].b === null && d.state.plan[0].l === null && d.state.plan[0].d === 'ok-id', 'recipe ids are limited to letters, digits and dashes');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
