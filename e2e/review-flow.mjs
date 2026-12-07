// Spaced-repetition journey against a deployment: node review-flow.mjs <siteUrl> <apiUrl>
// Signs up, adds a library topic (no AI quota), runs a keyboard-driven review session with
// "Again" requeueing and undo, checks the dashboard and sidebar badge, then deletes the account.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [site, api] = process.argv.slice(2);
if (!site || !api) {
  console.error('Usage: node review-flow.mjs <siteUrl> <apiUrl>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const results = [];
const errors = [];
const step = async (name, fn) => {
  try { await fn(); results.push('PASS ' + name); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); }
};
const stamp = Date.now();
let token;

const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });

const progressText = () => page.locator('text=/\\d+ of \\d+/').first().innerText();

await step('sign up and add a library topic', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`rev${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`rev${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill('secret123');
  await page.locator('button[type=submit]').click();
  // New accounts are first asked what they're preparing for: skip to the dashboard
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  await page.getByRole('link', { name: /skip for now/i }).click();
  await page.waitForURL(/dashboard/);
  token = await page.evaluate(() => localStorage.getItem('token'));
  await page.goto(site + '/library/photosynthesis', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /start studying/i }).first().click();
  await page.waitForURL(/documents\//);
});

await step('sidebar shows cards to review', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  const badge = page.getByRole('link', { name: /review/i }).first();
  await badge.getByText('12').waitFor({ timeout: 10000 });
  await page.getByText(/12 cards ready/i).waitFor();
  await page.screenshot({ path: shots + 'review-dashboard.png' });
});

await step('session starts with 12 new cards', async () => {
  await page.getByRole('link', { name: /start review/i }).click();
  await page.waitForURL(/\/review/);
  await page.getByRole('button', { name: /show answer/i }).waitFor();
  const text = await progressText();
  if (!/0 of 12/.test(text)) throw new Error(`progress was "${text}"`);
});

await step('keyboard: reveal and rate Good', async () => {
  await page.keyboard.press('Space');
  await page.getByRole('group', { name: /how well/i }).waitFor();
  await page.screenshot({ path: shots + 'review-revealed.png' });
  await page.keyboard.press('3');
  await page.waitForFunction(() => /1 of 12/.test(document.body.innerText));
});

await step('"Again" brings the card back at the end', async () => {
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await page.waitForFunction(() => /2 of 13/.test(document.body.innerText));
});

await step('undo restores the previous card', async () => {
  await page.keyboard.press('z');
  await page.waitForFunction(() => /1 of 12/.test(document.body.innerText), null, { timeout: 15000 });
});

await step('finish the session and see the summary', async () => {
  for (let i = 0; i < 40; i++) {
    if (await page.getByText(/session complete/i).count()) break;
    await page.keyboard.press('Space');
    await page.getByRole('group', { name: /how well/i }).waitFor({ timeout: 10000 });
    await page.keyboard.press('3');
    await page.waitForTimeout(120);
  }
  await page.getByText(/session complete/i).waitFor({ timeout: 15000 });
  await page.getByText(/12 cards reviewed/i).waitFor();
  await page.screenshot({ path: shots + 'review-summary.png' });
});

await step('server recorded 12 reviews and nothing is due', async () => {
  await page.waitForTimeout(1500); // let background saves finish
  const stats = await fetch(`${api}/api/review/stats`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
  if (stats.data.reviewedToday !== 12) throw new Error(`reviewedToday=${stats.data.reviewedToday}`);
  if (stats.data.dueNow !== 0) throw new Error(`dueNow=${stats.data.dueNow}`);
  if (stats.data.streak !== 1) throw new Error(`streak=${stats.data.streak}`);
});

await step('review page shows "All caught up"', async () => {
  await page.goto(site + '/review', { waitUntil: 'networkidle' });
  await page.getByText(/all caught up/i).waitFor();
});

await step('dashboard shows streak and forecast', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await page.getByText(/1-day review streak/i).waitFor();
  await page.getByText(/next 7 days/i).first().waitFor();
  await page.screenshot({ path: shots + 'review-dashboard-after.png' });
});

await step('mobile layout', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); document.documentElement.classList.add('dark'); });
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('horizontal overflow at 390px');
  await page.screenshot({ path: shots + 'review-dashboard-mobile-dark.png' });
});

await fetch(`${api}/api/auth/account`, {
  method: 'DELETE',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ password: 'secret123' }),
});
console.log(results.join('\n'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0);
