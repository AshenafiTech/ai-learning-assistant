// Library journey against a deployment: node library-flow.mjs <siteUrl> <apiUrl>
// Visitor browses and searches the library, signs up from a topic, starts studying,
// checks deck/quiz/notes/chat, then deletes the throwaway account.
import { chromium } from 'playwright';
const [site, api] = process.argv.slice(2);
const shots = new URL('./shots/', import.meta.url).pathname;
import('node:fs').then(fs => fs.mkdirSync(shots, { recursive: true }));
const browser = await chromium.launch();
const results = []; const errors = [];
const step = async (name, fn) => { try { await fn(); results.push('PASS ' + name); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); } };
const stamp = Date.now(); const email = `lib${stamp}@example.com`;
let token;

const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });

await step('visitor browses library', async () => {
  await page.goto(site + '/library', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Library' }).waitFor();
  await page.getByRole('button', { name: 'University' }).click();
  await page.locator('article h3', { hasText: 'Big O notation' }).waitFor();
  await page.screenshot({ path: shots + 'lib-list-light.png' });
});
await step('search filters', async () => {
  await page.getByRole('button', { name: 'All', exact: true }).first().click();
  await page.getByLabel('Search topics').fill('adwa');
  await page.locator('article h3', { hasText: 'The Battle of Adwa' }).waitFor();
  const n = await page.locator('article').count();
  if (n !== 1) throw new Error(`expected 1 result, got ${n}`);
});
await step('topic page', async () => {
  await page.getByRole('link', { name: 'The Battle of Adwa' }).click();
  await page.waitForURL(/library\/battle-of-adwa/);
  await page.getByRole('heading', { name: 'Study notes' }).waitFor();
  await page.getByText('Treaty of Wuchale').first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: shots + 'lib-topic-light.png', fullPage: false });
});
await step('sign up returns to topic', async () => {
  await page.getByRole('button', { name: /sign up free to start/i }).first().click();
  await page.waitForURL(/register/);
  await page.getByPlaceholder('Choose a username').fill(`lib${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(email);
  await page.getByPlaceholder('Choose a secure password').fill('secret123');
  await page.locator('button[type=submit]').click();
  await page.waitForURL(/library\/battle-of-adwa/, { timeout: 30000 });
  token = await page.evaluate(() => localStorage.getItem('token'));
});
await step('start studying creates document with notes', async () => {
  await page.getByRole('button', { name: /start studying/i }).first().click();
  await page.waitForURL(/documents\/[a-f0-9]{24}\?tab=content/, { timeout: 30000 });
  await page.getByRole('tab', { name: 'Study Notes' }).waitFor();
  await page.getByText('Treaty of Wuchale').first().waitFor({ timeout: 15000 });
  await page.getByText('From the Gobez library').waitFor();
  await page.screenshot({ path: shots + 'lib-document-light.png' });
});
await step('deck and quiz ready, no AI used', async () => {
  await page.getByRole('tab', { name: 'Study Flashcards' }).click();
  await page.getByText(/12 cards|12 Cards/i).first().waitFor({ timeout: 15000 }).catch(async () => {
    const txt = await page.locator('[role=tabpanel]:not([hidden])').innerText(); if (!/12/.test(txt)) throw new Error('no 12-card deck');
  });
  await page.getByRole('tab', { name: 'Practice Quizzes' }).click();
  await page.getByRole('link', { name: /^start/i }).or(page.getByRole('button', { name: /^start/i })).first().waitFor({ timeout: 15000 });
  const usage = await fetch(`${api}/api/usage`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json());
  if (usage.data.kinds.generate.used !== 0) throw new Error('AI generation was used');
});
await step('chat about library topic', async () => {
  await page.getByRole('tab', { name: 'AI Chat' }).click();
  const input = page.locator('textarea').last();
  await input.fill('Why was the Battle of Adwa important?');
  await input.press('Enter');
  await page.waitForResponse(r => r.url().includes('/api/ai/chat') && r.request().method() === 'POST', { timeout: 90000 });
});
await step('adding again opens the same document', async () => {
  const before = page.url().split('?')[0];
  await page.goto(site + '/library/battle-of-adwa', { waitUntil: 'networkidle' });
  // An added topic offers to continue instead of starting again
  await page.getByRole('button', { name: /continue studying/i }).first().click();
  await page.waitForURL(/documents\//);
  if (page.url().split('?')[0] !== before) throw new Error('created a second document');
});
await step('dashboard suggests topics', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /start with a ready-made topic/i }).waitFor();
});
await step('dark + mobile screenshots', async () => {
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); document.documentElement.classList.add('dark'); });
  await page.goto(site + '/library', { waitUntil: 'networkidle' });
  await page.screenshot({ path: shots + 'lib-list-dark.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(site + '/library/photosynthesis', { waitUntil: 'networkidle' });
  await page.screenshot({ path: shots + 'lib-topic-mobile-dark.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('horizontal overflow at 390px');
  await page.evaluate(() => { localStorage.setItem('theme', 'light'); localStorage.setItem('lang', 'am'); });
  await page.goto(site + '/library', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: shots + 'lib-list-mobile-am.png' });
});
await fetch(`${api}/api/auth/account`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ password: 'secret123' }) });
console.log(results.join('\n'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
