// Study guide and mind map against a deployment: node study-tools-flow.mjs <siteUrl> <apiUrl>
// Signs up, adds a library topic (no upload), makes a study guide and a mind map on the AI tab
// (2 AI requests), checks they're saved, and checks phone layout. Deletes the account afterwards.
// Screenshots go to e2e/shots/tools-*.png.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const [site, api] = process.argv.slice(2);
if (!site || !api) {
  console.error('Usage: node study-tools-flow.mjs <siteUrl> <apiUrl>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });

const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push('PASS ' + name); } catch (e) {
    results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]);
    await page.screenshot({ path: shots + `tools-fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png`, fullPage: true }).catch(() => {});
  }
};
const stamp = Date.now();
const password = randomBytes(12).toString('base64url');
let token;
let documentId;
const call = (path, init = {}) => fetch(`${api}${path}`, {
  ...init,
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers || {}) },
}).then((r) => r.json());

await step('sign up and add a library topic', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`tools${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`tools${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  token = await page.evaluate(() => localStorage.getItem('token'));
  documentId = (await call('/api/library/photosynthesis/add', { method: 'POST' })).data.documentId;
});

await step('make a study guide', async () => {
  await page.goto(`${site}/documents/${documentId}?tab=ai`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Make a study guide' }).click();
  await page.getByText('Study guide ready.').waitFor({ timeout: 90000 });
  await page.getByText('Key terms', { exact: true }).waitFor();
  await page.getByText('Likely exam questions', { exact: true }).waitFor();
  // Answers stay hidden until opened
  const first = page.locator('details').first();
  if (await first.evaluate((d) => d.open)) throw new Error('exam answer shown before opening');
  await first.locator('summary').click();
  if (!(await first.evaluate((d) => d.open))) throw new Error('exam answer did not open');
});

await step('make a mind map', async () => {
  await page.getByRole('button', { name: 'Make a mind map' }).click();
  await page.getByText('Mind map ready.').waitFor({ timeout: 90000 });
  await page.getByRole('figure', { name: /^Mind map of / }).waitFor();
  await page.screenshot({ path: shots + 'tools-desktop.png', fullPage: true });
});

await step('both are saved and come back without AI', async () => {
  const before = (await call('/api/usage')).data.kinds.generate.used;
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Make it again' }).nth(1).waitFor();
  await page.getByRole('figure', { name: /^Mind map of / }).waitFor();
  const after = (await call('/api/usage')).data.kinds.generate.used;
  if (before !== 2 || after !== 2) throw new Error(`generate used ${before} → ${after}, expected 2`);
});

await step('phone layout', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('figure', { name: /^Mind map of / }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('horizontal scrolling');
  await page.screenshot({ path: shots + 'tools-phone.png', fullPage: true });
});

await step('delete account (cleanup)', async () => {
  const res = await fetch(`${api}/api/auth/account`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ password }),
  });
  if (res.status !== 200) throw new Error(`status ${res.status}`);
});

await browser.close();
for (const line of results) console.log(line);
console.log('errors:', errors.length ? errors : 'none');
process.exit(results.some((l) => l.startsWith('FAIL')) || errors.length ? 1 : 0);
