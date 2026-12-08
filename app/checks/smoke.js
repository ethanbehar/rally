// The automatic check: open the main screens and a few flows, and fail loudly if any of them crashes or comes up blank.
// Run after `npm run build:web`:  node checks/smoke.js
const A = require('./lib');
const U = '00000000-0000-0000-0000-0000000001';
const pages = ['/', '/social', '/campus', '/you', '/compose?kind=event', '/compose?kind=task', '/compose?kind=pin', '/compose?kind=post', '/notifications', '/friends',
  '/settings', '/wall', '/draw', '/moments', '/shoutouts', '/traditions', '/borrow', '/regulars', '/wrapped', '/account', '/money', '/deals', '/market', '/services', '/schedule', '/list', '/passport', '/town', '/study', '/opportunities', '/greek', '/swap',
  '/class', '/guide', '/safety', '/support', '/verify', '/org/' + U + '03', '/org/new', '/history', '/alumni', '/cash-out', '/home-space', '/rep', '/drop', '/hunt', '/egg-admin', '/egg/Kq7xT2mPa1', '/quest-admin'];
const quiet = (e) => /41[89]|406|Failed to load|net::ERR|favicon|ERR_FAILED/.test(e);
const flows = [
  ['home: my orgs and back', '/', async (p) => { await p.click('text="my orgs"'); await p.waitForTimeout(500); await p.click('text="for you"'); }],
  ['compose: every kind opens', '/compose?kind=task', async (p) => { for (const k of ['event', 'pin', 'post', 'task']) { await p.click(`[role="tab"]:has-text("${k}")`); await p.waitForTimeout(350); } }],
  ['campus: a day of events', '/campus?seg=events', async (p) => { await p.click('[role="tab"] >> nth=2'); await p.waitForTimeout(400); }],
  ['org: the three-dot menu', '/org/' + U + '03', async (p) => { const m = await p.$('[aria-label="More"]'); if (m) { await m.click(); await p.waitForTimeout(500); } }],
  ['settings: notifications', '/settings', async (p) => { await p.click('text="notifications"'); await p.waitForTimeout(500); }],
];
(async () => {
  const bad = [];
  for (const path of pages) {
    try {
      const o = await A.open({ path, wait: 2600 });
      const len = await o.p.evaluate(() => document.body.innerText.trim().length);
      const errs = o.errs.filter((e) => e.startsWith('PE ') && !quiet(e));
      if (errs.length) bad.push(`${path}: ${errs[0].slice(0, 200)}`);
      else if (len < 30) bad.push(`${path}: came up blank`);
      await o.b.close();
    } catch (e) { bad.push(`${path}: ${String(e).slice(0, 160)}`); }
  }
  for (const [name, path, run] of flows) {
    try {
      const o = await A.open({ path, wait: 2600 });
      await run(o.p); await o.p.waitForTimeout(300);
      const errs = o.errs.filter((e) => e.startsWith('PE ') && !quiet(e));
      if (errs.length) bad.push(`${name}: ${errs[0].slice(0, 200)}`);
      await o.b.close();
    } catch (e) { bad.push(`${name}: ${String(e).split('\n')[0].slice(0, 200)}`); }
  }
  console.log(`${pages.length} screens and ${flows.length} flows checked`);
  if (bad.length) { console.error('\nFAILED:\n' + bad.map((b) => ' - ' + b).join('\n')); process.exit(1); }
  console.log('all good'); process.exit(0);
})();
