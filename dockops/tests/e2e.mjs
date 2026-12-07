// End-to-end test for DockOps. Drives the real app in headless Chrome
// through the DevTools protocol (no extra npm packages).
//
//   1. npm run dev -- --port 5199      (in another terminal)
//   2. npm run test:e2e
//
// Env: APP_URL (default http://127.0.0.1:5199), CHROME (default google-chrome).

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5199';
const CHROME = process.env.CHROME ?? 'google-chrome';
const PORT = 9333;
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, 'screenshots');
mkdirSync(SHOTS, { recursive: true });

// Stage names exactly as the brief lists them.
const STAGES = {
  ac: ['AC Flight', 'Download Images', 'Upload Images to Spectra', 'Share with CAD Team', 'CAD Report Processing', 'Receive AC Report', 'Final Report Upload'],
  dc: ['Drone Flight', 'Download Mapping Data', 'Upload Mapping Data to Spectra', 'Ortho Processing', 'Share Ortho with CAD Team', 'Receive Table Progress', 'Generate DC Report', 'Upload Final Report'],
  site: ['Site Flight', 'Capture Videos', 'Download Videos', 'Run Python Analysis', 'Generate PPE Report', 'Upload Final Report'],
};
const WF_NAME = { ac: 'AC Monitoring', dc: 'DC Mapping', site: 'Site Monitoring' };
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
async function center(expr) {
  return js(`(() => { const el = ${expr}; if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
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
  await sleep(220);
}
async function hover(expr) {
  const p = await center(expr);
  await mouse('mouseMoved', { x: 5, y: 500 });
  await sleep(250);
  await mouse('mouseMoved', p);
  await sleep(450);
}
/** Real keyboard typing into a drawer field (by its label). */
async function typeInto(label, text) {
  await js(`(() => { const el = window.__field(${JSON.stringify(label)}); el.focus(); el.select && el.select(); })()`);
  await send('Input.insertText', { text });
  await sleep(80);
}
/** Date inputs cannot take typed text over CDP; set like a picker does. */
async function setDate(label, value) {
  await js(`(() => {
    const el = window.__field(${JSON.stringify(label)});
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(80);
}
async function installHelpers() {
  await js(`window.__field = (label) => {
    const d = document.querySelector('[data-testid=drawer]');
    const l = [...d.querySelectorAll('label')].find(x => x.querySelector('span')?.textContent.trim().toLowerCase() === label.toLowerCase());
    return l ? l.querySelector('input,textarea,select') : (label === 'link-label' ? d.querySelector('input[placeholder=Label]') : label === 'link-url' ? d.querySelector('input[placeholder^="https"]') : null);
  }; true`);
}
const nodeSel = (id) => `document.querySelector('[data-activity-id="${id}"][data-node] circle')`;
const drawerBtn = (text) => `[...document.querySelectorAll('[data-testid=drawer] button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`;
const stored = () => js(`JSON.parse(localStorage.getItem('dockops.data.v1'))`);
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, name), Buffer.from(r.data, 'base64'));
}
async function brightness(b64) {
  return js(`(async () => {
    const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let m = 0;
    for (let i = 0; i < d.length; i += 4) m = Math.max(m, (d[i] + d[i + 1] + d[i + 2]) / 3);
    return m;
  })()`);
}
const fmtShort = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }).toUpperCase();
const statusOf = (data) => Object.fromEntries(data.sites.flatMap((s) => Object.values(s.workflows).flat().map((a) => [a.id, JSON.stringify(a)])));

try {
  // ---------- 0. fresh start ----------
  console.log('\n[0] Fresh sample data');
  await send('Page.navigate', { url: APP });
  await sleep(800);
  await js(`localStorage.clear(); true`);
  await go('#/', 1500);
  await shot('00-home.png');
  const todayISO = await js(`(() => { const d = new Date(); const p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); })()`);
  const future = (await stored()).sites.flatMap((s) => Object.values(s.workflows).flat()).filter((a) => a.completedAt && a.completedAt > todayISO);
  check(future.length === 0, `no sample completion date after today (${future.map((a) => a.id + '=' + a.completedAt).join(', ')})`);

  // ---------- 1. home cards ----------
  console.log('[1] Home: five dock cards, four fields each');
  const cards = await js(`[...document.querySelectorAll('[role=button]')].map(c => ({
    dock: c.querySelector('.font-mono')?.textContent,
    rows: [...c.querySelectorAll('.space-y-2\\\\.5 > div')].map(r => r.firstChild.textContent),
    text: c.innerText }))`);
  check(cards.length === 5, `5 dock cards (got ${cards.length})`);
  for (const c of cards) {
    check(JSON.stringify(c.rows) === JSON.stringify(['Dock', 'Aircraft', 'Flight']), `${c.dock}: rows are Dock/Aircraft/Flight only (got ${c.rows})`);
    check(!/AC Monitoring|DC Mapping|Site Monitoring|pending|report/i.test(c.text), `${c.dock}: no workflow info on card`);
  }

  // ---------- 2. card click → dock flies to far left ----------
  console.log('[2] Card click opens site, dock lands far left');
  await click(`document.querySelector('[role=button]')`, 'first card');
  await sleep(2000);
  check((await js('location.hash')) === '#/site/site-01', 'card opens #/site/site-01');
  const dock = await js(`(() => { const t = [...document.querySelectorAll('svg text')].find(t => t.textContent === 'DOCK-01'); return t && t.getBoundingClientRect().x; })()`);
  check(dock !== null && dock < 200, `DOCK-01 node on far left (x=${dock})`);

  // ---------- 3. structure of every site map ----------
  console.log('[3] Structure of all five site maps');
  for (const sid of SITES) {
    await go(`#/site/${sid}`);
    await installHelpers();
    const g = await js(`(() => {
      const nodes = [...document.querySelectorAll('[data-node]')].map(n => { const b = n.querySelector('circle').getBoundingClientRect(); return { id: n.dataset.activityId, x: b.x + b.width/2, y: b.y + b.height/2 }; });
      const dockText = [...document.querySelectorAll('svg text')].filter(t => /^DOCK-\\d+$/.test(t.textContent));
      const db = dockText[0]?.getBoundingClientRect();
      const labels = [...document.querySelectorAll('svg text')].map(t => t.textContent).filter(t => /MONITORING|MAPPING/.test(t));
      return { nodes, dockX: db && db.x + db.width/2, dockCount: dockText.length, labels };
    })()`);
    const by = (wf) => g.nodes.filter((n) => n.id.split(':')[1] === wf);
    const [ac, dc, sm] = ['ac', 'dc', 'site'].map(by);
    check(g.dockCount === 1, `${sid}: one dock node, name only`);
    check(ac.length === 7 && dc.length === 8 && sm.length === 6, `${sid}: 7/8/6 nodes (got ${ac.length}/${dc.length}/${sm.length})`);
    const avg = (a) => a.reduce((s, n) => s + n.y, 0) / a.length;
    check(avg(ac) < avg(dc) && avg(dc) < avg(sm), `${sid}: AC top, DC middle, SM bottom`);
    check(g.nodes.every((n) => n.x > g.dockX), `${sid}: every node right of dock`);
    for (const [k, arr] of [['ac', ac], ['dc', dc], ['site', sm]]) {
      check(arr.every((n, i) => i === 0 || n.x > arr[i - 1].x), `${sid}/${k}: flows left → right`);
    }
    check(g.labels.length === 3, `${sid}: three branch labels`);
    // every gradient must be userSpaceOnUse: bounding-box gradients paint nothing on a flat line
    const badGrad = await js(`[...document.querySelectorAll('svg linearGradient')].filter(g => g.getAttribute('gradientUnits') !== 'userSpaceOnUse').map(g => g.id)`);
    check(badGrad.length === 0, `${sid}: all line gradients visible on straight paths (bad: ${badGrad})`);
    // straight DC trunk really paints pixels between dock and first DC node
    const trunkLit = await js(`(async () => {
      const dock = [...document.querySelectorAll('svg text')].find(t => /^DOCK-/.test(t.textContent)).getBoundingClientRect();
      const first = document.querySelector('[data-activity-id$=":dc:flight"][data-node] circle').getBoundingClientRect();
      return { x: Math.round((dock.right + 40 + first.left) / 2), y: Math.round(first.top + first.height / 2) };
    })()`);
    const px = await send('Page.captureScreenshot', { format: 'png', clip: { x: trunkLit.x - 1, y: trunkLit.y - 3, width: 3, height: 7, scale: 1 } });
    check(px.data.length > 0 && (await brightness(px.data)) > 40, `${sid}: DC trunk line is drawn (brightness ${(await brightness(px.data)).toFixed(0)})`);
    await shot(`10-${sid}-map.png`);

    // ---------- 4. every node opens the right details ----------
    for (const wf of ['ac', 'dc', 'site']) {
      for (let i = 0; i < STAGES[wf].length; i++) {
        const id = (await stored()).sites.find((s) => s.id === sid).workflows[wf][i].id;
        await click(nodeSel(id), id);
        const d = await js(`(() => { const d = document.querySelector('[data-testid=drawer]'); return d && { id: d.dataset.activityId, title: d.querySelector('h2').textContent, head: d.querySelector('.font-mono').textContent }; })()`);
        check(d && d.id === id, `click ${id} opens its own drawer (got ${d?.id})`);
        check(d && d.title === STAGES[wf][i], `${id}: title "${STAGES[wf][i]}" (got "${d?.title}")`);
        check(d && d.head.includes(WF_NAME[wf]) && d.head.includes(`${i + 1}/${STAGES[wf].length}`), `${id}: header shows workflow and ${i + 1}/${STAGES[wf].length}`);
        await click(drawerBtn('✕'), 'close');
      }
    }
  }
  console.log(`    clicked ${Object.values(STAGES).flat().length * 5} nodes`);

  // ---------- 5. edits on all five sites, all three workflows ----------
  console.log('[5] Edit one stage per workflow on every site');
  const before = statusOf(await stored());
  const plan = []; // what we changed, to re-check after refresh
  const DATE = '2026-12-05';
  for (const [si, sid] of SITES.entries()) {
    await go(`#/site/${sid}`);
    await installHelpers();
    const site = (await stored()).sites.find((s) => s.id === sid);
    for (const wf of ['ac', 'dc', 'site']) {
      const acts = site.workflows[wf];
      const ci = acts.findIndex((a) => a.status !== 'completed');
      if (ci < 0) continue; // whole workflow already done (site-04 DC)
      const a = acts[ci];
      // AC → completed with date; DC → blocked on CAD; SM → pending on site manager
      const spec =
        wf === 'ac' ? { status: 'Completed', key: 'completed', date: DATE, wait: '' }
        : wf === 'dc' ? { status: 'Blocked', key: 'blocked', wait: 'CAD team' }
        : { status: 'Pending', key: 'pending', wait: 'Site manager' };
      const note = `Test note ${sid} ${wf} #${si}`;
      const link = { label: `Spectra ${sid}`, url: `https://example.com/${sid}/${wf}` };

      await click(nodeSel(a.id), a.id);
      await click(drawerBtn(spec.status), spec.status);
      if (spec.date) await setDate('Completion date', spec.date);
      await typeInto('Waiting for', spec.wait || '');
      if (!spec.wait) await js(`(() => { const el = window.__field('Waiting for'); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; s.call(el,''); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
      await typeInto('Next action', `Next for ${wf}`);
      await typeInto('Notes / remarks', note);
      await typeInto('link-label', link.label);
      await typeInto('link-url', link.url); // not pressing Add: Save must keep it
      await click(drawerBtn('Save'), 'save');
      await sleep(200);
      const saved = await js(`document.querySelector('[data-testid=drawer]').innerText.includes('Saved')`);
      check(saved, `${a.id}: drawer says Saved`);
      await click(drawerBtn('✕'), 'close');
      await sleep(200);

      const n = await js(`(() => { const n = document.querySelector('[data-activity-id="${a.id}"][data-node]'); const l = document.querySelector('[data-role=status-label][data-for="${a.id}"]'); return { status: n.dataset.status, wait: n.dataset.wait || '', label: l.textContent }; })()`);
      check(n.status === spec.key, `${a.id}: node now ${spec.key} (got ${n.status})`);
      check(n.label.includes(spec.status.toUpperCase()), `${a.id}: label says ${spec.status.toUpperCase()} (got "${n.label}")`);
      if (spec.date) check(n.label.includes(fmtShort(spec.date)), `${a.id}: label shows date ${fmtShort(spec.date)} (got "${n.label}")`);
      if (spec.wait) {
        check(n.wait === spec.wait, `${a.id}: waiting tag "${spec.wait}" (got "${n.wait}")`);
        const tag = await js(`[...document.querySelectorAll('svg text')].some(t => t.textContent === 'WAIT · ${spec.wait}')`);
        check(tag, `${a.id}: "WAIT · ${spec.wait}" visible on canvas`);
      }
      plan.push({ sid, wf, ci, id: a.id, spec, note, link });
    }

    // next eligible: AC moved one forward after completing its current stage
    const now = (await stored()).sites.find((s) => s.id === sid);
    for (const wf of ['ac', 'dc', 'site']) {
      const want = now.workflows[wf].findIndex((a) => a.status !== 'completed');
      const cur = await js(`[...document.querySelectorAll('[data-node][data-current=true]')].map(n => n.dataset.activityId).filter(id => id.split(':')[1] === '${wf}')`);
      if (want < 0) check(cur.length === 0, `${sid}/${wf}: all done, no NEXT node`);
      else check(cur.length === 1 && cur[0] === now.workflows[wf][want].id, `${sid}/${wf}: NEXT is stage ${want + 1} (got ${cur})`);
    }

    // blocked stage listed in Needs attention with its dependency
    const dcEdit = plan.find((p) => p.sid === sid && p.wf === 'dc');
    if (dcEdit) {
      await js(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.includes('NEEDS ATTENTION') || b.innerText.includes('Needs attention')); if (!document.querySelector('[data-attention-id]')) b.click(); })()`);
      await sleep(250);
      const att = await js(`document.querySelector('[data-attention-id="${dcEdit.id}"]')?.innerText ?? ''`);
      check(/blocked/i.test(att) && att.includes('Waiting: CAD team'), `${dcEdit.id}: in Needs attention as Blocked, waiting CAD team`);
      // order: red (blocked) items come first
      const first = await js(`document.querySelector('[data-attention-id]')?.innerText ?? ''`);
      check(/blocked|delayed/i.test(first), `${sid}: blocked/delayed items listed first`);
    }

    // hover preview shows date + waiting
    const acEdit = plan.find((p) => p.sid === sid && p.wf === 'ac');
    if (acEdit) {
      await hover(nodeSel(acEdit.id));
      const card = await js(`document.querySelector('.z-30[data-no-pan]')?.innerText ?? ''`);
      check(card.includes(STAGES.ac[acEdit.ci]) && card.includes('05 Dec 2026'), `${acEdit.id}: hover card shows stage and "05 Dec 2026"`);
      await mouse('mouseMoved', { x: 5, y: 500 });
    }
    await shot(`20-${sid}-after-edit.png`);
  }

  // ---------- 6. independence: only the edited stages changed ----------
  console.log('[6] Branch independence');
  const after = statusOf(await stored());
  const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
  const edited = new Set(plan.map((p) => p.id));
  check(changed.length === plan.length && changed.every((k) => edited.has(k)), `only the ${plan.length} edited stages changed (changed: ${changed.length})`);

  // ---------- 7. survive refresh ----------
  console.log('[7] Reload browser, re-check everything');
  for (const p of plan) {
    await go(`#/site/${p.sid}`);
    await installHelpers();
    const st = await js(`document.querySelector('[data-activity-id="${p.id}"][data-node]').dataset.status`);
    check(st === p.spec.key, `after reload ${p.id} still ${p.spec.key} (got ${st})`);
    await click(nodeSel(p.id), p.id);
    const f = await js(`(() => ({
      notes: window.__field('Notes / remarks').value,
      wait: window.__field('Waiting for').value,
      next: window.__field('Next action').value,
      date: window.__field('Completion date').value,
      links: [...document.querySelectorAll('[data-testid=drawer] a')].map(a => ({ label: a.textContent.replace('↗', '').trim(), url: a.href })),
    }))()`);
    check(f.notes === p.note, `after reload ${p.id} notes kept`);
    check(f.next === `Next for ${p.wf}`, `after reload ${p.id} next action kept`);
    check(f.wait === p.spec.wait, `after reload ${p.id} waiting-for kept ("${f.wait}")`);
    check(f.links.length === 1 && f.links[0].url === p.link.url && f.links[0].label === p.link.label, `after reload ${p.id} link kept (${JSON.stringify(f.links)})`);
    if (p.spec.date) check(f.date === p.spec.date, `after reload ${p.id} date ${p.spec.date} (got ${f.date})`);
    if (p.spec.key === 'completed' && !p.spec.date) check(/^\d{4}-\d{2}-\d{2}$/.test(f.date), `${p.id} auto date`);
    await click(drawerBtn('✕'), 'close');
  }

  // ---------- 8. auto date uses local day ----------
  console.log('[8] Completed without a date gets today (local)');
  await go('#/site/site-02');
  await installHelpers();
  const s2 = (await stored()).sites.find((s) => s.id === 'site-02');
  const dcCur = s2.workflows.dc.find((a) => a.status !== 'completed' && a.status !== 'blocked') ?? s2.workflows.dc[1];
  await click(nodeSel(dcCur.id));
  await click(drawerBtn('Completed'));
  await setDate('Completion date', '');
  await click(drawerBtn('Save'));
  const today = await js(`(() => { const d = new Date(); const p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); })()`);
  const got = (await stored()).sites.find((s) => s.id === 'site-02').workflows.dc.find((a) => a.id === dcCur.id).completedAt;
  check(got === today, `auto completion date is local today ${today} (got ${got})`);
  await click(drawerBtn('✕'));

  // ---------- 9. unsaved edits are not lost silently ----------
  console.log('[9] Unsaved-change guard');
  await click(nodeSel(s2.workflows.ac[0].id));
  await typeInto('Notes / remarks', 'draft that should prompt');
  let dialogs = 0;
  const orig = ws.onmessage;
  ws.onmessage = (ev) => { if (JSON.parse(ev.data).method === 'Page.javascriptDialogOpening') dialogs++; orig(ev); };
  await click(drawerBtn('✕'));
  ws.onmessage = orig;
  check(dialogs === 1, `closing with unsaved edits asks first (dialogs: ${dialogs})`);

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
