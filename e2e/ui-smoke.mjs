// Browser smoke test of a deployed frontend: node ui-smoke.mjs <siteUrl> <pdfPath>
// Registers a throwaway account, exercises the main flows, then deletes the account.
// Screenshots of each step are written to e2e/shots/.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [site, pdf] = process.argv.slice(2);
if (!site || !pdf) {
  console.error('Usage: node ui-smoke.mjs <siteUrl> <pdfPath>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('PAGEERROR ' + e.message.slice(0, 200)));
const failedApi = [];
page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) failedApi.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

let step = 0;
const results = [];
const run = async (name, fn) => {
  step++;
  try {
    await fn();
    results.push(`PASS ${name}`);
  } catch (e) {
    await page.screenshot({ path: shots + `fail-smoke-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
    results.push(`FAIL ${name}: ${e.message.split('\n')[0].slice(0, 200)}`);
  }
  await page.screenshot({ path: `${shots}${String(step).padStart(2, '0')}-${name.replace(/\W+/g, '_')}.png` }).catch(() => {});
};

const stamp = Date.now();

await run('landing', async () => {
  await page.goto(site, { waitUntil: 'networkidle' });
});

await run('register', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`ui${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`ui${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill('secret123');
  await page.locator('button[type=submit]').click();
  // New accounts are first asked what they're preparing for: skip to the dashboard
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  await page.getByRole('link', { name: /skip for now/i }).click();
  await page.waitForURL(/dashboard/);
  await page.waitForLoadState('networkidle');
});

await run('upload pdf', async () => {
  await page.goto(site + '/documents', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload/i }).first().click();
  await page.getByPlaceholder('Enter document title').fill('Processes and Threads');
  await page.locator('input[type=file]').setInputFiles(pdf);
  await page.locator('form button[type=submit]').click();
  // After processing, the app opens the new document
  await page.waitForURL(/documents\/[a-f0-9]{24}/, { timeout: 120000 });
  await page.waitForLoadState('networkidle');
});

await run('document in list', async () => {
  await page.goto(site + '/documents', { waitUntil: 'networkidle' });
  await page.getByText('Processes and Threads').first().click();
  await page.waitForURL(/documents\/[a-f0-9]{24}/, { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  await page.locator('.react-pdf__Page canvas').first().waitFor({ timeout: 30000 });
});

const docUrl = page.url();

await run('chat', async () => {
  await page.getByText('AI Chat').first().click();
  const input = page.locator('#chat-input');
  await input.fill('What is the difference between a process and a thread?');
  await input.press('Enter');
  await page.getByRole('button', { name: /copy answer/i }).first().waitFor({ timeout: 90000 });
});

await run('summary', async () => {
  await page.getByText('AI Tools').first().click();
  await page.getByRole('button', { name: /summarize/i }).first().click();
  await page.waitForResponse(r => r.url().includes('/api/ai/generate-summary'), { timeout: 90000 });
  await page.waitForTimeout(1500);
});

await run('flashcards generate', async () => {
  await page.goto(docUrl, { waitUntil: 'networkidle' });
  await page.getByText('Study Flashcards').first().click();
  await page.getByRole('button', { name: /generate (flashcards|new set)/i }).first().click();
  await page.waitForResponse(r => r.url().includes('/api/ai/generate-flashcards'), { timeout: 120000 });
  await page.waitForTimeout(2000);
});

await run('flashcards list page', async () => {
  await page.goto(site + '/flashcards', { waitUntil: 'networkidle' });
  await page.getByText('Processes and Threads').first().waitFor({ timeout: 15000 });
});

await run('flashcard study page', async () => {
  const id = docUrl.split('/documents/')[1];
  await page.goto(`${site}/documents/${id}/flashcards`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
});

await run('quiz generate', async () => {
  await page.goto(docUrl, { waitUntil: 'networkidle' });
  await page.getByText('Practice Quizzes').first().click();
  // One-tap quick quiz (multiple choice + true/false); it opens the new quiz's start screen
  await page.getByRole('button', { name: /quick quiz/i }).first().click();
  await page.waitForResponse(r => r.url().includes('/api/ai/generate-quiz'), { timeout: 120000 });
  await page.waitForURL(/quizzes\/[a-f0-9]{24}/, { timeout: 30000 });
});

await run('take quiz', async () => {
  await page.getByRole('button', { name: /start practice/i }).click();
  await page.waitForURL(/attempt=/, { timeout: 20000 });
  await page.getByText(/Question 1 of \d+/).first().waitFor({ timeout: 20000 });
  await page.keyboard.press('1');
  await page.getByRole('button', { name: /^check$/i }).click();
  await page.getByText(/^(Correct!|Not quite)$/).first().waitFor({ timeout: 20000 });
});

await run('quizzes page', async () => {
  await page.goto(site + '/quizzes', { waitUntil: 'networkidle' });
  await page.getByText('Processes and Threads').first().waitFor({ timeout: 15000 });
});

await run('dark mode', async () => {
  await page.getByRole('button', { name: /theme/i }).first().click();
  await page.getByRole('menuitem', { name: 'Dark' }).click();
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  if (!dark) throw new Error('dark class not applied');
  await page.getByRole('button', { name: /theme/i }).first().click();
  await page.getByRole('menuitem', { name: 'Light' }).click();
});

await run('dashboard', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
});

await run('profile', async () => {
  await page.goto(site + '/profile', { waitUntil: 'networkidle' });
  await page.getByText(`ui${stamp}`).first().waitFor({ timeout: 10000 });
  await page.getByText('AI usage today').waitFor({ timeout: 10000 });
});

await run('404 page', async () => {
  await page.goto(site + '/no-such-page', { waitUntil: 'networkidle' });
});

await run('privacy page', async () => {
  await page.goto(site + '/privacy', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Privacy' }).waitFor({ timeout: 10000 });
});

await run('delete account (cleanup)', async () => {
  await page.goto(site + '/profile', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /delete my account/i }).click();
  await page.locator('#delete-password').fill('secret123');
  await page.getByRole('button', { name: /delete everything/i }).click();
  await page.waitForURL(url => !url.pathname.startsWith('/profile'), { timeout: 30000 });
});

console.log(results.join('\n'));
console.log('\nFailed API calls:', failedApi.length ? failedApi : 'none');
console.log('Console errors:', consoleErrors.length ? consoleErrors : 'none');
await browser.close();
process.exit(results.some(r => r.startsWith('FAIL')) || failedApi.length || consoleErrors.length ? 1 : 0);
