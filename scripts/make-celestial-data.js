// Builds public/celestial/stars.json and lines.json from the d3-celestial data (BSD-3-Clause; Hipparcos-derived) so the Celestial page works offline.
// Usage: npm install d3-celestial in a scratch folder, then: node scripts/make-celestial-data.js <path to node_modules/d3-celestial/data>
// stars: [ra_deg, dec_deg, mag, hip] for magnitude <= 5.0 (J2000), names: hip -> proper name for named stars brighter than 4.0, lines: constellation segments [ra,dec,ra,dec].
const fs = require('fs'), path = require('path');
const D = process.argv[2]; if (!D) { console.error('give the d3-celestial data folder'); process.exit(1); }
const out = path.join(__dirname, '../public/celestial');
const stars = JSON.parse(fs.readFileSync(path.join(D, 'stars.6.json'))).features, names = JSON.parse(fs.readFileSync(path.join(D, 'starnames.json'))), lines = JSON.parse(fs.readFileSync(path.join(D, 'constellations.lines.json'))).features, cons = JSON.parse(fs.readFileSync(path.join(D, 'constellations.json'))).features;
const r2 = v => Math.round(v * 100) / 100, ra = x => (x < 0 ? x + 360 : x);
const S = [], N = {};
stars.forEach(f => { const m = f.properties.mag; if (m > 5.0) return; const c = f.geometry.coordinates; S.push([r2(ra(c[0])), r2(c[1]), Math.round(m * 10) / 10, f.id]); const nm = names[f.id]; if (nm && nm.name && m <= 4.0) N[f.id] = nm.name; });
N[3179] = 'Schedar';   // the almanac spelling (the table says Shedar); one of the 57 navigational stars
const L = []; lines.forEach(c => c.geometry.coordinates.forEach(pl => { for (let i = 0; i < pl.length - 1; i++) L.push([r2(ra(pl[i][0])), r2(pl[i][1]), r2(ra(pl[i + 1][0])), r2(pl[i + 1][1])]); }));
const C = cons.map(c => ({ id: c.id, name: c.properties.name })).filter(c => c.name);
fs.writeFileSync(path.join(out, 'stars.json'), JSON.stringify({ epoch: 'J2000', source: 'Hipparcos via d3-celestial (BSD-3-Clause)', stars: S, names: N }));
fs.writeFileSync(path.join(out, 'lines.json'), JSON.stringify({ lines: L }));
console.log('stars', S.length, 'named', Object.keys(N).length, 'line segments', L.length);
