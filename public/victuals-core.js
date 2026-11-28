// Crow's Nest Victuals & meal planner: pure logic (no DOM), shared by the page, the assistant and the tests.
// Data: public/victuals/recipes.json (per-person quantities from the ARC 2026 menu workbook, plus proposed recipes).
// A plan is 14 days of { b, l, d } recipe ids (breakfast, lunch, dinner) and repeats; state = { people, diets, start, plan, ticks, custom }.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.CNVict = factory(); })(this, function () {
  'use strict';
  var CATS = [['dry', 'Dried goods'], ['meat', 'Fish & meat'], ['dairy', 'Dairy & eggs'], ['veg', 'Fruit & veg']];
  var DIETS = [['v', 'Vegetarian'], ['pe', 'Pescatarian'], ['gf', 'Gluten free'], ['df', 'Dairy free'], ['nuts', 'Nut allergy']];
  var DAYS = 14;

  function index(data) { var m = {}; data.recipes.forEach(function (r) { m[r.id] = r; }); return m; }
  function emptyState(data, people) {
    return { v: 1, people: people || 12, diets: { v: 0, pe: 0, gf: 0, df: 0, nuts: 0 }, start: null, source: 'arc14', plan: data.plans.arc14.days.map(function (d) { return { b: d.b, l: d.l, d: d.d }; }), ticks: {}, custom: [], updated: 0 };
  }
  // ---- quantities
  function buyQty(q, u) {
    if (!(q > 0)) return 0;
    if (u === 'kg' || u === 'l') return Math.ceil(q * 4 - 1e-9) / 4;
    if (u === 'g') return Math.ceil(q / 5 - 1e-9) * 5;
    if (u === 'tsp' || u === 'tbsp' || u === 'cup') return Math.ceil(q * 2 - 1e-9) / 2;
    return Math.ceil(q - 1e-9);
  }
  function fmt(q) { var r = Math.round(q * 100) / 100; return String(r); }
  function fmtUnit(q, u) { var n = fmt(q); if (u === 'pc' || u === 'slice' || u === 'clove' || u === 'stick') return n + (u === 'pc' ? '' : ' ' + u + (q > 1 && u !== 'slice' ? 's' : q > 1 ? 's' : '')); return n + ' ' + u + (q > 1 && /^(can|jar|tub|tin|pack|loaf|head|bunch)$/.test(u) ? (u === 'loaf' ? 's' : 's') : ''); }
  function loafFix(s) { return s.replace('loafs', 'loaves'); }
  function shown(q, u) { return loafFix(fmtUnit(q, u)); }

  // ---- shopping list: your recipes plus diet swaps; sorted by category
  function swapItems(r, state) {
    var out = [], d = state.diets || {}, p = state.people || 1;
    function add(n, q, u, c) { out.push({ n: n, q: q, u: u, c: c, swap: true }); }
    if (d.v > 0 && !r.tags.v) add('Beans or tofu (tinned) for vegetarians', 0.25 * Math.min(d.v, p), 'can', 'dry');
    if (d.pe > 0 && !r.tags.pe) add('Tinned fish (tuna, sardines) for pescatarians', 0.5 * Math.min(d.pe, p), 'tin', 'meat');
    if (d.gf > 0 && !r.tags.gf) add('Gluten-free bread, wraps or pasta (portions)', Math.min(d.gf, p), 'portion', 'dry');
    if (d.df > 0 && !r.tags.df) add('Dairy-free alternative (oat milk, spread, cheese) (portions)', Math.min(d.df, p), 'portion', 'dairy');
    return out;
  }
  function shopping(state, byId) {
    var map = {}, order = [];
    (state.plan || []).forEach(function (day) {
      ['b', 'l', 'd'].forEach(function (s) {
        var r = byId[day[s]]; if (!r) return;
        r.items.concat(swapItems(r, state).map(function (x) { return x; })).forEach(function (it) {
          var isSwap = !!it.swap, key = it.n + '|' + it.u, q = isSwap ? it.q : it.q * (state.people || 1);
          if (!map[key]) { map[key] = { key: key, name: it.n, unit: it.u, cat: it.c, qty: 0, used: [], swap: isSwap }; order.push(key); }
          map[key].qty += q; if (map[key].used.indexOf(r.name) < 0) map[key].used.push(r.name);
        });
      });
    });
    var list = order.map(function (k) { var x = map[k]; x.buy = buyQty(x.qty, x.unit); return x; });
    (state.custom || []).forEach(function (c, i) { list.push({ key: 'custom|' + i, name: c.name, unit: c.unit || '', cat: c.cat || 'dry', qty: +c.qty || 0, buy: +c.qty || 0, used: ['added by you'], custom: true }); });
    list.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
    return list;
  }
  function groups(list) {
    return CATS.map(function (c) { return { id: c[0], label: c[1], items: list.filter(function (x) { return x.cat === c[0]; }) }; });
  }

  // ---- plan generation (seeded, repeatable). Fresh food early, store-cupboard meals later, no repeats within 4 days, each active diet gets enough suitable dinners.
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function makePlan(data, opts) {
    opts = opts || {}; var diets = opts.diets || {}, r = rng(opts.seed || 1), recs = data.recipes;
    var nuts = diets.nuts > 0;
    function pool(slot) { return recs.filter(function (x) { return x.slot === slot && !(nuts && x.tags.nuts); }); }
    var L = pool('l'), D = pool('d'), B = pool('b');
    var quota = { v: diets.v > 0 ? 4 : 0, pe: diets.pe > 0 ? 5 : 0, gf: diets.gf > 0 ? 4 : 0, df: diets.df > 0 ? 4 : 0 };
    function draw(P) { var s = shuffle(P, r), out = []; while (out.length < DAYS) out = out.concat(s.length ? shuffle(P, r) : []); return out.slice(0, DAYS); }
    function score(seq, isDinner) {
      var pen = 0, i, j;
      for (i = 0; i < seq.length; i++) {
        for (j = Math.max(0, i - 4); j < i; j++) if (seq[j].id === seq[i].id) pen += 100;
        if (seq[i].fresh && i > 8) pen += (i - 8) * 3;
        if (!seq[i].fresh && i < 3) pen += 2;
      }
      if (isDinner) Object.keys(quota).forEach(function (k) { var n = seq.filter(function (x) { return x.tags[k]; }).length; if (n < quota[k]) pen += 30 * (quota[k] - n); });
      return pen;
    }
    function best(P, isDinner) {
      var b = null, bs = 1e9, i, c, sc;
      for (i = 0; i < 200; i++) { c = draw(P); sc = score(c, isDinner); if (sc < bs) { bs = sc; b = c; } }
      // local search: swap two days, or replace one day with another recipe; keep changes that do not make it worse
      for (i = 0; i < 4000 && bs > 0; i++) {
        c = b.slice();
        if (r() < 0.5) { var x = Math.floor(r() * DAYS), y = Math.floor(r() * DAYS), t = c[x]; c[x] = c[y]; c[y] = t; }
        else c[Math.floor(r() * DAYS)] = P[Math.floor(r() * P.length)];
        sc = score(c, isDinner); if (sc <= bs) { bs = sc; b = c; }
      }
      return b;
    }
    // dinners: recipes that suit a diet in use are added to the pool twice more, so a scarce diet (few vegetarian dishes) still gets its share, spaced out
    var DP = D.slice(); Object.keys(quota).forEach(function (k) { if (quota[k]) D.forEach(function (x) { if (x.tags[k] && DP.filter(function (y) { return y.id === x.id; }).length < 3) { DP.push(x); } }); });
    var l = best(L, false), d = best(DP, true), plan = [], bi = 0;
    var byId = {}; B.forEach(function (x) { byId[x.id] = x; });
    for (var i = 0; i < DAYS; i++) {
      var br = byId['eggs-on-toast'] && i % 4 === 2 ? 'eggs-on-toast' : byId['pancakes'] && i % 7 === 5 ? 'pancakes' : (byId['cereal-toast'] ? 'cereal-toast' : B[bi++ % B.length].id);
      plan.push({ b: br, l: l[i].id, d: d[i].id });
    }
    return plan;
  }
  function alternatives(data, slot, state, dayIdx) {
    var nuts = (state.diets || {}).nuts > 0;
    return data.recipes.filter(function (x) { return x.slot === slot && !(nuts && x.tags.nuts); });
  }

  // ---- cleaning and basics (small fixed lists; rates scale with the crew and the days)
  function cleaning(people, days) {
    people = people || 10; days = days || DAYS;
    function c(n, q, u) { return { key: 'clean|' + n, name: n, qty: Math.max(1, Math.ceil(q - 1e-9)), unit: u }; }
    return [c('Toilet rolls', 0.2 * people * days, 'roll'), c('Kitchen roll', 0.4 * days, 'roll'), c('Washing-up liquid', 2, 'bottle'), c('Scourers', 0.5 * days, 'pc'), c('J cloths', 1 * days / 5, 'pack'),
      c('Bin bags (50-60 L)', 2 * days, 'bag'), c('Disinfectant spray', 4, 'bottle'), c('Multi-purpose spray', 4, 'bottle'), c('Bathroom cleaner spray', 2, 'bottle'), c('Toilet bowl cleaner', 4, 'bottle'),
      c('Hand soap', 4, 'bottle'), c('Wet wipes', 5, 'pack'), c('Aluminium foil', 1, 'roll'), c('Cling film', 1, 'roll'), c('Zip-lock bags', 20, 'bag')];
  }
  function basics(days) {
    days = days || DAYS; function b(n, q, u) { return { key: 'basic|' + n, name: n, qty: q, unit: u }; }
    return [b('Salt (grinder)', 1, ''), b('Pepper (grinder)', 1, ''), b('Olive oil', Math.ceil(days / 7), 'l'), b('Cooking oil', Math.ceil(days / 7), 'l'), b('Sugar', 1, 'kg'), b('Stock cubes, assorted', 15, ''),
      b('Tea bags', 100, ''), b('Ground coffee', Math.ceil(days / 7) * 2, 'bag'), b('Jam and honey', 3, 'jar'), b('Mayonnaise', 2, 'jar'), b('Ketchup', 1, 'bottle'), b('Mustard', 2, 'jar'), b('Balsamic vinegar', 1, 'bottle')];
  }

  // ---- which plan day is it (the plan repeats every 14 days from `start`)
  function dayIndex(startISO, nowMs) {
    if (!startISO) return 0; var s = Date.parse(startISO + 'T00:00:00Z'); if (!isFinite(s)) return 0;
    var n = Math.floor((nowMs || Date.now()) / 86400000) * 86400000, d = Math.round((n - s) / 86400000); return ((d % DAYS) + DAYS) % DAYS;
  }
  function listText(list, state) {
    var out = ['Shopping list: ' + state.people + ' people, ' + DAYS + ' days'];
    groups(list).forEach(function (g) { if (!g.items.length) return; out.push('', g.label.toUpperCase()); g.items.forEach(function (x) { out.push((state.ticks && state.ticks[x.key] ? '[x] ' : '[ ] ') + x.name + ': ' + shown(x.buy, x.unit)); }); });
    return out.join('\n');
  }
  function clean(state) {   // keep only what the page may store (called by the server)
    var s = state || {}, o = { v: 1, people: Math.max(1, Math.min(12, Math.round(+s.people || 12))), diets: {}, start: /^\d{4}-\d{2}-\d{2}$/.test(s.start || '') ? s.start : null, source: String(s.source || 'arc14').slice(0, 12), plan: [], ticks: {}, custom: [], updated: Math.round(+s.updated || 0) };
    ['v', 'pe', 'gf', 'df', 'nuts'].forEach(function (k) { o.diets[k] = Math.max(0, Math.min(12, Math.round(+((s.diets || {})[k]) || 0))); });
    (Array.isArray(s.plan) ? s.plan : []).slice(0, DAYS).forEach(function (d) { var ok = function (x) { return /^[a-z0-9-]{1,60}$/.test(x || '') ? x : null; }; o.plan.push({ b: ok(d && d.b), l: ok(d && d.l), d: ok(d && d.d) }); });
    Object.keys(s.ticks || {}).slice(0, 600).forEach(function (k) { if (s.ticks[k] === true && typeof k === 'string' && k.length < 120) o.ticks[k] = true; });
    (Array.isArray(s.custom) ? s.custom : []).slice(0, 60).forEach(function (c) { if (c && typeof c.name === 'string') o.custom.push({ name: c.name.slice(0, 60), qty: Math.max(0, Math.min(9999, +c.qty || 0)), unit: String(c.unit || '').slice(0, 12), cat: ['dry', 'meat', 'dairy', 'veg'].indexOf(c.cat) >= 0 ? c.cat : 'dry' }); });
    return o;
  }
  return { CATS: CATS, DIETS: DIETS, DAYS: DAYS, index: index, emptyState: emptyState, buyQty: buyQty, shown: shown, shopping: shopping, groups: groups, makePlan: makePlan, alternatives: alternatives, cleaning: cleaning, basics: basics, dayIndex: dayIndex, listText: listText, clean: clean };
});
