// Victuals & meal planner page (28 Nov 2026). Logic lives in victuals-core.js; recipes in victuals/recipes.json.
// State is kept on this phone (localStorage cn_vict) and synced to the server (GET/PUT /api/victuals): the newest copy wins.
(function () {
  'use strict';
  var V = window.CNVict, $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var data = null, by = null, S = null, tab = 'plan', week = 0, filter = 'all', saveTimer = null, offlineSave = false;
  var SLOT = { b: 'Breakfast', l: 'Lunch', d: 'Dinner' };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function today() { return V.dayIndex(S && S.start, Date.now()); }

  // ---- state: local first, then the server; the newest 'updated' wins
  function save() {
    S.updated = Date.now(); ls('cn_vict', JSON.stringify(S)); clearTimeout(saveTimer);
    saveTimer = setTimeout(push, 600);
  }
  function push() {
    return fetch('/api/victuals', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: S }) })
      .then(function (r) { offlineSave = !r.ok; sub(); }).catch(function () { offlineSave = true; sub(); });
  }
  function sub() { var el = $('vSub'); if (el && S) el.textContent = S.people + ' people · ' + V.DAYS + '-day plan, repeats' + (offlineSave ? ' · saved on this phone, will sync' : ''); }
  function load() {
    var local = null; try { local = JSON.parse(ls('cn_vict') || 'null'); } catch (e) {}
    return Promise.all([fetch('/victuals/recipes.json').then(function (r) { return r.json(); }), fetch('/api/victuals', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { state: null }; }).catch(function () { return { state: null }; })])
      .then(function (a) {
        data = a[0]; by = V.index(data); var srv = a[1].state;
        S = srv && (!local || (srv.updated || 0) >= (local.updated || 0)) ? srv : (local || V.emptyState(data, 12));
        S = Object.assign(V.emptyState(data, 12), S, { plan: (S.plan && S.plan.length === V.DAYS ? S.plan : V.emptyState(data).plan) });
        if (!S.start) S.start = new Date().toISOString().slice(0, 10);
        if (local && (!srv || (local.updated || 0) > (srv.updated || 0))) push();
      });
  }

  // ---- helpers
  function tagsFor(r) {
    var act = S.diets || {}; return V.DIETS.filter(function (d) { return d[0] !== 'nuts'; }).map(function (d) {
      return '<span class="v-tag' + (r.tags[d[0]] ? ' on' : '') + '" title="' + esc(d[1]) + (r.tags[d[0]] ? ' (suits)' : ' (needs a swap)') + '">' + { v: 'V', pe: 'PE', gf: 'GF', df: 'DF' }[d[0]] + '</span>';
    }).join('');
  }
  function steppers(key, val, max) { return '<span class="v-step"><button type="button" data-step="' + key + '" data-d="-1" aria-label="Fewer">&minus;</button><b>' + val + '</b><button type="button" data-step="' + key + '" data-d="1" aria-label="More">+</button></span>'; }
  function ticked(k) { return !!(S.ticks && S.ticks[k]); }
  function toggleTick(k) { S.ticks = S.ticks || {}; if (S.ticks[k]) delete S.ticks[k]; else S.ticks[k] = true; save(); }

  // ---- views
  function viewPlan() {
    var base = week * 7, t = today(), h = '<div class="v-seg" role="group" aria-label="Week"><button type="button" data-week="0" aria-pressed="' + (week === 0) + '">Week 1</button><button type="button" data-week="1" aria-pressed="' + (week === 1) + '">Week 2</button></div>';
    h += '<div class="v-grid"><div></div><div class="v-gh">BREAKFAST</div><div class="v-gh">LUNCH</div><div class="v-gh">DINNER</div>';
    for (var i = 0; i < 7; i++) {
      var di = base + i, day = S.plan[di] || {};
      h += '<div class="v-gd' + (di === t ? ' today' : '') + '">D' + (di + 1) + '</div>';
      ['b', 'l', 'd'].forEach(function (s) {
        var r = by[day[s]], nut = r && r.tags.nuts && S.diets && S.diets.nuts > 0;
        h += '<button type="button" class="v-cell' + (r && r.fresh && s !== 'b' ? ' fresh' : '') + (di === t ? ' today' : '') + '" data-day="' + di + '" data-slot="' + s + '">' + esc(r ? r.name : '-') + (nut ? '<span class="nut">CONTAINS NUTS</span>' : '') + '</button>';
      });
    }
    h += '</div><div class="v-leg"><span><i></i>Uses fresh food: cook it early</span><span>Today is day ' + (t + 1) + ' of ' + V.DAYS + '</span></div><div class="v-note">Tap a day to see it in full, swap a meal or open a recipe. The plan repeats every ' + V.DAYS + ' days.</div>';
    return h;
  }
  function viewShop() {
    var list = V.shopping(S, by), done = list.filter(function (x) { return ticked(x.key); }).length, pct = list.length ? Math.round(done * 100 / list.length) : 0;
    var h = '<div class="v-prog"><i style="width:' + pct + '%"></i></div><p class="v-note" style="margin-top:-6px">' + S.people + ' people · ' + V.DAYS + ' days · ' + done + ' of ' + list.length + ' ticked</p>';
    h += '<div class="v-seg" role="group" aria-label="Aisle"><button type="button" data-f="all" aria-pressed="' + (filter === 'all') + '">All</button>' + V.CATS.map(function (c) { return '<button type="button" data-f="' + c[0] + '" aria-pressed="' + (filter === c[0]) + '">' + { dry: 'Dried', meat: 'Fish &amp; meat', dairy: 'Dairy', veg: 'Veg' }[c[0]] + '</button>'; }).join('') + '</div>';
    V.groups(list).forEach(function (g) {
      if (!g.items.length || (filter !== 'all' && filter !== g.id)) return;
      h += '<section class="v-card"><div class="v-lab">' + esc(g.label) + '</div>' + g.items.map(function (x) {
        var on = ticked(x.key);
        return '<button type="button" class="v-row" role="checkbox" aria-checked="' + on + '" data-tick="' + esc(x.key) + '"><span class="v-box">&#10003;</span><span class="v-n">' + esc(x.name) + '<small>' + esc(x.used.slice(0, 3).join(', ') + (x.used.length > 3 ? ' +' + (x.used.length - 3) : '')) + '</small></span><span class="v-q">' + esc(V.shown(x.buy, x.unit)) + (x.buy !== Math.round(x.qty * 100) / 100 && !x.custom ? '<small>need ' + esc(V.shown(Math.round(x.qty * 100) / 100, x.unit)) + '</small>' : '') + '</span></button>';
      }).join('') + '</section>';
    });
    h += '<form class="v-card" id="vAdd"><div class="v-lab">Add your own item</div><div class="v-add"><input class="v-in" id="vaName" placeholder="Item" maxlength="60" aria-label="Item name"><input class="v-in" id="vaQty" placeholder="Qty" inputmode="decimal" aria-label="Quantity"><select class="v-in" id="vaCat" aria-label="Aisle"><option value="dry">Dried</option><option value="meat">Fish &amp; meat</option><option value="dairy">Dairy</option><option value="veg">Veg</option></select></div><div class="v-act"><button type="submit">Add</button></div></form>';
    h += '<div class="v-act"><button type="button" data-do="copy">Copy list</button><button type="button" data-do="reset">Clear ticks</button></div>';
    return h;
  }
  function viewClean() {
    var c = V.cleaning(S.people, V.DAYS), b = V.basics(V.DAYS);
    function rows(arr) { return arr.map(function (x) { var on = ticked(x.key); return '<button type="button" class="v-row" role="checkbox" aria-checked="' + on + '" data-tick="' + esc(x.key) + '"><span class="v-box">&#10003;</span><span class="v-n">' + esc(x.name) + '</span><span class="v-q">' + esc(x.qty + (x.unit ? ' ' + x.unit : '')) + '</span></button>'; }).join(''); }
    return '<section class="v-card"><div class="v-lab">Cleaning, galley and heads</div>' + rows(c) + '</section><section class="v-card"><div class="v-lab">Basics, kept to the essentials</div>' + rows(b) + '<p class="v-note">Anything not in a meal stays off the list. Spices come from the recipes; check you have thyme, oregano, paprika, cumin and chilli.</p></section>';
  }
  function viewSetup() {
    var h = '<section class="v-card"><div class="v-lab">Crew</div><div class="v-opt"><span>People eating</span>' + steppers('people', S.people) + '</div></section>';
    h += '<section class="v-card"><div class="v-lab">Dietary needs (how many of the crew)</div>' + V.DIETS.map(function (d) { return '<div class="v-opt"><span>' + esc(d[1]) + '</span>' + steppers(d[0], S.diets[d[0]] || 0) + '</div>'; }).join('') + '</section>';
    h += '<section class="v-card"><div class="v-lab">Plan</div><div class="v-opt"><label for="vStart">Day 1 is</label><input class="v-in" id="vStart" type="date" value="' + esc(S.start) + '" style="width:auto"></div><div class="v-opt"><span>Length</span><span>' + V.DAYS + ' days, repeats</span></div></section>';
    h += '<div class="v-act" style="flex-direction:column"><button type="button" class="v-btn primary" data-do="gen">Make a new two-week plan</button><button type="button" class="v-btn" data-do="arc" style="width:100%">Use the ARC 2026 menu (first 14 days)</button></div>';
    h += '<p class="v-note">New plans use fresh food early and store-cupboard meals later, avoid repeats within five days, give every diet in use enough suitable dinners, and leave out recipes with nuts if there is a nut allergy. Diet tags (V, PE, GF, DF) are a guide made from the ingredients: always check labels and ask the person.</p>';
    return h;
  }
  function render() {
    var m = $('vMain'); if (!m || !S) return;
    m.innerHTML = tab === 'plan' ? viewPlan() : tab === 'shop' ? viewShop() : tab === 'clean' ? viewClean() : viewSetup();
    Array.prototype.forEach.call(document.querySelectorAll('#vTabs button'), function (b) { if (b.getAttribute('data-tab') === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    sub();
  }

  // ---- sheets
  var returnTo = null;
  function openSheet(html) { $('vSheetIn').innerHTML = html; $('vSheet').hidden = false; var x = $('vSheetIn').querySelector('.v-x'); if (x) x.focus(); }
  function closeSheet() { $('vSheet').hidden = true; }
  function dayHtml(di, focusSlot) {
    var day = S.plan[di] || {}, act = V.DIETS.filter(function (d) { return d[0] !== 'nuts' && S.diets[d[0]] > 0; });
    var h = '<div class="v-sh-h"><b>Day ' + (di + 1) + (di === today() ? ' · today' : '') + '</b><button type="button" class="v-x" aria-label="Close" data-close>&times;</button></div>';
    ['b', 'l', 'd'].forEach(function (s) {
      var r = by[day[s]]; if (!r) return;
      h += '<div class="v-meal"><small class="k">' + SLOT[s] + '</small><b>' + esc(r.name) + '</b><div>' + tagsFor(r) + (r.fresh && s !== 'b' ? '<span class="v-tag">FRESH</span>' : '') + '</div>';
      if (r.tags.nuts) h += '<div class="v-swap" style="color:var(--coral)">Contains nuts' + (S.diets.nuts > 0 ? ': NOT SUITABLE for the nut allergy. Swap this meal.' : '.') + '</div>';
      act.forEach(function (d) { if (r.swaps[d[0]]) h += '<div class="v-swap"><b>' + esc(d[1]) + ':</b> ' + esc(r.swaps[d[0]]) + '</div>'; });
      h += '<div class="v-act"><button type="button" data-swap="' + di + ':' + s + '">Swap meal</button><button type="button" data-recipe="' + esc(r.id) + '" data-back="' + di + '">Recipe</button></div></div>';
    });
    return h;
  }
  function recipeHtml(id, back) {
    var r = by[id], h = '<div class="v-sh-h"><b>' + esc(r.name) + '</b><button type="button" class="v-x" aria-label="Close" data-close>&times;</button></div><div>' + tagsFor(r) + '</div>';
    h += '<div class="v-lab" style="margin-top:12px">Ingredients for ' + S.people + ' people</div><ul class="v-list">' + r.items.map(function (i) { var q = i.q * S.people; return '<li><span>' + esc(i.n) + (i.note ? '<small style="display:block;color:var(--muted);font-size:11px">' + esc(i.note) + '</small>' : '') + '</span><span class="v-q">' + esc(V.shown(Math.round(q * 100) / 100, i.u)) + '</span></li>'; }).join('') + '</ul>';
    h += '<div class="v-lab" style="margin-top:12px">Method' + (r.methodNote ? ' (' + esc(r.methodNote.toLowerCase()) + ')' : '') + '</div><ol class="v-steps">' + (r.method || ['No method written down yet.']).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
    if (r.source === 'proposed') h += '<p class="v-note">Proposed recipe: quantities are typical amounts, not from your own sheet.</p>';
    h += '<div class="v-act"><button type="button" data-backto="' + back + '">Back to the day</button></div>';
    return h;
  }
  function swapHtml(di, s) {
    var cur = S.plan[di][s], alts = V.alternatives(data, s, S, di);
    return '<div class="v-sh-h"><b>Swap ' + SLOT[s].toLowerCase() + ', day ' + (di + 1) + '</b><button type="button" class="v-x" aria-label="Close" data-close>&times;</button></div>' + alts.map(function (r) { return '<button type="button" class="v-alt"' + (r.id === cur ? ' aria-current="true"' : '') + ' data-pick="' + di + ':' + s + ':' + esc(r.id) + '">' + esc(r.name) + (r.tags.nuts ? '  (nuts)' : '') + '</button>'; }).join('');
  }

  // ---- events
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab],[data-week],[data-f],[data-tick],[data-day],[data-step],[data-do],[data-close],[data-swap],[data-recipe],[data-backto],[data-pick]'); if (!t) { if (e.target === $('vSheet')) closeSheet(); return; }
    if (t.hasAttribute('data-tab')) { tab = t.getAttribute('data-tab'); render(); window.scrollTo(0, 0); return; }
    if (t.hasAttribute('data-week')) { week = +t.getAttribute('data-week'); render(); return; }
    if (t.hasAttribute('data-f')) { filter = t.getAttribute('data-f'); render(); return; }
    if (t.hasAttribute('data-tick')) { toggleTick(t.getAttribute('data-tick')); t.setAttribute('aria-checked', String(ticked(t.getAttribute('data-tick')))); if (tab === 'shop') { var keep = window.scrollY; render(); window.scrollTo(0, keep); } return; }
    if (t.hasAttribute('data-day')) { openSheet(dayHtml(+t.getAttribute('data-day'), t.getAttribute('data-slot'))); return; }
    if (t.hasAttribute('data-step')) {
      var k = t.getAttribute('data-step'), d = +t.getAttribute('data-d');
      if (k === 'people') S.people = Math.max(1, Math.min(12, S.people + d)); else S.diets[k] = Math.max(0, Math.min(S.people, (S.diets[k] || 0) + d));
      save(); render(); return;
    }
    if (t.hasAttribute('data-close')) { closeSheet(); return; }
    if (t.hasAttribute('data-swap')) { var p = t.getAttribute('data-swap').split(':'); openSheet(swapHtml(+p[0], p[1])); return; }
    if (t.hasAttribute('data-recipe')) { openSheet(recipeHtml(t.getAttribute('data-recipe'), t.getAttribute('data-back'))); return; }
    if (t.hasAttribute('data-backto')) { openSheet(dayHtml(+t.getAttribute('data-backto'))); return; }
    if (t.hasAttribute('data-pick')) { var q = t.getAttribute('data-pick').split(':'); S.plan[+q[0]][q[1]] = q[2]; save(); openSheet(dayHtml(+q[0])); render(); return; }
    var act = t.getAttribute('data-do');
    if (act === 'copy') { var txt = V.listText(V.shopping(S, by), S); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { t.textContent = 'Copied'; }).catch(function () { t.textContent = 'Could not copy'; }); }
    else if (act === 'reset') { S.ticks = {}; save(); render(); }
    else if (act === 'gen') { if (!confirm('Replace the current plan with a new one?')) return; S.plan = V.makePlan(data, { seed: Date.now() % 100000, diets: S.diets }); S.source = 'generated'; save(); tab = 'plan'; week = 0; render(); }
    else if (act === 'arc') { if (!confirm('Replace the current plan with the ARC 2026 menu?')) return; S.plan = data.plans.arc14.days.map(function (x) { return { b: x.b, l: x.l, d: x.d }; }); S.source = 'arc14'; save(); tab = 'plan'; week = 0; render(); }
  });
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'vStart' && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { S.start = e.target.value; save(); } });
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'vAdd') return; e.preventDefault();
    var n = $('vaName').value.trim(); if (!n) return;
    S.custom = S.custom || []; S.custom.push({ name: n.slice(0, 60), qty: Math.max(0, +$('vaQty').value || 1), unit: '', cat: $('vaCat').value }); save(); render();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('vSheet').hidden) closeSheet(); });
  window.addEventListener('online', function () { if (S) push(); });
  load().then(render).catch(function () { $('vMain').innerHTML = '<p class="v-note">Could not load the recipes. Check the connection and reload.</p>'; });
  window.__vict = { state: function () { return S; }, data: function () { return data; } };
})();
