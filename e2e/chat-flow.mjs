// Cited chat + PDF viewer journey against a deployment: node chat-flow.mjs <siteUrl> <apiUrl> <file.pdf>
// Signs up, uploads a PDF, checks the in-app viewer, asks a question (streamed, cited answer), opens a
// citation and jumps to its page, explains a passage selected in the PDF, saves a summary, checks mobile,
// clears the chat, then deletes the account. Uses 3 AI requests.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [site, api, pdf] = process.argv.slice(2);
if (!site || !api || !pdf) {
  console.error('Usage: node chat-flow.mjs <siteUrl> <apiUrl> <file.pdf>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const results = [];
const errors = [];
const step = async (name, fn) => {
  try { await fn(); results.push('PASS ' + name); } catch (e) {
    results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]);
    await page.screenshot({ path: shots + `fail-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }).catch(() => {});
  }
};
const stamp = Date.now();
let token;
let docUrl;

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });

const answers = () => page.getByRole('button', { name: /copy answer/i });

await step('sign up and upload a PDF', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`chat${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`chat${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill('secret123');
  await page.locator('button[type=submit]').click();
  // New accounts are first asked what they're preparing for: skip to the dashboard
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  await page.getByRole('link', { name: /skip for now/i }).click();
  await page.waitForURL(/dashboard/);
  token = await page.evaluate(() => localStorage.getItem('token'));
  await page.goto(site + '/documents', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /upload/i }).first().click();
  await page.getByPlaceholder('Enter document title').fill('Processes and Threads');
  await page.locator('input[type=file]').setInputFiles(pdf);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/documents\/[a-f0-9]{24}/, { timeout: 120000 });
  docUrl = page.url().split('?')[0];
});

await step('PDF renders in the app viewer', async () => {
  await page.goto(docUrl + '?tab=content', { waitUntil: 'networkidle' });
  await page.locator('.react-pdf__Page canvas').first().waitFor({ timeout: 30000 });
  if (await page.locator('iframe').count()) throw new Error('still using an iframe');
  await page.screenshot({ path: shots + 'm4-viewer.png' });
});

await step('desktop chat shows the document beside it', async () => {
  await page.goto(docUrl + '?tab=chat', { waitUntil: 'networkidle' });
  await page.getByText(/ask anything about this document/i).waitFor();
  await page.locator('.react-pdf__Page canvas').first().waitFor({ timeout: 30000 });
});

await step('streamed answer cites pages', async () => {
  await page.locator('#chat-input').fill('What is the difference between a process and a thread?');
  await page.keyboard.press('Enter');
  await answers().first().waitFor({ timeout: 60000 });
  const chips = page.getByRole('button', { name: /show the source on page/i });
  if (!(await chips.count())) throw new Error('no citation chips');
  await page.screenshot({ path: shots + 'm4-chat-answer.png' });
});

await step('citation opens its quote and jumps to the page', async () => {
  const chip = page.getByRole('button', { name: /show the source on page/i }).first();
  const pageNumber = (await chip.getAttribute('aria-label')).match(/page (\d+)/)[1];
  await chip.click();
  await page.getByRole('region', { name: /source quote/i }).waitFor();
  await page.getByRole('button', { name: new RegExp(`open page ${pageNumber}`, 'i') }).click();
  await page.waitForFunction((n) => new URL(location.href).searchParams.get('page') === n, pageNumber);
  await page.waitForFunction((n) => [...document.querySelectorAll('input[inputmode=numeric]')].some((i) => i.offsetParent && i.value === n), pageNumber, { timeout: 10000 });
  await page.screenshot({ path: shots + 'm4-citation-jump.png' });
});

await step('chat history keeps citations after reload', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await answers().first().waitFor();
  if (!(await page.getByRole('button', { name: /show the source on page/i }).count())) throw new Error('chips lost on reload');
});

await step('explain a passage selected in the PDF', async () => {
  const before = await answers().count();
  await page.waitForFunction(() => [...document.querySelectorAll('.react-pdf__Page .textLayer span')].filter((s) => s.getBoundingClientRect().width > 0).length > 5, null, { timeout: 30000 });
  await page.evaluate(() => {
    // Only the visible viewer (the document tab's viewer stays mounted but hidden)
    const spans = [...document.querySelectorAll('.react-pdf__Page .textLayer span')]
      .filter((s) => {
        const r = s.getBoundingClientRect();
        return s.textContent.trim().length > 3 && r.width > 0 && r.top > 150 && r.bottom < window.innerHeight - 50;
      });
    const range = document.createRange();
    range.setStart(spans[2].firstChild, 0);
    range.setEnd(spans[4].firstChild, spans[4].textContent.length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    spans[4].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.getByRole('toolbar').getByRole('button', { name: /explain/i }).click();
  await page.waitForFunction((n) => document.querySelectorAll('[aria-label="Copy answer"]').length > n, before, { timeout: 60000 });
});

await step('summary is saved for next time', async () => {
  await page.goto(docUrl + '?tab=ai', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^summarize$/i }).click();
  await page.getByText(/summary ready/i).waitFor({ timeout: 60000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText(/^saved /i).waitFor();
  await page.getByRole('button', { name: /summarize again/i }).waitFor();
});

await step('mobile: citation opens the page in the document tab', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); document.documentElement.classList.add('dark'); });
  await page.goto(docUrl + '?tab=chat', { waitUntil: 'networkidle' });
  await answers().first().waitFor();
  if (await page.locator('.react-pdf__Page').count()) throw new Error('viewer mounted beside chat on mobile');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('horizontal overflow at 390px');
  await page.screenshot({ path: shots + 'm4-chat-mobile-dark.png' });
  await page.getByRole('button', { name: /show the source on page/i }).first().click();
  await page.getByRole('button', { name: /open page/i }).click();
  await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === 'content');
  await page.locator('.react-pdf__Page canvas').first().waitFor({ timeout: 30000 });
  const overflowViewer = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflowViewer) throw new Error('viewer overflows at 390px');
  await page.screenshot({ path: shots + 'm4-viewer-mobile-dark.png' });
});

await step('clear chat', async () => {
  await page.goto(docUrl + '?tab=chat', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /clear chat/i }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /clear chat/i }).click();
  await page.getByText(/ask anything about this document/i).waitFor();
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
