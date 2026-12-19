// Exploration helper: logs into each portal and screenshots its pages (used to plan the recording).
import fs from 'node:fs';
import { launch, APP_URL } from './browser-setup.mjs';

const OUT = process.argv[2] || 'explore-shots';
fs.mkdirSync(OUT, { recursive: true });

const roles = [
  { role: 'admin', email: 'admin@voicescoring.com', password: 'admin123',
    pages: ['/admin/dashboard', '/admin/users', '/admin/teleoperators', '/admin/history', '/admin/rag', '/admin/desktop', '/admin/marketplace'] },
  { role: 'manager', email: 'manager@voicescoring.com', password: 'manager123',
    pages: ['/manager/dashboard', '/manager/teleoperators', '/manager/tickets', '/manager/availability', '/manager/knowledge', '/manager/feedback', '/manager/agent'] },
  { role: 'agent', email: 'sarah.benali@example.com', password: 'Demo2026!',
    pages: ['/teleoperateur/dashboard', '/teleoperateur/coaching', '/teleoperateur/analyze', '/teleoperateur/history', '/teleoperateur/tickets', '/teleoperateur/agent', '/teleoperateur/messages'] },
];

const { browser, context, page } = await launch();
page.on('console', (m) => { if (m.type() === 'error') console.log('  console.error:', m.text().slice(0, 200)); });
page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) console.log('  HTTP', r.status(), r.url()); });

for (const name of ['/', '/login', '/marketplace', '/agent', '/register']) {
  await page.goto(APP_URL + name, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/public${name.replace(/\//g, '_') || '_home'}.png` });
  console.log('shot', name, 'height', await page.evaluate(() => document.documentElement.scrollHeight));
}

for (const r of roles) {
  await context.clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${APP_URL}/login/${r.role}`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/${r.role}_login.png` });
  await page.fill('input[type=email]', r.email);
  await page.fill('input[type=password]', r.password);
  await page.click('button[type=submit]');
  await page.waitForTimeout(2500);
  console.log(r.role, 'after login url:', page.url());
  for (const p of r.pages) {
    await page.goto(APP_URL + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    const h = await page.evaluate(() => {
      const m = document.querySelector('.main-content');
      return { doc: document.documentElement.scrollHeight, main: m ? m.scrollHeight : null };
    });
    await page.screenshot({ path: `${OUT}/${r.role}${p.replace(/\//g, '_')}.png` });
    console.log('shot', p, JSON.stringify(h));
  }
}
await browser.close();
