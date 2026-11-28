// Add to Home Screen (iOS): every page names the Crow's Nest icon and title, the icon files exist, and they load WITHOUT signing in
// (iOS fetches them before any session). Fresh server on 8091. Usage: node tests/api-icons.js
const fs = require('fs'), path = require('path');
const B = process.env.BASE || 'http://localhost:8091', PUB = path.join(__dirname, '../public');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const png = buf => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), sig: buf.slice(1, 4).toString() });
(async () => {
  const pages = fs.readdirSync(PUB).filter(f => f.endsWith('.html'));
  const bad = pages.filter(f => { const s = fs.readFileSync(path.join(PUB, f), 'utf8'); return !/rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png/.test(s) || !/name="apple-mobile-web-app-title" content="Crow's Nest"/.test(s) || !/rel="manifest"/.test(s); });
  ok(!bad.length, pages.length + ' pages all carry the home-screen icon, title and manifest' + (bad.length ? ' - MISSING: ' + bad.join(', ') : ''));
  for (const [u, w] of [['/apple-touch-icon.png', 180], ['/assets/icon-192.png', 192], ['/assets/icon.png', 512]]) {
    const r = await fetch(B + u); const b = Buffer.from(await r.arrayBuffer()); const p = png(b);
    ok(r.status === 200 && /image\/png/.test(r.headers.get('content-type')) && p.sig === 'PNG' && p.w === w && p.h === w, u + ' loads without signing in, PNG ' + w + 'x' + w);
  }
  const mr = await fetch(B + '/manifest.json?v=3'); const m = await mr.json().catch(() => ({}));
  ok(mr.status === 200 && m.name === "Crow's Nest" && m.short_name === "Crow's Nest" && m.start_url === '/' && m.icons.some(i => i.sizes === '180x180'), 'manifest names the app and lists the 180 px icon');
  const lg = await fetch(B + '/login.html'); const t = await lg.text(); ok(lg.status === 200 && /apple-touch-icon/.test(t), 'the sign-in page also carries the icon (people bookmark it first)');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
