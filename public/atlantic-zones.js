// Atlantic "Zones" tab (29 Nov 2026, Pabs: the ARC 2026 forecast-zone GPX as another tab in Atlantic).
// Draws the zone grid from the bundled GPX (atlantic/zones.gpx: track lines + label waypoints, SEGELWOLF) and colours each zone
// by the forecast mean wind at the chosen time; tap a zone for its bulletin. Numbers come from atlantic.js (CNZones.ready), the same
// zoneStat as the chart, so this tab, the chart's side panel and the table always agree. Schematic grid, not a chart: land is on the chart view.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const Z = { api: null, boat: null, sel: null, t: 0, gpx: null, gpxErr: false };
  // map extent (degrees) -> SVG units: 10 per degree
  const LON0 = -65, LON1 = -9, LAT0 = 4, LAT1 = 32, K = 10, W = (LON1 - LON0) * K, H = (LAT1 - LAT0) * K;
  const X = lo => (lo - LON0) * K, Y = la => (LAT1 - la) * K;

  function loadGpx() {
    return fetch('/atlantic/zones.gpx').then(r => { if (!r.ok) throw new Error('gpx ' + r.status); return r.text(); }).then(txt => {
      const doc = new DOMParser().parseFromString(txt, 'application/xml'); if (doc.querySelector('parsererror')) throw new Error('bad gpx');
      Z.gpx = {
        lines: [...doc.getElementsByTagName('trk')].map(t => [...t.getElementsByTagName('trkpt')].map(p => [+p.getAttribute('lat'), +p.getAttribute('lon')])).filter(l => l.length > 1),
        wpts: [...doc.getElementsByTagName('wpt')].map(w => ({ lat: +w.getAttribute('lat'), lon: +w.getAttribute('lon'), name: (w.getElementsByTagName('name')[0] || {}).textContent || '' }))
      };
    }).catch(() => { Z.gpxErr = true; });
  }
  function nearestNow() { const ts = Z.api.times, n = Date.now(); let best = 0, bd = 1e18; ts.forEach((s, i) => { const d = Math.abs(new Date(s) - n); if (d < bd) { bd = d; best = i; } }); return best; }

  function map() {
    const a = Z.api, o = [`<svg class="zn-map" viewBox="0 0 ${W} ${H}" role="group" aria-label="Forecast zones ${esc(Z.api.tLabel(new Date(a.times[Z.t])))}">`];
    for (let la = 5; la <= 30; la += 5) o.push(`<line x1="0" x2="${W}" y1="${Y(la)}" y2="${Y(la)}" class="zn-g"/><text x="3" y="${Y(la) - 3}" class="zn-gt">${la}°N</text>`);
    for (let lo = -60; lo <= -10; lo += 10) o.push(`<line y1="0" y2="${H}" x1="${X(lo)}" x2="${X(lo)}" class="zn-g"/><text x="${X(lo) + 3}" y="${H - 4}" class="zn-gt">${-lo}°W</text>`);
    a.zones.forEach(z => {
      const s = a.stat(z, Z.t); if (!s) return;
      const cls = 'zn-z' + (Z.sel === z.id ? ' sel' : '') + (Z.boat && a.zoneAt(Z.boat[0], Z.boat[1]) === z ? ' boat' : '');
      o.push(`<g class="${cls}" data-z="${z.id}" tabindex="0" role="button" aria-label="Zone ${z.id}, wind ${esc(a.windTxt(s))} knots, gusts ${Math.round(s.gust)}"><rect x="${X(z.w).toFixed(1)}" y="${Y(z.n).toFixed(1)}" width="${((z.e - z.w) * K).toFixed(1)}" height="${((z.n - z.s) * K).toFixed(1)}" style="fill:${a.css(a.colour('wind', s.wmean))}"/>` +
        `<text x="${X((z.w + z.e) / 2).toFixed(1)}" y="${(Y((z.n + z.s) / 2) - 3).toFixed(1)}" class="zn-id">${z.id}</text><text x="${X((z.w + z.e) / 2).toFixed(1)}" y="${(Y((z.n + z.s) / 2) + 11).toFixed(1)}" class="zn-w">${Math.round(s.wmean)}</text></g>`);
    });
    if (Z.gpx) {
      Z.gpx.lines.forEach(l => o.push(`<polyline points="${l.map(p => X(p[1]).toFixed(1) + ',' + Y(p[0]).toFixed(1)).join(' ')}" class="zn-ln"/>`));
    }
    [a.start, a.finish].forEach((p, i) => o.push(`<circle cx="${X(p.lon).toFixed(1)}" cy="${Y(p.lat).toFixed(1)}" r="3.5" class="zn-pt"/><text x="${(X(p.lon) + 6).toFixed(1)}" y="${(Y(p.lat) + (i ? 14 : -6)).toFixed(1)}" class="zn-pl">${i ? 'Rodney Bay' : 'Las Palmas'}</text>`));
    if (Z.boat) o.push(`<circle cx="${X(Z.boat[1]).toFixed(1)}" cy="${Y(Z.boat[0]).toFixed(1)}" r="6" class="zn-boat"/>`);
    o.push('</svg>'); return o.join('');
  }
  function bulletin(z) {
    const a = Z.api, s = a.stat(z, Z.t); if (!s) return '';
    const rows = []; for (let t = Z.t; t < a.times.length && rows.length < 8; t += 2) { const r = a.stat(z, t); if (r) rows.push(`<tr><td>${esc(a.tLabel(new Date(a.times[t])))}</td><td>${esc(a.windTxt(r))}</td><td>${Math.round(r.gust)}</td><td>${esc(a.seaTxt(r))}</td><td>${esc(a.rainTxt(r))}</td></tr>`); }
    return `<section class="zn-card"><div class="zn-lab">Zone ${esc(z.id)} · ${z.s}–${z.n}°N · ${-z.e}–${-z.w}°W</div>
      <div class="zn-big"><b>${esc(a.windTxt(s))}</b><span> kn · gusts ${Math.round(s.gust)}</span></div>
      <div class="zn-trio"><div><span>Sea</span><b>${esc(a.seaTxt(s))} m</b></div><div><span>Swell</span><b>${esc(a.swellTxt(s))}</b></div><div><span>Rain</span><b>${esc(a.rainTxt(s) || 'none')}</b></div></div>
      <div class="zn-tb"><table><thead><tr><th>Time</th><th>Wind kn</th><th>Gust</th><th>Sea m</th><th>Rain</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>`;
  }
  function table() {
    const a = Z.api; return `<section class="zn-card"><div class="zn-lab">All zones</div><div class="zn-tb"><table><thead><tr><th>Zone</th><th>Wind kn</th><th>Gust</th><th>Sea m</th><th>Rain</th></tr></thead><tbody>` +
      a.zones.map(z => { const s = a.stat(z, Z.t); return s ? `<tr data-z="${z.id}"${Z.sel === z.id ? ' class="cur"' : ''}><td><b>${z.id}</b></td><td><span class="sw" style="background:${a.css(a.colour('wind', s.wmean))}"></span>${esc(a.windTxt(s))}</td><td>${Math.round(s.gust)}</td><td>${esc(a.seaTxt(s))}</td><td>${esc(a.rainTxt(s))}</td></tr>` : ''; }).join('') + '</tbody></table></div></section>';
  }
  function render() {
    const el = $('zones'); if (!el || el.hidden) return; const a = Z.api;
    if (!a) { el.innerHTML = '<div class="ah-top"><a class="ah-back" href="/">‹ Dashboard</a></div><div class="ah-card ah-empty"><b>Loading forecast…</b></div>'; return; }
    const bz = Z.boat ? a.zoneAt(Z.boat[0], Z.boat[1]) : null, sel = Z.sel ? a.zones.find(z => z.id === Z.sel) : null;
    el.innerHTML = `<div class="ah-top"><a class="ah-back" href="/">‹ Dashboard</a><button class="ah-night" id="znAhead">Now and ahead</button><button class="ah-night" id="znChart">Chart</button></div>
      <h2 class="zn-h">Forecast zones</h2>
      <div class="zn-time"><button id="znPrev" aria-label="Earlier" ${Z.t <= 0 ? 'disabled' : ''}>‹</button><div id="znWhen">${esc(a.tLabel(new Date(a.times[Z.t])))}</div><button id="znNext" aria-label="Later" ${Z.t >= a.times.length - 1 ? 'disabled' : ''}>›</button><button id="znNow">Now</button></div>
      ${Z.gpxErr ? '<p class="ah-note">The zone grid file did not load; the colours still show the forecast.</p>' : ''}
      <div class="zn-mapw">${map()}</div>
      <p class="zn-leg">Colour = mean wind in the zone (knots, same scale as the chart)${bz ? ' · your zone: <b>' + esc(bz.id) + '</b>' : ''}. Tap a zone.</p>
      ${sel ? bulletin(sel) : ''}${table()}
      <p class="ah-note">Zones from the ARC 2026 forecast-zone file (SEGELWOLF). Model forecast, 2° grid; wind ranges are the middle 70% of the zone's grid points. Check against official forecasts.</p>`;
    wire(el);
  }
  function pick(id) { Z.sel = id; render(); const e = $('zones'); if (e) { const c = e.querySelector('.zn-card'); if (c && id) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
  function wire(el) {
    el.querySelectorAll('[data-z]').forEach(n => { n.onclick = () => pick(n.dataset.z); n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(n.dataset.z); } }; });
    const step = d => { Z.t = Math.max(0, Math.min(Z.api.times.length - 1, Z.t + d)); render(); };
    $('znPrev').onclick = () => step(-1); $('znNext').onclick = () => step(1); $('znNow').onclick = () => { Z.t = nearestNow(); render(); };
    $('znAhead').onclick = () => { show(false); if (window.CNAhead) CNAhead.show(true); }; $('znChart').onclick = () => show(false);
  }
  function show(on) {
    const el = $('zones'); if (!el) return;
    if (on && window.CNAhead && $('ahead') && !$('ahead').hidden) CNAhead.show(false);
    el.hidden = !on; document.body.classList.toggle('ahead-on', on);
    if (on) { render(); el.scrollTop = 0; } else window.dispatchEvent(new Event('resize'));
  }
  window.CNZones = {
    ready(api) { Z.api = api; Z.boat = api.boat(); if (!Z.t || Z.t >= api.times.length) Z.t = nearestNow(); loadGpx().then(render); render(); },
    boat(b) { Z.boat = b; render(); },
    show
  };
  document.addEventListener('DOMContentLoaded', () => { const b = $('bZones'); if (b) b.onclick = () => show(true); });
})();
