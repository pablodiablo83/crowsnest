// Celestial: sun, moon, twilight and star positions against published almanac values. Pure Node (uses the astronomy-engine package, same source as the bundled browser file).
const fs = require('fs'), path = require('path');
const A = require('astronomy-engine'), C = require('../public/celestial-core.js')(A);
const sd = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/celestial/stars.json'), 'utf8')), ld = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/celestial/lines.json'), 'utf8'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const min = d => d.getUTCHours() * 60 + d.getUTCMinutes();
const near = (d, h, m, tol, label) => { const e = Math.abs(min(d) - (h * 60 + m)); ok(e <= tol, label + ': ' + C.hm(d.getTime(), 0) + ' UTC (expected about ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ', off by ' + e + ' min)'); };
// Greenwich (51.4779 N, 0): published times for the Royal Observatory
let d = C.day(new Date(Date.UTC(2026, 11, 21, 12)), 51.4779, 0, 0);
near(d.sunrise, 8, 4, 2, 'Greenwich sunrise 21 Dec'); near(d.sunset, 15, 53, 2, 'Greenwich sunset 21 Dec');
d = C.day(new Date(Date.UTC(2026, 5, 21, 12)), 51.4779, 0, 0);
near(d.sunrise, 3, 43, 2, 'Greenwich sunrise 21 Jun'); near(d.sunset, 20, 21, 2, 'Greenwich sunset 21 Jun');
ok(d.dayLengthMin > 980 && d.dayLengthMin < 1000, 'Greenwich day length at midsummer is about 16 h 38 m (' + d.dayLengthMin + ' min)');
ok(d.civil.begin && d.nautical.begin && !d.astro.begin, 'at 51.5 N in June there is civil and nautical twilight but no astronomical night');
// solar noon: at lon 0 close to 12:00 (equation of time at the solstice ~ +1.5 min)
near(d.transit, 12, 2, 3, 'solar noon at Greenwich 21 Jun');
// polar day and night
d = C.day(new Date(Date.UTC(2026, 5, 21, 12)), 78, 15, 0); ok(!d.sunrise && !d.sunset && d.polar === 'day', 'Svalbard 21 Jun: midnight sun, no sunset');
d = C.day(new Date(Date.UTC(2026, 11, 21, 12)), 78, 15, 0); ok(!d.sunrise && !d.sunset && d.polar === 'night', 'Svalbard 21 Dec: polar night, no sunrise');
// the local day follows the phone's clock: at UTC-5 the day starts at 05:00 UTC
d = C.day(new Date(Date.UTC(2026, 2, 21, 3)), 40.7, -74, -300);
ok(d.start.getUTCHours() === 5 && d.start.getUTCDate() === 20, 'local-day window starts at local midnight (UTC-5: 05:00 UTC the day before)');
// Moon: the new moon of 6 Jan 2000 18:14 UTC (a standard reference)
const nm = A.SearchMoonPhase(0, new Date(Date.UTC(2000, 0, 1)), 30).date; ok(Math.abs(nm - Date.UTC(2000, 0, 6, 18, 14)) < 6 * 60000, 'new moon 6 Jan 2000 18:14 UTC (engine ' + nm.toISOString().slice(11, 16) + ')');
ok(C.moonName(0) === 'New moon' && C.moonName(90) === 'First quarter' && C.moonName(180) === 'Full moon' && C.moonName(270) === 'Last quarter' && C.moonName(300) === 'Waning crescent', 'moon phase names');
const mm = C.nextMoons(new Date(Date.UTC(2026, 10, 28))); ok(mm.full > Date.UTC(2026, 10, 28) && mm.newMoon > Date.UTC(2026, 10, 28) && mm.full - Date.UTC(2026, 10, 28) < 31 * 864e5, 'next full and new moon are found within a month');
// stars: culmination altitude = 90 - lat + dec. Sirius dec -16.72 at 51.5 N culminates at 21.8 degrees; Polaris altitude is about the latitude
let best = -90; for (let h = 0; h < 24; h += 0.25) { const w = new Date(Date.UTC(2026, 0, 15, h)); const s = C.stars(sd, w, 51.5, 0, -90).find(x => x.name === 'Sirius'); if (s && s.alt > best) best = s.alt; }
ok(Math.abs(best - 21.8) < 0.6, 'Sirius culminates at about 21.8 degrees from 51.5 N (' + best.toFixed(2) + ')');
const pol = C.stars(sd, new Date(Date.UTC(2026, 5, 1, 0)), 40, -30, -90).find(x => x.name === 'Polaris'); ok(pol && Math.abs(pol.alt - 40) < 1.3, 'Polaris is about as high as the latitude (40 N: ' + (pol && pol.alt.toFixed(2)) + ')');
// all 57 navigational stars exist in the data, and about half are above the horizon at any time
const names = new Set(Object.values(sd.names)); ok(C.NAV.length === 57 && C.NAV.every(n => names.has(n)), 'all 57 navigational stars are in the star data');
const nv = C.nav(sd, new Date(Date.UTC(2026, 10, 28, 20, 40)), 25.693, -22.525); ok(nv.length >= 12 && nv.length <= 40 && nv.every((s, i) => i === 0 || nv[i - 1].alt >= s.alt), 'navigational stars up now (' + nv.length + '), highest first');
// chart pieces
const w = new Date(Date.UTC(2026, 10, 28, 20, 40)); const st = C.stars(sd, w, 25.693, -22.525, 0), ls = C.lines(ld, w, 25.693, -22.525), bo = C.bodies(w, 25.693, -22.525);
ok(st.length > 500 && ls.length > 150 && bo.Sun.alt < 0 && bo.Moon.frac >= 0 && bo.Moon.frac <= 1 && C.PLANETS.every(p => isFinite(bo[p].alt) && isFinite(bo[p].mag)), 'sky chart data: ' + st.length + ' stars, ' + ls.length + ' line segments, sun below the horizon at 20:40 UTC');
// time format: phone clock first, UTC in brackets
ok(C.fmt(new Date(Date.UTC(2026, 10, 28, 18, 38)), -300) === '13:38 (18:38 UTC)' && C.fmt(new Date(Date.UTC(2026, 10, 28, 18, 38)), 0) === '18:38 (18:38 UTC)' && C.fmt(null, 0) === '-', 'times read "phone time (UTC)"');
process.exit(fails ? 1 : 0);
