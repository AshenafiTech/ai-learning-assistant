// Quizzes + Learn mode journey against a deployment: node quiz-flow.mjs <siteUrl> <apiUrl>
// Uses a library topic (its quiz and deck need no AI). Practice attempt with a refresh mid-quiz,
// results, "explain my mistake" (1 AI request), cards from mistakes, an exam retake with a timer and
// the unanswered warning, then a Learn session that records reviews. Deletes the account afterwards.
// Set NO_AI=1 to skip the AI request (local runs without a Gemini key).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [site, api] = process.argv.slice(2);
if (!site || !api) {
  console.error('Usage: node quiz-flow.mjs <siteUrl> <apiUrl>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
// Like a slow mobile connection: loading an attempt takes 2s (catches stale data overwriting answers)
await page.route('**/api/quizzes/attempts/*', async (route) => {
  if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 2000));
  await route.continue();
});
const results = [];
const errors = [];
const step = async (name, fn) => {
  try { await fn(); results.push('PASS ' + name); } catch (e) {
    results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]);
    await page.screenshot({ path: shots + `fail-quiz-${name.replace(/\W+/g, '-').slice(0, 40)}.png` }).catch(() => {});
  }
};
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
  // 409s are expected answers to stale saves; everything else 4xx/5xx is a problem
  if (r.url().includes('/api/') && r.status() >= 400 && r.status() !== 409) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
});

const stamp = Date.now();
let token;
let quiz;
let documentId;
const call = (path, init = {}) => fetch(`${api}${path}`, {
  ...init,
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers || {}) },
}).then((r) => r.json());

await step('sign up and add a library topic', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`quiz${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`quiz${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill('secret123');
  await page.locator('button[type=submit]').click();
  // New accounts are first asked what they're preparing for: skip to the dashboard
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  await page.getByRole('link', { name: /skip for now/i }).click();
  await page.waitForURL(/dashboard/);
  token = await page.evaluate(() => localStorage.getItem('token'));
  documentId = (await call('/api/library/photosynthesis/add', { method: 'POST' })).data.documentId;
  quiz = (await call(`/api/quizzes/${documentId}`)).data[0];
  if (!quiz) throw new Error('library quiz missing');
});

const total = () => quiz.questions.length;

await step('practice: instant feedback, resumes after refresh', async () => {
  await page.goto(`${site}/quizzes/${quiz._id}`, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /practice/i }).check({ force: true });
  await page.getByRole('button', { name: /start practice/i }).click();
  await page.waitForURL(/attempt=/);
  for (let i = 0; i < total(); i++) {
    if (i === 2) {
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByText(new RegExp(`Question 3 of ${total()}`)).waitFor();
    }
    await page.getByText(new RegExp(`Question ${i + 1} of ${total()}`)).waitFor();
    await page.keyboard.press(String((i % 2) + 1));
    await page.getByRole('button', { name: /^check$/i }).click();
    await page.getByText(/^(Correct!|Partly correct|Not quite)$/).first().waitFor();
    if (i === 0) await page.screenshot({ path: shots + 'm5-practice-feedback.png' });
    if (i < total() - 1) await page.getByRole('button', { name: /^next$/i }).click();
  }
  await page.getByRole('button', { name: /see results/i }).first().click();
  await page.waitForURL(/results/);
  await page.getByText(/review your answers/i).waitFor();
  await page.screenshot({ path: shots + 'm5-results.png', fullPage: true });
});

await step('explain my mistake (AI) and cards from mistakes', async () => {
  const explain = page.getByRole('button', { name: /explain my mistake/i }).first();
  if (!process.env.NO_AI && (await explain.count())) {
    await explain.click();
    await page.getByText(/why it's wrong/i).first().waitFor({ timeout: 60000 });
  }
  const make = page.getByRole('button', { name: /make flashcards from/i });
  await make.click();
  await page.getByText(/added \d+ cards? to your deck/i).waitFor();
  const decks = (await call('/api/flashcards')).data;
  if (!decks.some((d) => d.sourceQuizId === quiz._id)) throw new Error('no deck from quiz');
  await page.screenshot({ path: shots + 'm5-results-explained.png', fullPage: true });
});

await step('retake as a timed exam with the unanswered warning', async () => {
  await page.getByRole('link', { name: /retake/i }).or(page.getByRole('button', { name: /retake/i })).first().click();
  await page.getByRole('radio', { name: /exam/i }).check({ force: true });
  await page.getByRole('radio', { name: /^5 min$/i }).check({ force: true });
  await page.getByRole('button', { name: /(start|retake as) exam/i }).click();
  await page.waitForURL(/attempt=/);
  await page.getByLabel(/time left/i).first().waitFor();
  await page.keyboard.press('2');
  await page.waitForTimeout(800); // autosave
  await page.getByRole('button', { name: /submit exam/i }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(new RegExp(`${total() - 1} unanswered`, 'i')).waitFor();
  await page.screenshot({ path: shots + 'm5-exam-submit.png' });
  await dialog.getByRole('button', { name: /^submit$/i }).click();
  await page.waitForURL(/results/);
  await page.getByText(/attempt history/i).waitFor();
  const attempts = (await call(`/api/quizzes/${quiz._id}/attempts`)).data;
  if (attempts.length !== 2) throw new Error(`attempts=${attempts.length}`);
});

await step('quizzes page shows best score and attempts', async () => {
  await page.goto(site + '/quizzes', { waitUntil: 'networkidle' });
  await page.getByText(/2 attempts/i).first().waitFor();
  await page.getByText(/best \d+%/i).first().waitFor();
});

await step('learn mode records reviews', async () => {
  const deck = (await call('/api/flashcards')).data.find((d) => !d.sourceQuizId);
  const cards = deck.cards;
  await page.goto(`${site}/learn/${deck._id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /start learning/i }).click();
  for (let i = 0; i < 40; i++) {
    if (await page.getByText(/set learned|learned it all|round \d+ done/i).count()) break;
    const text = await page.locator('main').innerText();
    const card = [...cards].sort((a, b) => b.question.length - a.question.length).find((c) => text.includes(c.question));
    if (!card) throw new Error('could not find the shown card');
    const input = page.getByPlaceholder(/type the answer/i);
    if (await input.count()) {
      await input.fill(card.answer);
      await page.keyboard.press('Enter');
    } else {
      await page.getByRole('button', { name: card.answer }).first().click();
    }
    await page.waitForTimeout(1200); // auto-advance after a correct answer
    if (await page.getByRole('button', { name: /^continue/i }).count()) await page.getByRole('button', { name: /^continue/i }).first().click();
  }
  await page.screenshot({ path: shots + 'm5-learn-end.png' });
  await page.waitForTimeout(1500);
  const stats = (await call('/api/review/stats')).data;
  if (!(stats.reviewedToday > 0)) throw new Error(`reviewedToday=${stats.reviewedToday}`);
});

await step('mobile dark quiz page', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); document.documentElement.classList.add('dark'); });
  await page.goto(`${site}/quizzes/${quiz._id}/results`, { waitUntil: 'networkidle' });
  await page.getByText(/review your answers/i).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('horizontal overflow at 390px');
  await page.screenshot({ path: shots + 'm5-results-mobile-dark.png' });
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
