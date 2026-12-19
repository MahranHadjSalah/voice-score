// VoiceScore product demo — automated recording of the REAL running application.
//
//   node demo/record-demo.mjs                 -> records and writes demo/demo-video.mp4
//   SCENES=intro,admin node record-demo.mjs   -> run a subset (debugging)
//   NO_RECORD=1 node record-demo.mjs          -> rehearse without capturing frames
//
// Requirements: frontend dev server (APP_URL), backend (BACKEND_PORT), demo data from seed_demo_data.py,
// audio sample in AUDIO_DIR, ffmpeg on PATH.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, APP_URL, BACKEND_PORT } from './browser-setup.mjs';
import { DemoRecorder, sleep } from './recorder-lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.WORK_DIR || path.join(HERE, '.work');
const OUT_FILE = process.env.OUT_FILE || path.join(HERE, 'demo-video.mp4');
const AUDIO_DIR = process.env.AUDIO_DIR || path.join(HERE, 'audio');
const KB_FILE = process.env.KB_FILE || path.join(HERE, '..', 'backend', 'test_data', 'pc_parts_qa.csv');
const SCENES = (process.env.SCENES || 'intro,admin,manager,agent,client,outro').split(',');
const NO_RECORD = !!process.env.NO_RECORD;
const API = `http://127.0.0.1:${BACKEND_PORT}/api`;

// Demo/test accounts that only exist in the local demo database.
const ADMIN = { email: 'admin@voicescoring.com', password: 'admin123' };
const MANAGER = { email: 'manager@voicescoring.com', password: 'manager123' };
const CLIENT = { email: 'nadia.rahmouni@example.com', password: 'Demo2026!' };
const NEW_AGENT = {
  cin: 'TN11458', first_name: 'Youssef', last_name: 'Mansour', email: 'youssef.mansour@example.com',
  password: 'Demo2026!', job_title: 'Support Agent', state: 'Tunis', city: 'La Marsa', age: '27',
};
const KB_TITLE = 'PC Hardware Troubleshooting';

const issues = [];
const note = (m) => { console.log('  ! ' + m); issues.push(m); };

// ---------- idempotent reset of what this script creates (so it can be re-recorded) ----------
async function resetDemoState() {
  const j = async (r) => (r.ok ? r.json() : null);
  const tok = (await j(await fetch(`${API}/auth/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) }))).access_token;
  const h = { Authorization: `Bearer ${tok}` };
  const users = await j(await fetch(`${API}/admin/users`, { headers: h }));
  const list = Array.isArray(users) ? users : users?.items || users?.users || [];
  for (const u of list.filter((x) => x.email === NEW_AGENT.email)) {
    await fetch(`${API}/admin/users/${u.id}`, { method: 'DELETE', headers: h });
    console.log('reset: removed previous', u.email);
  }
  const docs = await j(await fetch(`${API}/admin/rag/documents`, { headers: h }));
  const dl = Array.isArray(docs) ? docs : docs?.documents || docs?.items || [];
  for (const d of dl.filter((x) => (x.title || x.name) === KB_TITLE)) {
    await fetch(`${API}/admin/rag/documents/${d.id}`, { method: 'DELETE', headers: h });
    console.log('reset: removed previous KB doc', d.id);
  }
}

// ---------- helpers ----------
let R; let page;
const nav = (label) => page.locator('.sidebar-nav a', { hasText: label }).first();
const hubCard = (name) => page.locator('.hub-card').filter({ has: page.locator('h2', { hasText: new RegExp(`^${name}$`) }) }).first();
async function akTab(label) {
  const b = page.locator('.ak-nav-item', { hasText: label }).first();
  await R.click(b, { after: 500 });
  if (!(await b.getAttribute('class')).includes('active')) { await b.click(); await sleep(500); }
}

async function login(roleCard, creds, { fromHub = true } = {}) {
  if (fromHub) {
    if (!page.url().endsWith('/login')) await R.goto(`${APP_URL}/login`, 700);
    await R.hover(hubCard(roleCard), 350);
    await R.click(hubCard(roleCard), { after: 900 });
  }
  await R.ensureOverlay();
  await R.type(page.locator('input[type=email]'), creds.email);
  await R.type(page.locator('input[type=password]'), creds.password);
  await R.click(page.locator('button[type=submit]'), { after: 300 });
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await R.ensureOverlay();
  await sleep(1200);
}

async function logout() {
  await page.waitForLoadState('networkidle').catch(() => {});
  await R.hideCaption();
  await sleep(350);
  await R.click(page.locator('.logout-btn'), { after: 900 });
  await page.waitForURL(/\/login/).catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
  await R.ensureOverlay();
}

async function go(label, settle = 1400) {
  await R.click(nav(label), { after: 300 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await sleep(settle);
  await snap(label);
}

// In rehearsal mode, save a screenshot per page for review.
let snapN = 0;
async function snap(name) {
  if (!NO_RECORD) return;
  await page.screenshot({ path: path.join(OUT_DIR, `snap-${String(++snapN).padStart(2, '0')}-${name.replace(/\W+/g, '_')}.png`) }).catch(() => {});
}

const main = () => page.locator('.main-content');
async function scrollMain(px, ms = 1800) {
  const box = await main().boundingBox();
  await R.scroll(px, { durationMs: ms, x: box.x + box.width * 0.62, y: box.y + box.height * 0.55 });
}

async function pickFile(trigger, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), R.click(trigger, { after: 100 })]);
  await chooser.setFiles(file);
  await sleep(700);
}

// ---------- scenes ----------
async function sceneIntro() {
  await R.goto(`${APP_URL}/`, 600);
  await R.card('Product demo', 'VoiceScore',
    'AI voice intelligence for customer-support teams: score every call, coach every operator, and answer customers with a knowledge-grounded AI agent.',
    ['Whisper speech analysis', 'RAG AI agent', 'Coaching', 'Tickets & marketplace', 'Role-based portals'], 4500);
  await R.caption('Introduction', 'VoiceScore landing page', 'React front-end · FastAPI back-end · PostgreSQL');
  await sleep(1800);
  await R.scroll(950, { durationMs: 1800, x: 1100, y: 600 });
  await sleep(1100);
  await R.scroll(1100, { durationMs: 1800 });
  await sleep(1100);
  await R.scroll(1300, { durationMs: 2000 });
  await sleep(1000);
  await R.scroll(-3350, { durationMs: 1800 });
  await sleep(600);
  await R.caption('Navigation', 'One sign-in hub, four purpose-built portals', 'Client · Agent (téléopérateur) · Manager · Admin');
  await R.click(page.locator('.landing-nav-cta').first(), { after: 1000 });
  await page.waitForURL(/\/login$/);
  await R.ensureOverlay();
  for (const c of ['Client', 'Agent', 'Manager', 'Admin']) await R.hover(hubCard(c), 450);
}

async function sceneAdmin() {
  await R.caption('Scenario · Step 1', 'Admin onboards a new support agent', 'Apex Services hires Youssef Mansour');
  await login('Admin', ADMIN);
  await R.caption('Admin portal', 'Operations overview', 'Live KPIs computed from every analysed call');
  for (const s of await page.locator('.admin-stat-card, .stat-card').all().then((a) => a.slice(0, 4))) await R.hover(s, 380);
  await scrollMain(520, 1500);
  await sleep(1200);
  await scrollMain(-520, 1000);

  // Team: create the new agent
  await go('Team');
  await R.caption('Team directory', 'Create a téléopérateur account', 'Agents, admins and managers managed in one place');
  await R.click(page.getByRole('button', { name: /Add account/i }), { after: 700 });
  const field = (label) => page.locator('.admin-modal label.admin-field', { has: page.locator(`span:text-is("${label}")`) }).locator('input, select').first();
  await R.type(field('CIN *'), NEW_AGENT.cin);
  await R.type(field('First name *'), NEW_AGENT.first_name);
  await R.type(field('Last name *'), NEW_AGENT.last_name);
  await R.type(field('Email *'), NEW_AGENT.email);
  await R.type(field('Password *'), NEW_AGENT.password);
  await R.type(field('Job title'), NEW_AGENT.job_title);
  await R.type(field('City'), NEW_AGENT.city);
  await R.click(field('Gender'), { after: 200 });
  await field('Gender').selectOption('Male');
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(400);
  await R.click(page.locator('.admin-modal button[type=submit]'), { after: 200 });
  R.pause(0.8);
  await page.locator('.admin-modal').waitFor({ state: 'detached', timeout: 60000 }).catch(() => note('Team: modal still open after Create'));
  await page.waitForLoadState('networkidle').catch(() => {});
  R.resume();
  await sleep(700);
  const row = page.locator('tr, .admin-table-row, .admin-list-row', { hasText: 'Youssef' }).first();
  if (await row.count()) await R.hover(row, 1400); else note('Team: new agent row not visible');
  await snap('team-created');

  // Knowledge base upload
  await go('AI Knowledge');
  await R.caption('AI Knowledge Center', 'Upload a knowledge base for the AI agent', 'CSV / XLSX / PDF / JSON are chunked into retrievable Q&A entries');
  await akTab('Upload File');
  await R.type(page.locator('input[placeholder="Product FAQ"]'), KB_TITLE);
  await pickFile(page.locator('.admin-dropzone'), KB_FILE);
  await R.hover(page.locator('.admin-dropzone'), 700);
  const upResp = page.waitForResponse((r) => r.url().includes('/rag/upload'), { timeout: 5 * 60 * 1000 });
  await R.click(page.getByRole('button', { name: /Import file/i }), { after: 200 });
  R.pause(1.5);
  const up = await upResp.catch(() => null);
  R.resume();
  if (!up || up.status() >= 400) note(`Knowledge: upload response ${up ? up.status() : 'timeout'}`);
  await page.waitForLoadState('networkidle').catch(() => {});
  await sleep(1500);
  await akTab('Library');
  await sleep(800);
  const doc = page.locator('text=' + KB_TITLE).first();
  if (await doc.count()) await R.hover(doc, 1600); else note('Knowledge: uploaded document not listed in Library');
  await snap('kb-library');
  await akTab('Agent Prompt');
  await sleep(1500);
  await snap('agent-prompt');

  // Analytics
  await go('Analytics', 1800);
  await R.caption('Téléopérateur analytics', 'Rankings, skill radar and score distribution', 'Exportable as JSONL fine-tuning datasets');
  await sleep(1200);
  await scrollMain(700, 2200);
  await sleep(1500);
  await scrollMain(700, 2000);
  await sleep(1300);
  await go('Audit', 1600);
  await R.caption('Audit vault', 'Every analysis is archived and searchable', '');
  await sleep(1500);
  await logout();
}

async function sceneManager() {
  await R.caption('Scenario · Step 2', 'Manager dispatches work to the new agent', 'Ticket assignment and marketplace publishing');
  await login('Manager', MANAGER);
  await R.caption('Manager portal', 'Knowledge-base health and customer satisfaction', '');
  await sleep(1500);
  await scrollMain(500, 1500);
  await sleep(900);

  await go('Tickets');
  await R.caption('Ticket management', 'Tickets escalated by the AI agent', 'Assign them to an engineer in one click');
  const t = page.locator('.ticket-row', { hasText: 'Router replacement' }).first();
  await R.click(t, { after: 1200 });
  const sel = page.locator('.ticket-section', { hasText: 'Assign Engineer' }).locator('select');
  if (await sel.count()) {
    await R.click(sel, { after: 200 });
    await sel.selectOption({ label: `${NEW_AGENT.first_name} ${NEW_AGENT.last_name}` });
    await page.keyboard.press('Escape').catch(() => {});
    await sleep(500);
    await R.click(page.locator('.ticket-section', { hasText: 'Assign Engineer' }).getByRole('button', { name: /Assign/ }), { after: 1800 });
  } else note('Tickets: assign engineer select not found');
  await snap('ticket-assigned');

  await go('Marketplace');
  await R.caption('Marketplace availability', 'Publish the agent to the client marketplace', 'Rate, bio, specialisations and languages');
  const card = page.locator('.card, div', { hasText: `${NEW_AGENT.first_name} ${NEW_AGENT.last_name}` }).filter({ has: page.locator('button') }).last();
  const editBtn = card.locator('button').first();
  await R.click(editBtn, { after: 800 });
  await R.click(page.getByRole('button', { name: /Set Available/ }), { after: 400 });
  await R.type(page.locator('input[placeholder="Hourly rate"]'), '16');
  const cur = page.locator('select.form-input').first();
  await cur.selectOption('EUR').catch(() => {});
  await R.type(page.locator('textarea[placeholder^="Short bio"]'), 'Patient, solution-oriented support agent specialised in PC hardware troubleshooting.', { cps: 60 });
  for (const s of ['Technical Support', 'General Support']) await R.click(page.getByRole('button', { name: s, exact: true }), { after: 250 });
  for (const l of ['French', 'Arabic', 'English']) await R.click(page.getByRole('button', { name: l, exact: true }), { after: 200 });
  await R.click(page.getByRole('button', { name: /Save listing/ }), { after: 1800 });
  await snap('listing-saved');

  await go('Feedback', 1500);
  await R.caption('Quality review', 'Ratings agents gave to AI agent answers', '');
  await sleep(1800);
  await logout();
}

async function sceneAgent() {
  await R.caption('Scenario · Step 3', 'The new agent starts the shift', 'Téléopérateur workspace');
  await login('Agent', NEW_AGENT);
  await R.caption('Téléopérateur workspace', 'Personal voice-quality cockpit', '');
  await sleep(1600);

  await go('Tickets', 1500);
  await R.caption('My assigned tickets', 'The ticket dispatched by the manager is waiting', '');
  const tk = page.locator('.ticket-row', { hasText: 'Router replacement' }).first();
  if (await tk.count()) await R.click(tk, { after: 1800 }); else note('Agent tickets: assigned ticket not visible');

  // Voice analysis — the core AI feature
  await go('Analysis', 1200);
  await R.caption('AI voice analysis', 'Upload a recorded support call', 'Whisper transcription + acoustic signal analysis');
  await pickFile(page.getByRole('button', { name: /Browse audio/ }), path.join(AUDIO_DIR, 'support_call_laptop.wav'));
  await sleep(900);
  await R.click(page.getByRole('button', { name: /Analyze voice/ }), { after: 200 });
  await R.caption('AI voice analysis', 'Analysing the call…', 'Waiting time trimmed from the video');
  R.pause(2.2);
  const t0 = Date.now();
  await page.locator('h2', { hasText: 'Quality breakdown' }).waitFor({ timeout: 15 * 60 * 1000 });
  R.resume();
  console.log(`  analysis took ${((Date.now() - t0) / 1000).toFixed(1)}s (trimmed)`);
  await sleep(600);
  await R.caption('AI voice analysis', 'Scores, radar profile and transcript', 'Clarity · pace · pauses · fillers · emotion · call-centre quality');
  await snap('analysis-result');
  await sleep(1800);
  await scrollMain(450, 1600);
  await sleep(1500);
  await scrollMain(500, 1600);
  await sleep(1800);
  await scrollMain(700, 1800);
  await sleep(2200);

  await go('History', 1500);
  await R.caption('History', 'Every analysis is stored with its full breakdown', '');
  await sleep(1500);
  await go('Coaching', 1500);
  await R.caption('Coaching matrix', 'Guided exercises and simulated callers', 'Baseline taken from the latest analysis');
  await scrollMain(450, 1500);
  await sleep(1400);

  // AI agent grounded on the KB the admin uploaded a minute ago
  await go('AI Agent', 1200);
  await R.caption('AI support agent', 'Ask Alex — answers grounded on the uploaded knowledge base', 'Retrieval-augmented generation over manager-approved knowledge');
  const input = page.locator('textarea, input[type=text]').filter({ hasNot: page.locator('[type=hidden]') }).last();
  await R.type(input, 'A customer says their computer keeps restarting randomly during use. What should I check?', { cps: 55 });
  await page.keyboard.press('Enter');
  await page.waitForResponse((r) => r.url().includes('/agent/chat'), { timeout: 120000 }).catch(() => note('AI agent: no chat response'));
  await sleep(2600);
  const src = page.locator('text=/Show sources/').last();
  if (await src.count()) await R.click(src, { after: 2200 });
  await snap('agent-reply');
  const stars = page.locator('.agent-feedback-star');
  if (await stars.count()) {
    await R.caption('AI support agent', 'Rate the answer', 'Ratings flow into the manager feedback dashboard');
    await R.hover(stars.nth(2), 250);
    await R.click(stars.nth(4), { after: 1500 });
  }
  await sleep(800);
  await logout();
}

async function sceneClient() {
  await R.caption('Scenario · Step 4', 'A business client browses the marketplace', 'Client portal');
  await login('Client', CLIENT);
  await snap('client-home');
  await sleep(1500);
  await R.goto(`${APP_URL}/marketplace`, 1500);
  await R.caption('Client marketplace', 'Published agents with rates and specialisations', 'Youssef is now listed');
  await sleep(1200);
  await R.scroll(600, { durationMs: 1800, x: 960, y: 600 });
  await sleep(1500);
  const y = page.locator('text=Youssef').first();
  if (await y.count()) await R.hover(y, 1500); else note('Marketplace: Youssef not visible in listing');
  await snap('client-marketplace');
  await R.scroll(600, { durationMs: 1800 });
  await sleep(1500);
}

async function sceneOutro() {
  await R.goto(`${APP_URL}/login`, 500);
  await R.caption('Conclusion', 'Back to the admin control centre', 'Metrics updated with the new agent and analysis');
  await login('Admin', ADMIN);
  await sleep(1200);
  for (const s of await page.locator('.admin-stat-card, .stat-card').all().then((a) => a.slice(0, 4))) await R.hover(s, 450);
  await sleep(1500);
  await R.hideCaption();
  await R.card('VoiceScore', 'Every call scored. Every agent coached.',
    'Demonstrated on the live application: team onboarding, RAG knowledge upload, ticket dispatch, marketplace publishing, Whisper call analysis, AI agent answers and analytics.',
    ['FastAPI', 'React', 'PostgreSQL', 'OpenAI Whisper', 'RAG'], 5500);
}

// ---------- main ----------
const SCENE_FNS = { intro: sceneIntro, admin: sceneAdmin, manager: sceneManager, agent: sceneAgent, client: sceneClient, outro: sceneOutro };

await resetDemoState();
const { browser, page: p } = await launch();
page = p;
page.on('pageerror', (e) => note('page error: ' + e.message.slice(0, 160)));
page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/') && !r.url().includes('/auth/')) note(`HTTP ${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')}`); });
R = new DemoRecorder(page, OUT_DIR);
await R.init();
await page.goto(`${APP_URL}/`, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
if (!NO_RECORD) await R.start();

for (const s of SCENES) {
  console.log('scene:', s);
  try { await SCENE_FNS[s](); } catch (e) {
    note(`scene ${s} failed: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(OUT_DIR, `fail-${s}.png`) }).catch(() => {});
  }
}
if (!NO_RECORD) {
  await R.stop();
  console.log('frames captured:', R.frames.length);
}
await browser.close();
if (!NO_RECORD) {
  R.encode(OUT_FILE);
  console.log('wrote', OUT_FILE);
}
fs.writeFileSync(path.join(OUT_DIR, 'issues.json'), JSON.stringify(issues, null, 2));
console.log(issues.length ? `${issues.length} issue(s):\n- ` + issues.join('\n- ') : 'no issues');
