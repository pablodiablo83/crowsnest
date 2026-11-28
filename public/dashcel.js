// Dashboard Celestial tile (28 Nov 2026): next sun event, moon phase and a small sky picture. Loads the engine on demand; no star data here.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, C = null, timer = null;
  function fix() { try { var f = JSON.parse(localStorage.getItem('cn_fix') || 'null'); if (f && isFinite(f.lat) && isFinite(f.lon)) return f; var m = JSON.parse(localStorage.getItem('cn_celpos') || 'null'); return m && isFinite(m.lat) ? m : null; } catch (e) { return null; } }
  function load(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  function pic(bo, live) {
    var R = 70, cx = 80, cy = 80, o = ['<svg viewBox="0 0 160 160" aria-hidden="true"' + (live ? '' : ' style="opacity:.4"') + '>'];
    function xy(az, alt) { var r = (90 - Math.max(alt, 0)) / 90 * R, a = az * Math.PI / 180; return [cx - r * Math.sin(a), cy - r * Math.cos(a)]; }
    var shade = bo ? (bo.Sun.alt > 0 ? 'rgba(217,163,90,.16)' : bo.Sun.alt > -12 ? 'rgba(95,180,204,.12)' : 'none') : 'none';
    o.push('<circle cx="80" cy="80" r="70" style="fill:' + shade + ';stroke:var(--coast)"/><circle cx="80" cy="80" r="46.7" style="fill:none;stroke:var(--line)"/><circle cx="80" cy="80" r="23.3" style="fill:none;stroke:var(--line)"/><path d="M80 10V150M10 80H150" style="stroke:var(--line);fill:none"/>');
    o.push('<text x="80" y="7" text-anchor="middle" font-size="9" font-weight="700" style="fill:var(--mu)">N</text>');
    if (bo) {
      ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].forEach(function (n) { var b = bo[n]; if (b.alt > 0) { var q = xy(b.az, b.alt); o.push('<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="2.6" style="fill:var(--rest)"/>'); } });
      if (bo.Moon.alt > -2) { var m = xy(bo.Moon.az, bo.Moon.alt), f = bo.Moon.frac; o.push('<circle cx="' + m[0].toFixed(1) + '" cy="' + m[1].toFixed(1) + '" r="6" style="fill:none;stroke:var(--tx);stroke-opacity:.7"/><circle cx="' + m[0].toFixed(1) + '" cy="' + m[1].toFixed(1) + '" r="' + (1 + 5 * f).toFixed(1) + '" style="fill:var(--tx);fill-opacity:.85"/>'); }
      if (bo.Sun.alt > -2) { var s = xy(bo.Sun.az, bo.Sun.alt); o.push('<circle cx="' + s[0].toFixed(1) + '" cy="' + s[1].toFixed(1) + '" r="9" style="fill:none;stroke:var(--acc);stroke-opacity:.5"/><circle cx="' + s[0].toFixed(1) + '" cy="' + s[1].toFixed(1) + '" r="5.5" style="fill:var(--acc)"/>'); }
    }
    o.push('</svg>'); return o.join('');
  }
  function show() {
    var f = fix(), pc = $('celPic'); if (!pc) return;
    if (!f || !C) { pc.innerHTML = pic(null, false); if (!f) { $('celBig').textContent = 'Set a position'; $('celSub').textContent = 'Sun, moon and stars'; } return; }
    var now = new Date(), tz = -now.getTimezoneOffset(), d = C.day(now, f.lat, f.lon, tz), bo = C.bodies(now, f.lat, f.lon), nx = null, nm = null, ms = now.getTime();
    // the next sun event, today or tomorrow (the day window ends at local midnight)
    [['Sunrise', d.sunrise], ['Sunset', d.sunset]].forEach(function (e) { if (e[1] && e[1].getTime() > ms && (!nx || e[1] < nx.t)) nx = { n: e[0], t: e[1] }; });
    if (!nx) { var d2 = C.day(new Date(ms + 864e5), f.lat, f.lon, tz); [['Sunrise', d2.sunrise], ['Sunset', d2.sunset]].forEach(function (e) { if (e[1] && (!nx || e[1] < nx.t)) nx = { n: e[0], t: e[1] }; }); }
    pc.innerHTML = pic(bo, true);
    if (nx) { $('celBig').textContent = nx.n + ' ' + C.fmtShort(nx.t, tz); $('celSub').textContent = '(' + C.hm(nx.t.getTime(), 0) + ' UTC) · Moon ' + Math.round(bo.Moon.frac * 100) + '%'; }
    else { $('celBig').textContent = d.polar === 'day' ? 'Midnight sun' : 'Polar night'; $('celSub').textContent = 'Moon ' + Math.round(bo.Moon.frac * 100) + '%'; }
    $('celCard').setAttribute('aria-label', 'Celestial: ' + $('celBig').textContent + ', ' + $('celSub').textContent);
  }
  function start() { show(); if (!C) load('/celestial/astronomy.min.js?v=1').then(function () { return load('/celestial-core.js?v=1'); }).then(function () { C = window.CNCelFactory(window.Astronomy); show(); }).catch(function () {}); clearInterval(timer); timer = setInterval(show, 60000); }
  if ($('celCard')) start();
})();
