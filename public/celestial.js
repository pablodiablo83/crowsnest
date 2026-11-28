// Celestial page (28 Nov 2026): Sky, Times and Stars from the bundled Astronomy Engine; works offline. Times: phone clock first, UTC in brackets.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var C, SD, LD, pos = null, tab = ls('cn_cel_tab') || 'sky', off = 0, layers = { lines: true, names: true, planets: true };
  try { var L = JSON.parse(ls('cn_cel_layers') || 'null'); if (L) layers = Object.assign(layers, L); } catch (e) {}
  if (['sky', 'times', 'stars'].indexOf(tab) < 0) tab = 'sky';
  function nowMs() { return window.__NOW || Date.now(); }
  function tzMin() { return -new Date(nowMs()).getTimezoneOffset(); }
  function when() { return new Date(nowMs() + off * 60000); }
  function dms(v, pl, mi) { var a = Math.abs(v), d = Math.floor(a), m = (a - d) * 60; if (+m.toFixed(1) >= 60) { d++; m = 0; } return String(d).padStart(pl === 'lon' ? 3 : 2, '0') + '°' + m.toFixed(1).padStart(4, '0') + '′' + (v >= 0 ? pl === 'lon' ? 'E' : 'N' : pl === 'lon' ? 'W' : 'S'); }
  function posTxt() { return dms(pos.lat, 'lat') + ' ' + dms(pos.lon, 'lon'); }
  function deg(v) { return Math.round(v) + '°'; }
  var CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compass(az) { return CARD[Math.round(az / 22.5) % 16]; }
  function azTxt(az) { return String(Math.round(az)).padStart(3, '0') + '° ' + compass(az); }
  function load(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

  // ---- position: this phone's last fix, else the server's last recorded one, else typed in
  function findPos() {
    var f = null; try { f = JSON.parse(ls('cn_fix') || 'null'); } catch (e) {}
    if (f && isFinite(f.lat) && isFinite(f.lon)) return Promise.resolve({ lat: +f.lat, lon: +f.lon, src: 'this phone' });
    try { var m = JSON.parse(ls('cn_celpos') || 'null'); if (m && isFinite(m.lat) && isFinite(m.lon)) return Promise.resolve({ lat: m.lat, lon: m.lon, src: 'entered by hand' }); } catch (e) {}
    return fetch('/api/positions/latest', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) { return p && p.lat != null && isFinite(p.lat) && !p.none ? { lat: +p.lat, lon: +p.lon, src: 'last recorded fix' } : null; }).catch(function () { return null; });
  }

  // ---- SVG pieces (N up, E on the LEFT because you look up; zenith at the centre, horizon at the rim)
  var R = 214, CX = 240, CY = 240;
  function xy(az, alt) { var r = (90 - alt) / 90 * R, a = az * Math.PI / 180; return [CX - r * Math.sin(a), CY - r * Math.cos(a)]; }
  function p2(a) { return a[0].toFixed(1) + ' ' + a[1].toFixed(1); }
  function moonSvg(b, sun, x, y, r) {
    // lit side faces the Sun: draw a full disc dark, then the lit part as a half disc plus an ellipse, rotated toward the Sun's direction on the chart
    var m = xy(b.az, b.alt), s = xy(sun.az, sun.alt), ang = Math.atan2(s[1] - m[1], s[0] - m[0]) * 180 / Math.PI, f = b.frac, k = (1 - 2 * f), rx = Math.abs(k) * r;
    var litSide = 'M0 ' + -r + ' A' + r + ' ' + r + ' 0 0 1 0 ' + r + ' ' + (k > 0 ? 'A' + rx + ' ' + r + ' 0 0 0 0 ' + -r : 'A' + rx + ' ' + r + ' 0 0 1 0 ' + -r) + ' Z';
    return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + ang.toFixed(0) + ')"><circle r="' + r + '" class="cs-moond"/><path d="' + litSide + '" class="cs-moon"/><circle r="' + r + '" class="cs-moono"/></g>';
  }
  function chart(w, opt) {
    var st = C.stars(SD, w, pos.lat, pos.lon, 0), bo = C.bodies(w, pos.lat, pos.lon), o = ['<svg class="c-chart" viewBox="0 0 480 480" role="img" aria-label="' + esc(opt.label) + '">'], i;
    o.push('<circle cx="' + CX + '" cy="' + CY + '" r="' + R + '" class="cs-bg"/>');
    [30, 60].forEach(function (a) { o.push('<circle cx="' + CX + '" cy="' + CY + '" r="' + ((90 - a) / 90 * R) + '" class="cs-ring"/>'); });
    o.push('<path d="M' + CX + ' ' + (CY - R) + 'V' + (CY + R) + 'M' + (CX - R) + ' ' + CY + 'H' + (CX + R) + '" class="cs-ring"/>');
    o.push('<text x="' + CX + '" y="' + (CY - R - 8) + '" class="cs-card">N</text><text x="' + CX + '" y="' + (CY + R + 17) + '" class="cs-card">S</text><text x="' + (CX - R - 12) + '" y="' + (CY + 4) + '" class="cs-card">E</text><text x="' + (CX + R + 12) + '" y="' + (CY + 4) + '" class="cs-card">W</text>');
    if (opt.lines && layers.lines) { var ls2 = C.lines(LD, w, pos.lat, pos.lon), d = ''; for (i = 0; i < ls2.length; i++) d += 'M' + p2(xy(ls2[i][0], ls2[i][1])) + 'L' + p2(xy(ls2[i][2], ls2[i][3])); o.push('<path d="' + d + '" class="cs-ln"/>'); }
    for (i = 0; i < st.length; i++) { var s = st[i]; if (s.alt < 0 || s.mag > 4.8) continue; var q = xy(s.az, s.alt), rr = Math.max(0.7, 3.1 - 0.52 * s.mag); o.push('<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + rr.toFixed(2) + '" class="cs-star" data-star="' + s.hip + '"/>'); }
    if (opt.names && layers.names) for (i = 0; i < st.length; i++) { var t = st[i]; if (t.alt < 3 || !t.name || t.mag > 2.2) continue; var u = xy(t.az, t.alt); o.push('<text x="' + (u[0] + 6).toFixed(1) + '" y="' + (u[1] - 5).toFixed(1) + '" class="cs-nm">' + esc(t.name) + '</text>'); }
    if (opt.nav) opt.nav.forEach(function (n, k) { var v = xy(n.az, n.alt); o.push('<circle cx="' + v[0].toFixed(1) + '" cy="' + v[1].toFixed(1) + '" r="9" class="cs-nav"/><text x="' + v[0].toFixed(1) + '" y="' + (v[1] + 3.5).toFixed(1) + '" class="cs-num">' + (k + 1) + '</text>'); });
    if (opt.planets && layers.planets) C.PLANETS.forEach(function (n) { var b = bo[n]; if (b.alt < 0) return; var q = xy(b.az, b.alt); o.push('<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4" class="cs-planet" data-planet="' + n + '"/><text x="' + (q[0] + 7).toFixed(1) + '" y="' + (q[1] + 4).toFixed(1) + '" class="cs-pl">' + n + '</text>'); });
    if (opt.sunmoon) {
      if (bo.Sun.alt > -2) { var a = xy(bo.Sun.az, Math.max(bo.Sun.alt, 0)); o.push('<circle cx="' + a[0].toFixed(1) + '" cy="' + a[1].toFixed(1) + '" r="13" class="cs-sunr"/><circle cx="' + a[0].toFixed(1) + '" cy="' + a[1].toFixed(1) + '" r="8" class="cs-sun" data-body="Sun"/>'); }
      if (bo.Moon.alt > -2) { var m = xy(bo.Moon.az, Math.max(bo.Moon.alt, 0)); o.push(moonSvg(bo.Moon, bo.Sun, m[0], m[1], 10).replace('<g ', '<g data-body="Moon" ')); }
    }
    o.push('</svg>'); return { svg: o.join(''), bo: bo };
  }
  function whenTxt() { return (off ? (off > 0 ? '+' : '\u2212') + Math.floor(Math.abs(off) / 60) + ' h ' + (Math.abs(off) % 60 ? Math.abs(off) % 60 + ' m ' : '') + '\u00b7 ' : 'Now \u00b7 ') + C.fmt(when(), tzMin()); }
  function chips() { return '<div class="c-chips">' + [['lines', 'Lines'], ['names', 'Names'], ['planets', 'Planets']].map(function (k) { return '<button type="button" class="c-chip" data-layer="' + k[0] + '" aria-pressed="' + !!layers[k[0]] + '">' + k[1] + '</button>'; }).join('') + '</div>'; }

  // ---- tabs
  function skyTab() {
    var w = when(), ch = chart(w, { lines: true, names: true, planets: true, sunmoon: true, label: 'Sky above ' + posTxt() }), bo = ch.bo, mo = bo.Moon;
    return '<div class="c-card">' + ch.svg + chips() + '<p class="c-note" style="margin:0">' + esc(posTxt()) + ' · north up, east on the left, you look up</p></div>' +
      '<div class="c-cols"><div class="c-card"><div class="c-lab">Sun</div><div class="c-big">' + (bo.Sun.alt >= 0 ? 'Up' : 'Below horizon') + '</div><div class="c-small">altitude ' + bo.Sun.alt.toFixed(1) + '° · azimuth ' + azTxt(bo.Sun.az) + '</div></div>' +
      '<div class="c-card"><div class="c-lab">Moon</div><div class="c-big">' + Math.round(mo.frac * 100) + '% lit</div><div class="c-small">' + esc(mo.name) + ' · ' + (mo.alt >= 0 ? 'up, ' + mo.alt.toFixed(1) + '° ' + azTxt(mo.az) : 'below horizon') + '</div></div></div>';
  }
  function band(x0, x1, cls, y, h) { return x1 > x0 ? '<rect x="' + x0.toFixed(1) + '" y="' + y + '" width="' + (x1 - x0).toFixed(1) + '" height="' + h + '" class="' + cls + '"/>' : ''; }
  function timeline(d) {
    var W = 480, s = d.start.getTime(), X = function (t) { return Math.max(0, Math.min(W, (t - s) / 864e5 * W)); };
    var o = ['<svg class="c-tl" viewBox="0 0 480 72" role="img" aria-label="Day and twilight timeline">'];
    o.push(band(0, W, 'tl-night', 8, 26));
    // sample the sun's altitude every 10 minutes to colour the bands (works for polar days too)
    var A = window.Astronomy, obs = new A.Observer(pos.lat, pos.lon, 0), prev = null, i, run = null;
    function cls(h) { return h > -0.833 ? 'tl-day' : h > -6 ? 'tl-civ' : h > -12 ? 'tl-naut' : h > -18 ? 'tl-astro' : 'tl-night'; }
    for (i = 0; i <= 144; i++) { var t = s + i * 600000, eq = A.Equator('Sun', new Date(t), obs, true, true), h = A.Horizon(new Date(t), obs, eq.ra, eq.dec, 'normal').altitude, c = cls(h); if (run && run.c === c) run.e = t; else { if (run) o.push(band(X(run.s), X(run.e), run.c, 8, 26)); run = { s: run ? run.e : t, e: t, c: c }; } }
    if (run) o.push(band(X(run.s), X(run.e), run.c, 8, 26));
    // moon above the horizon: thin bar beneath
    var mr = [], mrun = null; for (i = 0; i <= 144; i++) { var t2 = s + i * 600000, e2 = A.Equator('Moon', new Date(t2), obs, true, true), up = A.Horizon(new Date(t2), obs, e2.ra, e2.dec, 'normal').altitude > 0; if (up && !mrun) mrun = t2; if ((!up || i === 144) && mrun) { o.push(band(X(mrun), X(t2), 'tl-moon', 40, 6)); mrun = null; } }
    for (i = 0; i <= 24; i += 6) o.push('<text x="' + Math.min(W - 12, Math.max(12, i / 24 * W)) + '" y="64" class="tl-tx">' + String(i % 24 === 0 && i ? 24 : i).padStart(2, '0') + ':00</text>');
    var n = nowMs(); if (n >= s && n <= d.end.getTime()) o.push('<line x1="' + X(n).toFixed(1) + '" x2="' + X(n).toFixed(1) + '" y1="2" y2="50" class="tl-now"/>');
    o.push('</svg>'); return o.join('');
  }
  function row(l, d, sub) { return '<div class="c-row"><b>' + l + (sub ? '<small>' + sub + '</small>' : '') + '</b><span>' + (d ? esc(C.fmt(d, tzMin())) : '<span class="c-small">none today</span>') + '</span></div>'; }
  function timesTab() {
    var w = when(), d = C.day(w, pos.lat, pos.lon, tzMin()), bo = C.bodies(w, pos.lat, pos.lon), mo = bo.Moon, nm = C.nextMoons(w), tz = tzMin(), dl = d.dayLengthMin;
    var head = d.polar ? '<p class="c-note">' + (d.polar === 'day' ? 'Midnight sun: the Sun does not set today.' : 'Polar night: the Sun does not rise today.') + '</p>' : '';
    return '<div class="c-card"><div class="c-lab">' + esc(new Date(d.start.getTime() + tz * 60000 + 36e5 * 12).toUTCString().slice(0, 16)) + ' · your day</div>' + timeline(d) + head + '</div>' +
      '<div class="c-card"><div class="c-lab">Sun</div>' + row('Sunrise', d.sunrise) + row('Solar noon', d.transit, d.transitAlt != null ? 'altitude ' + d.transitAlt.toFixed(1) + '°' : '') + row('Sunset', d.sunset) +
      '<div class="c-row"><b>Day length</b><span>' + (dl != null ? Math.floor(dl / 60) + ' h ' + (dl % 60) + ' m' : d.polar === 'day' ? '24 h' : '0 h') + '</span></div></div>' +
      '<div class="c-card"><div class="c-lab">Twilight</div>' + row('Civil begins', d.civil.begin) + row('Civil ends', d.civil.end) + row('Nautical begins', d.nautical.begin, 'horizon and stars both visible') + row('Nautical ends', d.nautical.end) + row('Astronomical begins', d.astro.begin) + row('Astronomical ends', d.astro.end) + '</div>' +
      '<div class="c-card"><div class="c-lab">Moon</div>' + row('Moonrise', d.moonrise) + row('Moonset', d.moonset) + '<div class="c-row"><b>Phase now</b><span>' + esc(mo.name) + ' · ' + Math.round(mo.frac * 100) + '% lit</span></div>' + row('Next full moon', nm.full) + row('Next new moon', nm.newMoon) + '</div>';
  }
  function starsTab() {
    var w = when(), nav = C.nav(SD, w, pos.lat, pos.lon).slice(0, 18), ch = chart(w, { lines: false, names: false, planets: true, sunmoon: true, nav: nav, label: 'Navigational stars above ' + posTxt() }), d = C.day(w, pos.lat, pos.lon, tzMin()), bo = ch.bo;
    var twi = d.nautical.begin || d.nautical.end ? 'Nautical twilight (best for star sights): ' + (d.nautical.end ? 'evening ' + C.fmt(d.nautical.end, tzMin()) : '') + (d.nautical.end && d.nautical.begin ? ', ' : '') + (d.nautical.begin ? 'morning ' + C.fmt(d.nautical.begin, tzMin()) : '') : 'No nautical twilight today.';
    var list = nav.map(function (n, k) { return '<div class="c-row" data-nav="' + esc(n.name) + '"><span class="c-num">' + (k + 1) + '</span><b>' + esc(n.name) + '<small>magnitude ' + n.mag.toFixed(1) + '</small></b><span>' + n.alt.toFixed(0) + '° · ' + azTxt(n.az) + '</span></div>'; }).join('');
    var pl = C.PLANETS.map(function (n) { var b = bo[n]; return '<div class="c-row"><b>' + n + '<small>magnitude ' + (b.mag >= 0 ? '+' : '−') + Math.abs(b.mag).toFixed(1) + '</small></b><span>' + (b.alt > 0 ? b.alt.toFixed(0) + '° · ' + azTxt(b.az) : 'below horizon') + '</span></div>'; }).join('');
    return '<div class="c-card">' + ch.svg + '<p class="c-note" style="margin:0">' + esc(twi) + '</p></div>' +
      '<div class="c-card"><div class="c-lab">Navigational stars up (highest first)</div>' + (list || '<p class="c-note">None above 5°.</p>') + '</div><div class="c-card"><div class="c-lab">Planets</div>' + pl + '</div>';
  }
  function render() {
    var m = $('cMain'); if (!pos) { m.innerHTML = ''; return; }
    m.innerHTML = tab === 'times' ? timesTab() : tab === 'stars' ? starsTab() : skyTab();
    [].forEach.call(document.querySelectorAll('.c-seg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.tab === tab)); });
    $('cSub').textContent = posTxt() + ' · ' + pos.src;
    $('cTime').hidden = false; $('cOff').value = off; $('cWhen').textContent = whenTxt();
  }
  $('cOff').addEventListener('input', function () { off = +this.value; render(); });
  $('cNow').addEventListener('click', function () { off = 0; render(); });
  document.querySelector('.c-seg').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (!b) return; tab = b.dataset.tab; ls('cn_cel_tab', tab); render(); });
  $('cMain').addEventListener('click', function (e) { var b = e.target.closest('[data-layer]'); if (!b) return; layers[b.dataset.layer] = !layers[b.dataset.layer]; ls('cn_cel_layers', JSON.stringify(layers)); render(); });
  $('cSet').onclick = function () { var la = parseFloat($('cLat').value), lo = parseFloat($('cLon').value); if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) { $('cLat').setCustomValidity('x'); $('cLat').focus(); return; } ls('cn_celpos', JSON.stringify({ lat: la, lon: lo })); start(); };
  function start() { findPos().then(function (p) { pos = p; $('cPos').hidden = !!p; if (!p) { $('cTime').hidden = true; $('cSub').textContent = 'No position yet'; $('cMain').innerHTML = ''; return; } render(); setInterval(function () { if (!off && document.visibilityState === 'visible' && !document.activeElement.matches('input')) render(); }, 60000); }); }
  Promise.all([fetch('/celestial/stars.json').then(function (r) { return r.json(); }), fetch('/celestial/lines.json').then(function (r) { return r.json(); })]).then(function (a) { SD = a[0]; LD = a[1]; C = window.CNCelFactory(window.Astronomy); start(); })
    .catch(function () { $('cSub').textContent = 'Could not load the star data. Connect once to save it for offline use.'; });
})();
