// Browser test of the question report review page: ADMIN_EMAIL=... node admin-reports.mjs <siteUrl>
// ADMIN_EMAIL must be listed in the API's ADMIN_EMAILS and not have an account yet: the test signs it
// up, along with a throwaway student who reports a question, and deletes both accounts at the end
// (deleting the student also deletes their report). Screenshots go to e2e/shots/admin-*.png.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const [site] = process.argv.slice(2);
const adminEmail = process.env.ADMIN_EMAIL;
if (!site || !adminEmail) {
  console.error('Usage: ADMIN_EMAIL=<listed in ADMIN_EMAILS> node admin-reports.mjs <siteUrl>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const errors = [];
let apiBase;
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
page.on('response', (r) => {
  if (!r.url().includes('/api/')) return;
  apiBase ||= new URL(r.url()).origin;
  // The student is meant to get 404 from the admin API
  if (r.status() >= 400 && !(r.status() === 404 && r.url().includes('/api/admin/'))) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
});

const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push({ ok: true, line: `PASS ${name}` });
  } catch (e) {
    results.push({ ok: false, line: `FAIL ${name}: ${e.message.split('\n')[0].slice(0, 220)}` });
    await page.screenshot({ path: `${shots}admin-fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png`, fullPage: true }).catch(() => {});
  }
};
const call = (token, method, path, body) =>
  fetch(apiBase + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const stamp = Date.now();
const accounts = [];
const signUp = async (username, email) => {
  const password = randomBytes(12).toString('base64url');
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(username);
  await page.getByPlaceholder('Enter your email').fill(email);
  await page.getByPlaceholder('Choose a secure password').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  const token = await page.evaluate(() => localStorage.getItem('token'));
  accounts.push({ token, password });
  return token;
};
const signOut = () => page.evaluate(() => localStorage.clear());

let note;
await step('student reports a question', async () => {
  const token = await signUp(`student${stamp}`, `student${stamp}@example.com`);
  const { json } = await call(token, 'POST', '/api/prep/driving/practice', {});
  note = `e2e ${stamp}`;
  const r = await call(token, 'POST', '/api/prep/driving/report', { quizId: json.data.quizId, questionIndex: 0, reason: 'wrong_answer', note });
  if (r.status !== 201) throw new Error(`report: ${r.status}`);
});

await step('students have no admin link or page', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  if (await page.getByRole('link', { name: 'Question reports' }).count()) throw new Error('admin link shown to a student');
  await page.goto(site + '/admin/reports', { waitUntil: 'networkidle' });
  await page.getByText(/not found|doesn't exist|couldn't find/i).first().waitFor({ timeout: 10000 });
});

await step('admin sees the report with the question', async () => {
  await signOut();
  await signUp(`admin${stamp}`, adminEmail);
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Question reports' }).first().click();
  await page.waitForURL(/\/admin\/reports$/);
  const card = page.locator('article').filter({ hasText: note });
  await card.waitFor({ timeout: 15000 });
  await card.getByText('The answer is wrong').waitFor();
  await card.getByLabel('Correct answer').waitFor();
  await page.screenshot({ path: `${shots}admin-reports.png`, fullPage: true });
});

await step('filters by reason', async () => {
  await page.getByRole('group', { name: 'Reason' }).getByRole('button', { name: 'The question is unclear' }).click();
  await page.locator('article').filter({ hasText: note }).waitFor({ state: 'detached', timeout: 10000 });
  await page.getByRole('group', { name: 'Reason' }).getByRole('button', { name: 'All reasons' }).click();
  await page.locator('article').filter({ hasText: note }).waitFor({ timeout: 10000 });
});

await step('mark fixed, then reopen', async () => {
  await page.locator('article').filter({ hasText: note }).getByRole('button', { name: 'Mark fixed' }).click();
  await page.getByText(/Marked 1 report fixed/).waitFor();
  await page.locator('article').filter({ hasText: note }).waitFor({ state: 'detached', timeout: 10000 });
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Fixed' }).click();
  const fixed = page.locator('article').filter({ hasText: note });
  await fixed.waitFor({ timeout: 10000 });
  await fixed.getByRole('button', { name: 'Reopen' }).click();
  await page.getByText(/Reopened 1 report/).waitFor();
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Open' }).click();
  await page.locator('article').filter({ hasText: note }).waitFor({ timeout: 10000 });
});

await step('phone layout', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('article').first().waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('horizontal scrolling');
  await page.screenshot({ path: `${shots}admin-reports-phone.png`, fullPage: true });
});

// Clean up both accounts (the student's report goes with them)
for (const { token, password } of accounts) {
  const r = await call(token, 'DELETE', '/api/auth/account', { password });
  results.push({ ok: r.status === 200, line: `${r.status === 200 ? 'PASS' : 'FAIL'} delete account (cleanup)` });
}

await browser.close();
for (const r of results) console.log(r.line);
console.log('errors:', errors.length ? errors : 'none');
const failed = results.filter((r) => !r.ok).length + (errors.length ? 1 : 0);
console.log(`\n${results.length - results.filter((r) => !r.ok).length}/${results.length} passed`);
process.exit(failed ? 1 : 0);
