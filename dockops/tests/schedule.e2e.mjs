// End-to-end test for the DockOps weekly schedule (Phase 4). Drives the real app in headless Chrome
// through the DevTools protocol (no extra npm packages).
//
//   1. npm run dev -- --port 5199      (in another terminal)
//   2. npm run test:schedule
//
// Env: APP_URL (default http://127.0.0.1:5199), CHROME (default google-chrome).

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5199';
const CHROME = process.env.CHROME ?? 'google-chrome';
const PORT = 9334;
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, 'screenshots');
mkdirSync(SHOTS, { recursive: true });

const SITES = ['site-01', 'site-02', 'site-03', 'site-04', 'site-05'];

// ---------- tiny test runner ----------
let pass = 0;
const fails = [];
function check(cond, msg) {
  if (cond) pass++;
  else {
    fails.push(msg);
    console.log('  ✗ ' + msg);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Chrome + CDP ----------
const profile = mkdtempSync(join(tmpdir(), 'dockops-chrome-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--window-size=1600,1000',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
], { stdio: 'ignore' });

async function targets() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

const page = await targets();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const waiting = new Map();
const pageErrors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) {
    const { res, rej } = waiting.get(m.id);
    waiting.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result);
  } else if (m.method === 'Page.javascriptDialogOpening') {
    send('Page.handleJavaScriptDialog', { accept: true });
  } else if (m.method === 'Runtime.exceptionThrown') {
    pageErrors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    pageErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  }
};
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => waiting.set(id, { res, rej }));
}
async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page eval: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
  return r.result.value;
}
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });

async function go(hash, wait = 1900) {
  await send('Page.navigate', { url: `${APP}/${hash}` });
  await sleep(300);
  await js('location.reload()').catch(() => {});
  await sleep(wait);
}

// ---------- helpers ----------
async function center(expr) {
  return js(`(() => { const el = ${expr}; if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
}
async function mouse(type, p) {
  await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1, pointerType: 'mouse' });
}
async function click(expr, label) {
  const p = await center(expr);
  if (!p) throw new Error('not found: ' + (label ?? expr));
  await mouse('mouseMoved', p);
  await mouse('mousePressed', p);
  await mouse('mouseReleased', p);
  await sleep(200);
}
const D = '[data-testid=sched-drawer]';
const field = (label) => `(() => { const d = document.querySelector('${D}'); const l = [...d.querySelectorAll('label')].find(x => x.querySelector('span')?.textContent.trim().toLowerCase() === ${JSON.stringify(label.toLowerCase())}); return l && l.querySelector('input,textarea'); })()`;
async function setValue(label, value) {
  const ok = await js(`(() => { const el = ${field(label)}; if (!el) return false;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  if (!ok) throw new Error('field not found: ' + label);
  await sleep(60);
}
async function typeInto(label, text) {
  await js(`(() => { const el = ${field(label)}; el.focus(); el.select && el.select(); })()`);
  await send('Input.insertText', { text });
  await sleep(60);
}
const btn = (scope, text) => `[...document.querySelectorAll('${scope} button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`;
const tid = (id) => `document.querySelector('[data-testid="${id}"]')`;
const card = (id) => `document.querySelector('button[data-sched-id="${id}"]')`;
const stored = () => js(`JSON.parse(localStorage.getItem('dockops.data.v1'))`);
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, name), Buffer.from(r.data, 'base64'));
}
// IST calendar maths (same rules as the app)
const ist = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = (iso) => addDays(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7));
const cellOf = async (id) => js(`${card(id)}?.closest('[data-cell]')?.dataset.cell ?? null`);
const strip = (a) => JSON.stringify({ ...a, updatedAt: 0 });
const wfOf = (data, siteId, wf) => data.sites.find((s) => s.id === siteId).workflows[wf];

async function openCard(id) {
  await click(card(id), 'card ' + id);
  const got = await js(`document.querySelector('${D}')?.dataset.schedId`);
  check(got === id, `card ${id} opens its own drawer (got ${got})`);
}
async function closeDrawer() {
  if (await js(`!!document.querySelector('${D}')`)) await click(btn(D, '✕'));
}

try {
  const TODAY = ist();
  const W = monday(TODAY);
  const PREV = addDays(W, -7);
  const NEXT = addDays(W, 7);

  // ---------- 0. migration from v1 data keeps everything ----------
  console.log('\n[0] v1 → v2 migration keeps workflow data and makes a recovery copy');
  await send('Page.navigate', { url: APP });
  await sleep(800);
  await js(`localStorage.clear(); true`);
  await go('#/', 1200);
  const fresh = await stored();
  const v1 = { version: 1, sites: fresh.sites };
  v1.sites[0].workflows.dc[0].notes = 'pre-migration note';
  await js(`localStorage.setItem('dockops.data.v1', ${JSON.stringify(JSON.stringify(v1))}); localStorage.removeItem('dockops.recovery'); true`);
  await go('#/', 1200);
  const mig = await stored();
  check(mig.version === 2, 'stored data upgraded to version 2');
  check(JSON.stringify(mig.sites) === JSON.stringify(v1.sites), 'all sites + workflow records identical after migration');
  check(Array.isArray(mig.schedule) && mig.schedule.length === 0, 'migration adds an empty schedule (nothing invented)');
  check(Object.keys(mig.template).length === 5, 'migration adds a fixed template for 5 sites');
  const rec = await js(`JSON.parse(localStorage.getItem('dockops.recovery'))`);
  check(rec?.data?.version === 1 && rec.data.sites[0].workflows.dc[0].notes === 'pre-migration note', 'untouched v1 copy kept in recovery slot');

  // fresh sample (has last week + this week)
  await js(`localStorage.clear(); true`);
  await go('#/', 1200);

  // ---------- 1. page + navigation ----------
  console.log('[1] Schedule page and week navigation');
  await click(tid('nav-schedule'));
  await sleep(500);
  check((await js('location.hash')).startsWith('#/schedule'), 'home → Weekly schedule link works');
  check((await js(`${tid('schedule-page')}?.dataset.week`)) === W, `opens on current IST week ${W}`);
  let data = await stored();
  check(data.schedule.filter((a) => a.weekId === W).length === 15, '15 activities this week (5 sites × 3)');
  for (const s of data.sites) for (const wf of ['ac', 'dc', 'site']) {
    const a = data.schedule.find((x) => x.weekId === W && x.siteId === s.id && x.wf === wf);
    check(!!a && (await js(`!!${card(a.id)}`)), `card shown for ${s.id} ${wf}`);
    check(a && (await cellOf(a.id)) === `${s.id}:${a.originalDate}`, `${s.id} ${wf} sits in its lane on ${a?.originalDate}`);
  }
  const dayHeads = await js(`[...document.querySelectorAll('[data-testid=schedule-page] .font-mono.uppercase')].map(e => e.textContent).filter(t => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(t))`);
  check(JSON.stringify(dayHeads.slice(0, 5)) === JSON.stringify(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']), `Mon–Fri columns (${dayHeads})`);
  await shot('20-schedule-week.png');
  await click(tid('week-prev'));
  check((await js(`${tid('schedule-page')}?.dataset.week`)) === PREV, 'previous week');
  await click(tid('week-next'));
  await click(tid('week-next'));
  check((await js(`${tid('schedule-page')}?.dataset.week`)) === NEXT, 'next week');
  await click(tid('week-today'));
  check((await js(`${tid('schedule-page')}?.dataset.week`)) === W, 'This week returns to current week');
  await js(`(() => { const el = ${tid('week-pick')}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '${addDays(W, -12)}'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  check((await js(`${tid('schedule-page')}?.dataset.week`)) === monday(addDays(W, -12)), 'date picker jumps to that date’s week');
  await click(tid('week-today'));

  // ---------- 2. scenarios on all 15 activities ----------
  console.log('[2] Early / on time / late / rescheduled on all 5 sites × 3 activities');
  data = await stored();
  const prevBefore = data.schedule.filter((a) => a.weekId === PREV).map(strip);
  const items = data.schedule.filter((a) => a.weekId === W);
  const plan = {};
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    const kind = ['early', 'on_time', 'late', 'resched', 'late'][i % 5];
    plan[a.id] = kind;
    const before = await stored();
    const wfBefore = wfOf(before, a.siteId, a.wf);
    await openCard(a.id);
    if (kind === 'resched') {
      const to = addDays(a.originalDate, 2);
      await click(tid('reschedule-open'));
      await setValue('Revised date', to);
      await typeInto('Reason', `Rain test ${a.siteId}`);
      await click(tid('reschedule-apply'));
      await closeDrawer();
      const after = (await stored()).schedule.find((x) => x.id === a.id);
      check(after.originalDate === a.originalDate && after.originalDay === a.originalDay, `${a.id}: original date kept after reschedule`);
      check(after.revisedDate === to && after.status === 'rescheduled', `${a.id}: revised date ${to} stored, status Rescheduled`);
      check(after.history.length === 1 && after.history[0].from === a.originalDate && after.history[0].to === to && after.history[0].reason === `Rain test ${a.siteId}`, `${a.id}: history entry recorded`);
      check((await cellOf(a.id)) === `${a.siteId}:${a.originalDate}`, `${a.id}: card stays on fixed date ${a.originalDate}`);
      check(await js(`${card(a.id)}.querySelector('[data-role=moved-to]')?.textContent.includes('moved')`), `${a.id}: card says where it moved`);
      // then fly it on the revised date
      await openCard(a.id);
      await click(btn(D, 'Completed'));
      await setValue('Actual flight date', to);
      await click(tid('sched-save'));
      await closeDrawer();
      const done = (await stored()).schedule.find((x) => x.id === a.id);
      check(done.originalDate === a.originalDate && done.revisedDate === to, `${a.id}: plan dates still separate after completion`);
      check((await js(`${card(a.id)}.dataset.timing`)) === 'late', `${a.id}: flown after original date → Late (carried forward)`);
    } else {
      const flight = kind === 'early' ? addDays(a.originalDate, -1) : kind === 'on_time' ? a.originalDate : addDays(a.originalDate, 1);
      await click(btn(D, 'Completed'));
      await setValue('Actual flight date', flight);
      await typeInto('Remarks', `remark ${a.id}`);
      await click(tid('sched-save'));
      await closeDrawer();
      const after = (await stored()).schedule.find((x) => x.id === a.id);
      check(after.status === 'completed' && after.actualFlightDate === flight && after.actualCompletionDate === flight && after.remarks === `remark ${a.id}`, `${a.id}: actual record saved (${kind})`);
      check(after.originalDate === a.originalDate && !after.revisedDate, `${a.id}: original plan untouched`);
      check((await js(`${card(a.id)}.dataset.timing`)) === kind, `${a.id}: board shows timing ${kind}`);
      check((await js(`${card(a.id)}.dataset.status`)) === 'completed', `${a.id}: card status Completed`);
    }
    // flight completion → only the flight stage of THAT workflow
    const now = await stored();
    const wfNow = wfOf(now, a.siteId, a.wf);
    const sa = now.schedule.find((x) => x.id === a.id);
    check(wfNow[0].status === 'completed' && wfNow[0].completedAt === sa.actualFlightDate, `${a.id}: workflow flight stage completed on ${sa.actualFlightDate}`);
    check(wfNow.slice(1).every((x, j) => strip(x) === strip(wfBefore[j + 1])), `${a.id}: later workflow stages unchanged`);
    const others = now.sites.flatMap((s) => Object.entries(s.workflows).filter(([k]) => !(s.id === a.siteId && k === a.wf)).flatMap(([, v]) => v));
    const othersBefore = before.sites.flatMap((s) => Object.entries(s.workflows).filter(([k]) => !(s.id === a.siteId && k === a.wf)).flatMap(([, v]) => v));
    check(JSON.stringify(others) === JSON.stringify(othersBefore), `${a.id}: no other workflow touched`);
  }
  await shot('21-schedule-done.png');

  // ---------- 3. pending past its date (last week) ----------
  console.log('[3] Pending after scheduled date → Not done by plan');
  await click(tid('week-prev'));
  data = await stored();
  for (const s of data.sites) {
    const a = data.schedule.find((x) => x.weekId === PREV && x.siteId === s.id && x.wf === 'site');
    await openCard(a.id);
    await click(btn(D, 'Pending'));
    await setValue('Actual flight date', '');
    await setValue('Completion date', '');
    await click(tid('sched-save'));
    await closeDrawer();
    check((await js(`${card(a.id)}.dataset.timing`)) === 'overdue', `${a.id}: pending after ${a.originalDate} shows Not done by plan`);
    check((await js(`${card(a.id)}.dataset.status`)) === 'pending', `${a.id}: status Pending`);
  }
  await shot('22-schedule-prev.png');

  // ---------- 4. open workflow from schedule ----------
  console.log('[4] Each schedule card opens the right workflow');
  await click(tid('week-today'));
  for (const a of items) {
    await openCard(a.id);
    await click(tid('open-workflow'));
    await sleep(1400);
    const h = await js('location.hash');
    check(h.startsWith(`#/site/${a.siteId}/${a.wf}`), `${a.id}: navigates to ${a.siteId} / ${a.wf} (${h})`);
    const dr = await js(`document.querySelector('[data-testid=drawer]')?.dataset.activityId`);
    check(dr === a.flightActivityId, `${a.id}: workflow opens on its flight stage ${a.flightActivityId} (got ${dr})`);
    await click(`[...document.querySelectorAll('[data-testid=drawer] button')].find(b => b.textContent.trim() === '✕')`);
    const back = `[...document.querySelectorAll('button')].find(b => b.textContent.includes('Schedule'))`;
    check(await js(`!!${back}`), `${a.id}: back button says Schedule`);
    await click(back);
    await sleep(500);
    check((await js(`${tid('schedule-page')}?.dataset.week`)) === W, `${a.id}: back returns to week ${W}`);
  }

  // ---------- 5. new week from previous, history intact ----------
  console.log('[5] Copy previous week; earlier weeks untouched');
  data = await stored();
  const prevSnap = data.schedule.filter((a) => a.weekId === PREV).map(strip);
  const curSnap = data.schedule.filter((a) => a.weekId === W).map(strip);
  check(prevSnap.length === 15 && prevBefore.length === 15, 'previous week still has 15 records');
  await click(tid('week-next'));
  check(await js(`!!${tid('week-empty')}`), 'empty next week offers to create a plan');
  await click(tid('create-previous'));
  data = await stored();
  const nextItems = data.schedule.filter((a) => a.weekId === NEXT);
  check(nextItems.length === 15, `next week: 15 new records (got ${nextItems.length})`);
  for (const n of nextItems) {
    const src = data.schedule.find((a) => a.weekId === W && a.siteId === n.siteId && a.wf === n.wf);
    check(n.originalDate === addDays(src.originalDate, 7) && n.status === 'scheduled' && !n.revisedDate && n.history.length === 0 && !n.actualFlightDate, `${n.id}: copied from last week's ORIGINAL plan, fresh record`);
  }
  check(JSON.stringify(data.schedule.filter((a) => a.weekId === W).map(strip)) === JSON.stringify(curSnap), 'this week records unchanged by copy');
  check(JSON.stringify(data.schedule.filter((a) => a.weekId === PREV).map(strip)) === JSON.stringify(prevSnap), 'last week records unchanged by copy');
  check(!(await js(`!!${tid('week-empty')}`)), 'create banner gone once week is planned');

  // ---------- 6. fixed template edit → new week ----------
  console.log('[6] Fixed schedule editor → create week from template');
  await click(tid('edit-template'));
  await click(`document.querySelector('[data-tpl="site-01:dc:3"]')`);
  await click(tid('template-save'));
  check((await stored()).template['site-01'].dc === 3, 'template saved: site-01 DC on Thu');
  const edited = (await stored()).schedule;
  check(edited.find((a) => a.id === `${NEXT}:site-01:dc`)?.originalDate === addDays(NEXT, 3), 'template change moves untouched upcoming item to Thu');
  check(JSON.stringify(edited.filter((a) => a.weekId === NEXT && a.id !== `${NEXT}:site-01:dc`).map(strip)) === JSON.stringify(nextItems.filter((a) => a.id !== `${NEXT}:site-01:dc`).map(strip)), 'other upcoming items unchanged');
  check(JSON.stringify(edited.filter((a) => a.weekId === W).map(strip)) === JSON.stringify(curSnap), 'worked-on items unchanged by template edit');
  await click(tid('week-today'));
  await click(tid('week-next'));
  await openCard(`${NEXT}:site-01:dc`);
  await click(tid('open-workflow'));
  await sleep(1600);
  const label = await js(`document.querySelector('[data-role=plan-date][data-for=dc]')?.textContent`);
  check(label?.includes(String(Number(addDays(NEXT, 3).slice(8))).padStart(2, '0')), `node map shows same date as calendar (${label})`);
  await go(`#/schedule/${NEXT}`, 1500);
  await click(tid('week-next'));
  await click(tid('create-template'));
  data = await stored();
  const W3 = addDays(W, 14);
  check(data.schedule.filter((a) => a.weekId === W3).length === 15, 'week +2 created from fixed schedule (15)');
  check(data.schedule.find((a) => a.id === `${W3}:site-01:dc`)?.originalDate === addDays(W3, 3), 'site-01 DC planned Thu as per template');
  check(data.schedule.find((a) => a.id === `${W3}:site-01:dc`)?.originalDay === 'Thu', 'original day stored as Thu');

  // ---------- 7. refresh ----------
  console.log('[7] Reload keeps everything');
  const beforeReload = await stored();
  await go(`#/schedule/${W}`, 1500);
  const afterReload = await stored();
  check(JSON.stringify(afterReload) === JSON.stringify(beforeReload), 'stored data identical after reload');
  for (const a of items) {
    const sa = afterReload.schedule.find((x) => x.id === a.id);
    check((await js(`${card(a.id)}?.dataset.status`)) === 'completed' && (await cellOf(a.id)) === `${a.siteId}:${sa.originalDate}`, `${a.id}: still completed and in place after reload`);
    if (plan[a.id] === 'resched') check(await js(`!!${card(a.id)}.querySelector('[data-role=moved-to]')`), `${a.id}: move note still shown after reload`);
  }

  // ---------- 8. export / import ----------
  console.log('[8] Backup export and import');
  const dl = mkdtempSync(join(tmpdir(), 'dockops-dl-'));
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  await click(btn('[data-testid=schedule-page]', 'Data ▾'));
  await click(btn('[data-testid=schedule-page]', 'Export backup (.json)'));
  await sleep(1200);
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync(dl).filter((f) => f.endsWith('.json'));
  check(files.length === 1 && files[0] === `dockops-backup-${TODAY}.json`, `backup file downloaded (${files})`);
  const exported = JSON.parse(readFileSync(join(dl, files[0]), 'utf8'));
  const { exportedAt, app, ...exportBody } = exported;
  check(!!exportedAt && app === 'dockops', 'export has timestamp');
  check(JSON.stringify(exportBody) === JSON.stringify(afterReload), 'export contains exactly the stored data');
  const anyNote = exported.sites.some((s) => Object.values(s.workflows).flat().some((a) => a.waitingFor));
  check(exported.schedule.some((a) => a.history.length) && exported.schedule.some((a) => a.actualFlightDate) && anyNote && exported.template, 'export includes schedule history, actual dates, workflow dependencies, template');

  // reset (with recovery copy), then import
  await click(btn('[data-testid=schedule-page]', 'Data ▾'));
  await click(btn('[data-testid=schedule-page]', 'Reset to sample data'));
  await sleep(300);
  check(JSON.stringify(await stored()) !== JSON.stringify(afterReload), 'reset changed data');
  check((await js(`JSON.parse(localStorage.getItem('dockops.recovery')).reason`)) === 'Before reset to sample data', 'reset kept a recovery copy');

  const doc = await send('DOM.getDocument', {});
  const q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-testid=import-file]' });
  // bad file first: nothing changes
  const bad = join(dl, 'bad.json');
  writeFileSync(bad, JSON.stringify({ version: 2, sites: [{ id: 'x' }] }));
  const beforeBad = await stored();
  await send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [bad] });
  await sleep(600);
  check(JSON.stringify(await stored()) === JSON.stringify(beforeBad), 'invalid backup rejected, data unchanged');
  const doc2 = await send('DOM.getDocument', {});
  const q2 = await send('DOM.querySelector', { nodeId: doc2.root.nodeId, selector: '[data-testid=import-file]' });
  await send('DOM.setFileInputFiles', { nodeId: q2.nodeId, files: [join(dl, files[0])] });
  await sleep(800);
  check(JSON.stringify(await stored()) === JSON.stringify(afterReload), 'import restores the exported data exactly');
  await go(`#/schedule/${W}`, 1500);
  check((await js(`document.querySelectorAll('button[data-sched-id]').length`)) >= 15, 'board renders after import + reload');
  rmSync(dl, { recursive: true, force: true });

  // ---------- 9. approved views still there ----------
  console.log('[9] Approved home + site map unchanged');
  await go('#/', 1200);
  check((await js(`document.querySelectorAll('[role=button]').length`)) === 5, 'home still has 5 dock cards');
  await go('#/site/site-01', 2200);
  check((await js(`document.querySelectorAll('[data-node]').length`)) === 21, 'site map still has 21 stage nodes');

  // ---------- 10. add a new dock ----------
  console.log('[10] Add dock');
  await go('#/', 1200);
  const beforeAdd = await stored();
  await click(tid('add-dock'));
  check(await js(`document.body.textContent.includes('Add new dock')`), 'Add dock opens the new-dock form');
  // duplicate dock name is refused
  await js(`(() => { const el = [...document.querySelectorAll('input')].find(i => i.value === 'DOCK-06'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'DOCK-01'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(100);
  await click(tid('site-save'));
  check(await js(`!!${tid('site-err')}`), 'duplicate dock name refused');
  check((await stored()).sites.length === 5, 'nothing added on error');
  await js(`(() => { const el = [...document.querySelectorAll('input')].find(i => i.value === 'DOCK-01'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'DOCK-06'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await js(`(() => { const el = [...document.querySelectorAll('input')].find(i => i.value === 'Site 06'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'Pune Solar'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await js(`(() => { const el = document.querySelector('[role=dialog] select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, 'Maharashtra'); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(100);
  await click(tid('site-save'));
  const added = await stored();
  const s6 = added.sites.find((s) => s.id === 'site-06');
  check(added.sites.length === 6 && !!s6, 'site-06 added');
  check(s6?.dockName === 'DOCK-06' && s6.siteName === 'Pune Solar' && s6.state === 'Maharashtra', 'new dock has entered name / state');
  check(s6 && s6.workflows.ac.length === 7 && s6.workflows.dc.length === 8 && s6.workflows.site.length === 6 && Object.values(s6.workflows).flat().every((a) => a.status === 'not_started'), 'new dock has 7/8/6 stages, all Not Started');
  check(JSON.stringify(added.sites.slice(0, 5)) === JSON.stringify(beforeAdd.sites), 'existing docks untouched');
  check(JSON.stringify(added.schedule) === JSON.stringify(beforeAdd.schedule), 'existing schedule records untouched');
  check(!!added.template['site-06'], 'new dock gets a fixed-schedule slot');
  check((await js(`document.querySelectorAll('[role=button]').length`)) === 6, 'home shows 6 dock cards');
  await go('#/site/site-06', 2200);
  check((await js(`document.querySelectorAll('[data-node]').length`)) === 21, 'new dock map has 21 nodes');
  await go(`#/schedule/${W}`, 1500);
  check(await js(`!!${tid('week-empty')}`), 'schedule offers to add the new dock’s 3 activities');
  await click(tid('create-template'));
  const withNew = await stored();
  check(withNew.schedule.filter((a) => a.weekId === W && a.siteId === 'site-06').length === 3, 'new dock gets 3 activities this week');
  check(withNew.schedule.filter((a) => a.weekId === W && a.siteId !== 'site-06').map(strip).join() === added.schedule.filter((a) => a.weekId === W).map(strip).join(), 'other activities this week unchanged');
  await go('#/', 1200);
  check((await stored()).sites.length === 6, 'new dock survives reload');

  check(pageErrors.length === 0, `no page errors (${pageErrors.slice(0, 3).join(' | ')})`);
} catch (e) {
  fails.push('CRASH: ' + e.message);
  console.error(e);
} finally {
  console.log(`\n${pass} passed, ${fails.length} failed`);
  if (fails.length) console.log(fails.map((f) => ' - ' + f).join('\n'));
  console.log(`Screenshots: ${SHOTS}`);
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
  process.exit(fails.length ? 1 : 0);
}
