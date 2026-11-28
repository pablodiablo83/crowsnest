// Crow's Nest - Victuals & meal planner storage (28 Nov 2026). One small JSON document (people, diets, the 14-day plan, ticks, custom items)
// kept in the settings table so every phone and the web show the same plan and the same ticks, and it is backed up with data/ on deploy.
// The recipes themselves are static (public/victuals/recipes.json) and the logic is public/victuals-core.js (shared with the page).
// Routes (behind the sign-in gate): GET /api/victuals, PUT /api/victuals (master only; validated and cut down by VICT.clean).
'use strict';
const VICT = require('./public/victuals-core.js');
module.exports = function victuals(app, { getSetting, setSetting, curDevice }) {
  app.get('/api/victuals', (req, res) => {
    res.set('Cache-Control', 'no-store');
    let st = null; try { const raw = getSetting('victuals', ''); st = raw ? JSON.parse(raw) : null; } catch (e) { st = null; }
    res.json({ state: st });
  });
  app.put('/api/victuals', (req, res) => {
    const d = curDevice && curDevice(); if (d && d.role !== 'master') return res.status(403).json({ error: 'only the master can change the meal plan' });
    const body = req.body && req.body.state; if (!body || typeof body !== 'object') return res.status(400).json({ error: 'send { state: {...} }' });
    const st = VICT.clean(body); if (!st.plan.length) return res.status(400).json({ error: 'the plan has no days' });
    st.updated = Date.now();
    setSetting('victuals', JSON.stringify(st));
    res.json({ ok: true, state: st });
  });
};
