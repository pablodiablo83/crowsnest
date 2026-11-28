// Crow's Nest Celestial: pure functions over the Astronomy Engine (MIT, bundled as celestial/astronomy.min.js) and the star data.
// Browser: window.CNCelFactory(Astronomy) after the engine is loaded. Node (server assistant, tests): require('./public/celestial-core.js')(require('astronomy-engine')).
// Positions are the observer's own: lat north positive, lon east positive. Altitudes include standard refraction ('normal'); stars are
// precessed from J2000 to the date (proper motion, nutation and aberration are ignored: well under an arcminute for these stars).
// It is an aid. For a real sight use the Nautical Almanac.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory; else root.CNCelFactory = factory; })(this, function (A) {
  'use strict';
  var NAV = ['Alpheratz', 'Ankaa', 'Schedar', 'Diphda', 'Achernar', 'Hamal', 'Acamar', 'Menkar', 'Mirfak', 'Aldebaran', 'Rigel', 'Capella', 'Bellatrix', 'Elnath', 'Alnilam', 'Betelgeuse', 'Canopus', 'Sirius', 'Adhara', 'Procyon', 'Pollux', 'Avior', 'Suhail', 'Miaplacidus', 'Alphard', 'Regulus', 'Dubhe', 'Denebola', 'Gienah', 'Acrux', 'Gacrux', 'Alioth', 'Spica', 'Alkaid', 'Hadar', 'Menkent', 'Arcturus', 'Rigil Kentaurus', 'Zubenelgenubi', 'Kochab', 'Alphecca', 'Antares', 'Atria', 'Sabik', 'Shaula', 'Rasalhague', 'Eltanin', 'Kaus Australis', 'Vega', 'Nunki', 'Altair', 'Peacock', 'Deneb', 'Enif', 'Alnair', 'Fomalhaut', 'Markab'];
  var PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  var RAD = Math.PI / 180;
  function obsOf(lat, lon) { return new A.Observer(lat, lon, 0); }
  function toHor(rot, when, obs, raDeg, decDeg) {
    var ra = raDeg * RAD, de = decDeg * RAD, v = new A.Vector(Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de), when);
    var eq = A.EquatorFromVector(A.RotateVector(rot, v)), h = A.Horizon(when, obs, eq.ra, eq.dec, 'normal');
    return { az: h.azimuth, alt: h.altitude };
  }
  // every star above (or just below) the horizon: [{ hip, mag, az, alt, name }]
  function stars(data, when, lat, lon, minAlt) {
    var obs = obsOf(lat, lon), rot = A.Rotation_EQJ_EQD(when), out = [], i, s, h, lim = minAlt == null ? -1 : minAlt;
    for (i = 0; i < data.stars.length; i++) { s = data.stars[i]; h = toHor(rot, when, obs, s[0], s[1]); if (h.alt < lim) continue; out.push({ hip: s[3], mag: s[2], az: h.az, alt: h.alt, name: data.names[s[3]] || '' }); }
    return out;
  }
  // constellation segments with both ends above the horizon: [[az1, alt1, az2, alt2]]
  function lines(lineData, when, lat, lon) {
    var obs = obsOf(lat, lon), rot = A.Rotation_EQJ_EQD(when), out = [], cache = {}, i, l, a, b;
    function pt(ra, dec) { var k = ra + ',' + dec; return cache[k] || (cache[k] = toHor(rot, when, obs, ra, dec)); }
    for (i = 0; i < lineData.lines.length; i++) { l = lineData.lines[i]; a = pt(l[0], l[1]); b = pt(l[2], l[3]); if (a.alt > 0 && b.alt > 0) out.push([a.az, a.alt, b.az, b.alt]); }
    return out;
  }
  function moonName(deg) {
    var d = ((deg % 360) + 360) % 360;
    return d < 22.5 || d >= 337.5 ? 'New moon' : d < 67.5 ? 'Waxing crescent' : d < 112.5 ? 'First quarter' : d < 157.5 ? 'Waxing gibbous' : d < 202.5 ? 'Full moon' : d < 247.5 ? 'Waning gibbous' : d < 292.5 ? 'Last quarter' : 'Waning crescent';
  }
  // Sun, Moon and the five bright planets now
  function bodies(when, lat, lon) {
    var obs = obsOf(lat, lon), out = {}, names = ['Sun', 'Moon'].concat(PLANETS), i, b, eq, h;
    for (i = 0; i < names.length; i++) { b = names[i]; eq = A.Equator(b, when, obs, true, true); h = A.Horizon(when, obs, eq.ra, eq.dec, 'normal'); out[b] = { az: h.azimuth, alt: h.altitude, mag: (b === 'Sun' || b === 'Moon') ? null : A.Illumination(b, when).mag }; }
    var ph = A.MoonPhase(when); out.Moon.phase = ph; out.Moon.frac = A.Illumination('Moon', when).phase_fraction; out.Moon.name = moonName(ph); out.Moon.waxing = ph < 180;
    return out;
  }
  // events in the observer's calendar day containing `when` (tzMin = minutes east of UTC on that day); null = does not happen that day (or never: polar)
  function day(when, lat, lon, tzMin) {
    var obs = obsOf(lat, lon), ms = when.getTime(), start = Math.floor((ms + tzMin * 60000) / 864e5) * 864e5 - tzMin * 60000, t0 = new Date(start), end = start + 864e5, o = { start: t0, end: new Date(end) };
    function inDay(r) { if (!r) return null; var d = r.date || r.time && r.time.date || r; return d.getTime() < end ? d : null; }
    function rs(b, dir) { return inDay(A.SearchRiseSet(b, obs, dir, t0, 1)); }
    function alt(dir, a) { return inDay(A.SearchAltitude('Sun', obs, dir, t0, 1, a)); }
    o.sunrise = rs('Sun', +1); o.sunset = rs('Sun', -1);
    var tr = A.SearchHourAngle('Sun', obs, 0, t0); o.transit = tr && tr.time.date.getTime() < end ? tr.time.date : null;
    o.transitAlt = tr ? tr.hor.altitude : null;
    o.civil = { begin: alt(+1, -6), end: alt(-1, -6) }; o.nautical = { begin: alt(+1, -12), end: alt(-1, -12) }; o.astro = { begin: alt(+1, -18), end: alt(-1, -18) };
    o.moonrise = rs('Moon', +1); o.moonset = rs('Moon', -1);
    var sun = A.Equator('Sun', new Date(start + 432e5), obs, true, true), h = A.Horizon(new Date(start + 432e5), obs, sun.ra, sun.dec, 'normal');
    o.polar = (!o.sunrise && !o.sunset) ? (A.Horizon(new Date(o.transit ? o.transit.getTime() : start + 432e5), obs, sun.ra, sun.dec, 'normal').altitude > 0 ? 'day' : 'night') : null;
    o.dayLengthMin = o.sunrise && o.sunset ? Math.round((o.sunset.getTime() - o.sunrise.getTime()) / 60000) : null;
    return o;
  }
  function nextMoons(when) {
    var f = A.SearchMoonPhase(180, when, 40), n = A.SearchMoonPhase(0, when, 40);
    return { full: f ? f.date : null, newMoon: n ? n.date : null };
  }
  // navigational stars above 5 degrees, highest first
  function nav(data, when, lat, lon) {
    var all = stars(data, when, lat, lon, 5), by = {}, out = [];
    all.forEach(function (s) { if (s.name) by[s.name] = s; });
    NAV.forEach(function (n) { if (by[n]) out.push(by[n]); });
    out.sort(function (a, b) { return b.alt - a.alt; });
    return out;
  }
  // '19:57 (19:57 UTC)': the viewer's clock first, UTC in brackets
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms, offMin) { var d = new Date(ms + offMin * 60000); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function fmt(date, tzMin) { return date ? hm(date.getTime(), tzMin) + ' (' + hm(date.getTime(), 0) + ' UTC)' : '-'; }
  function fmtShort(date, tzMin) { return date ? hm(date.getTime(), tzMin) : '-'; }
  return { NAV: NAV, PLANETS: PLANETS, stars: stars, lines: lines, bodies: bodies, day: day, nextMoons: nextMoons, nav: nav, moonName: moonName, fmt: fmt, fmtShort: fmtShort, hm: hm };
});
