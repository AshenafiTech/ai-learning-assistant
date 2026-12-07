// Browser test of exam prep: node prep-ui.mjs <siteUrl>
// Registers a throwaway account, picks a study goal, practises a driving unit, reports a question,
// takes a mock exam, turns its mistakes into flashcards (sign pictures kept), practises a department
// that has exit exam questions, then checks the exit exam department picker, the dashboard card and phone
// layouts. Screenshots are written to e2e/shots/prep-*.png. Deletes the account at the end.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const [site] = process.argv.slice(2);
if (!site) {
  console.error('Usage: node prep-ui.mjs <siteUrl>');
  process.exit(2);
}
const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await context.newPage();

const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message.slice(0, 200)));
const failedApi = [];
let apiBase; // the API the site talks to, from its own requests
page.on('response', (r) => {
  if (!r.url().includes('/api/')) return;
  apiBase ||= new URL(r.url()).origin;
  if (r.status() >= 400) failedApi.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
});

let step = 0;
const results = [];
const run = async (name, fn) => {
  step++;
  const file = `${shots}prep-${String(step).padStart(2, '0')}-${name.replace(/\W+/g, '_')}.png`;
  try {
    await fn();
    results.push({ ok: true, line: `PASS ${name}` });
  } catch (e) {
    results.push({ ok: false, line: `FAIL ${name}: ${e.message.split('\n')[0].slice(0, 220)}` });
  }
  await page.screenshot({ path: file, fullPage: true }).catch(() => {});
};
const settle = () => page.waitForLoadState('networkidle').catch(() => {});
const expectText = (text, timeout = 15000) => page.getByText(text).first().waitFor({ timeout });

const stamp = Date.now();
const password = randomBytes(12).toString('base64url');

await run('register lands on start', async () => {
  await page.goto(site + '/register', { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Choose a username').fill(`prepui${stamp}`);
  await page.getByPlaceholder('Enter your email').fill(`prepui${stamp}@example.com`);
  await page.getByPlaceholder('Choose a secure password').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL(/\/start$/, { timeout: 30000 });
  await expectText('What are you preparing for?');
});

await run('choose driving', async () => {
  await page.getByText("Driver's license", { exact: true }).first().click();
  await page.getByRole('button', { name: 'Start with driving' }).click();
  await page.waitForURL(/\/prep\/driving$/, { timeout: 15000 });
  await expectText('Practice questions, not official ones.');
  await expectText('Full mock exam');
  await settle();
});

let practiceUrl;
await run('start practice', async () => {
  await page.getByRole('button', { name: /^Start: / }).first().click();
  await page.waitForURL(/\/quizzes\/[a-f0-9]{24}/, { timeout: 15000 });
  practiceUrl = page.url();
  await page.getByRole('radio').first().waitFor({ timeout: 15000 });
});

// Practice: answer every question with its first option; report the first one
let answered = 0;
let reported = false;
for (let i = 0; i < 12; i++) {
  const radio = page.locator('label:has(input[type=radio])').first();
  if (!(await radio.isVisible().catch(() => false))) break;
  const ok = await (async () => {
    await radio.click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await page.getByRole('button', { name: /^(Next|Next unanswered|See results)$/ }).filter({ visible: true }).first().waitFor({ timeout: 15000 });
    answered++;
    if (answered === 1) await page.screenshot({ path: `${shots}prep-practice-feedback.png`, fullPage: true });
    if (!reported) {
      reported = true;
      await run('report a question', async () => {
        await page.getByRole('button', { name: 'Report a problem' }).click();
        await page.getByText('The question is unclear').click();
        await expectText("Thanks. We'll check this question.");
      });
    }
    const seeResults = page.getByRole('button', { name: 'See results', exact: true }).filter({ visible: true }).first();
    if (await seeResults.isVisible().catch(() => false)) {
      await seeResults.click();
      // Practice may ask to confirm finishing
      const finish = page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true });
      if (await finish.isVisible({ timeout: 2000 }).catch(() => false)) await finish.click();
      return 'done';
    }
    await page.getByRole('button', { name: /^(Next|Next unanswered)$/ }).first().click();
    return 'next';
  })().catch((e) => `error: ${e.message.split('\n').slice(0, 3).join(' | ')}`);
  if (ok === 'done') break;
  if (ok.startsWith('error')) {
    results.push({ ok: false, line: `FAIL practice question ${i + 1}: ${ok}` });
    await page.screenshot({ path: `${shots}prep-fail-practice-${i + 1}.png`, fullPage: true });
    break;
  }
}
results.push({ ok: answered > 0, line: `${answered > 0 ? 'PASS' : 'FAIL'} answered ${answered} practice questions` });

await run('practice results by unit', async () => {
  await page.waitForURL(/results|result/, { timeout: 15000 }).catch(() => {});
  await expectText('By unit');
  await page.getByRole('link', { name: 'Back to exam prep' }).first().waitFor({ timeout: 5000 });
});

await run('track shows progress', async () => {
  await page.getByRole('link', { name: 'Back to exam prep' }).first().click();
  await page.waitForURL(/\/prep\/driving$/, { timeout: 15000 });
  await expectText(new RegExp(`${answered} of 20 questions`));
  await expectText(/1-day streak/);
  await settle();
});

await run('mock exam', async () => {
  const mockCard = page.getByText('Full mock exam').locator('xpath=ancestor::*[.//button][1]');
  await mockCard.getByRole('button', { name: /^(Start|Resume)$/ }).click();
  await page.waitForURL(/\/quizzes\/[a-f0-9]{24}/, { timeout: 15000 });
  await page.getByRole('radio').first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${shots}prep-mock-question.png`, fullPage: true });
  for (let i = 0; i < 3; i++) {
    await page.locator('label:has(input[type=radio])').first().click();
    const next = page.getByRole('button', { name: /^(Next|Next unanswered)$/ }).first();
    if (await next.isVisible().catch(() => false)) await next.click();
  }
  await page.getByRole('button', { name: 'Submit exam' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit', exact: true }).click();
  await expectText('By unit', 20000);
  await settle();
});

// The mock's mistakes include road-sign questions: their cards must keep the picture
await run('cards from mistakes keep sign pictures', async () => {
  await page.getByRole('button', { name: /^Make flashcards from \d+ missed questions?$/ }).click();
  await page.getByRole('link', { name: 'Open deck' }).first().click();
  await page.waitForURL(/\/documents\/[a-f0-9]{24}\/flashcards/, { timeout: 15000 });
  await page.getByRole('button', { name: 'Show answer' }).first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${shots}prep-deck.png`, fullPage: true });

  const token = await page.evaluate(() => localStorage.getItem('token'));
  const decks = await fetch(`${apiBase}/api/flashcards`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
  const deck = decks.data.find((d) => d.cards.some((c) => c.image));
  if (!deck) throw new Error('no deck card kept its picture');
  // Daily review of that deck: go through cards until a pictured one shows its sign
  await page.goto(`${site}/review?deck=${deck._id}`, { waitUntil: 'networkidle' });
  for (let i = 0; i <= deck.cards.length; i++) {
    await page.getByRole('button', { name: /^Show answer/ }).waitFor({ timeout: 15000 });
    if (await page.locator('main svg[role=img]').first().isVisible().catch(() => false)) {
      await page.screenshot({ path: `${shots}prep-review-sign.png`, fullPage: true });
      return;
    }
    await page.keyboard.press('Space');
    await page.keyboard.press('3');
    await page.waitForTimeout(300);
  }
  throw new Error('review never showed a sign picture');
});

await run('track shows mock result', async () => {
  await page.goto(site + '/prep/driving', { waitUntil: 'networkidle' });
  await page.waitForURL(/\/prep\/driving$/, { timeout: 15000 });
  await expectText(/Last try: \d+%/);
});

await run('dashboard card (driving)', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await expectText(/% ready to pass · \d+ of 20 questions today/);
});

await run('sidebar exam prep link', async () => {
  await page.getByRole('link', { name: 'Exam prep' }).first().click();
  await page.waitForURL(/\/prep\/driving$/, { timeout: 15000 });
});

await run('switch to exit exam', async () => {
  await page.getByRole('link', { name: "Change what I'm studying" }).first().click()
    .catch(() => page.getByRole('button', { name: "Change what I'm studying" }).first().click());
  await page.waitForURL(/\/start$/, { timeout: 15000 });
  await page.getByText('University exit exam', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Choose my department' }).click();
  await page.waitForURL(/\/prep\/exit$/, { timeout: 15000 });
  await expectText('Choose your department');
});

await run('search and pick a department', async () => {
  await page.getByPlaceholder('Search, e.g. Nursing').fill('civil');
  await page.getByText(/Civil/).first().click();
  await expectText(/Saved: /);
  await settle();
});

await run('search with no match', async () => {
  await page.getByPlaceholder('Search, e.g. Nursing').fill('zzzz');
  await expectText('No department matches “zzzz”.');
  await page.getByPlaceholder('Search, e.g. Nursing').fill('');
});

await run('dashboard card (exit)', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await expectText(/practice exams coming soon/);
});

// A department with a question bank: Nursing
let exitTrackUrl;
await run('exit: departments with practice are marked', async () => {
  await page.goto(site + '/prep/exit', { waitUntil: 'networkidle' });
  await expectText('Practice ready');
  await page.getByPlaceholder('Search, e.g. Nursing').fill('nursing');
  await page.getByText('Nursing', { exact: true }).first().click();
  await page.waitForURL(/\/prep\/exit-nursing$/, { timeout: 15000 });
  exitTrackUrl = page.url();
  await expectText('Nursing exit exam');
  await expectText('Pass mark: 50%.');
  await page.getByRole('link', { name: 'Change department' }).waitFor();
  await settle();
});

await run('exit: practice in English with feedback', async () => {
  await page.getByRole('button', { name: /^Start: / }).first().click();
  await page.waitForURL(/\/quizzes\/[a-f0-9]{24}/, { timeout: 15000 });
  await page.locator('label:has(input[type=radio])').first().click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await page.getByText(/^(Correct!|Not quite)$/).first().waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Report a problem' }).click();
  await page.getByText('The question is unclear').waitFor();
  // English-only questions: nothing to report about translation
  if (await page.getByText('The translation is wrong').count()) throw new Error('translation reason offered for English-only questions');
  await page.keyboard.press('Escape');
});

await run('exit: dashboard card and sidebar open the track', async () => {
  await page.goto(site + '/dashboard', { waitUntil: 'networkidle' });
  await expectText(/% ready to pass · 1 of 20 questions today/);
  await page.getByRole('link', { name: 'Exam prep' }).first().click();
  await page.waitForURL(/\/prep\/exit-nursing$/, { timeout: 15000 });
});

// The language menu also saves the language on the account
const chooseLanguage = async (label) => {
  await page.getByRole('button', { name: /^(Language|ቋንቋ): / }).first().click();
  await page.getByRole('menuitem', { name: label }).click();
  await settle();
};
await run('exit: Amharic app, English questions', async () => {
  await chooseLanguage('አማርኛ');
  await expectText('ጥያቄዎቹ ልክ እንደ ትክክለኛው ፈተና በእንግሊዝኛ ናቸው።');
  // Track and unit titles follow the new language without a reload
  await page.getByRole('heading', { name: 'የነርሲንግ መውጫ ፈተና' }).waitFor({ timeout: 10000 });
  await page.screenshot({ path: `${shots}prep-exit-am.png`, fullPage: true });
  await chooseLanguage('English');
  await expectText('Full mock exam');
});

// Phone layouts
await page.setViewportSize({ width: 390, height: 844 });
await run('phone: exit exam track', async () => {
  await page.goto(exitTrackUrl || site + '/prep/exit-nursing', { waitUntil: 'networkidle' });
  await expectText('Full mock exam');
});
await run('phone: start', async () => {
  await page.goto(site + '/start', { waitUntil: 'networkidle' });
  await expectText('What are you preparing for?');
});
await run('phone: driving track', async () => {
  await page.goto(site + '/prep/driving', { waitUntil: 'networkidle' });
  await expectText('Full mock exam');
});
await run('phone: practice question', async () => {
  await page.getByRole('button', { name: /^(Start|Continue): |Practise my weakest unit/ }).first().click();
  await page.waitForURL(/\/quizzes\/[a-f0-9]{24}/, { timeout: 15000 });
  await page.getByRole('radio').first().waitFor({ timeout: 15000 });
});
await run('phone: exit exam', async () => {
  await page.goto(site + '/prep/exit', { waitUntil: 'networkidle' });
  await expectText('Choose your department');
});
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
results.push({ ok: !overflow, line: `${overflow ? 'FAIL' : 'PASS'} phone: no horizontal scrolling on exit exam page` });

// Clean up
await page.setViewportSize({ width: 1400, height: 900 });
await run('delete account (cleanup)', async () => {
  await page.goto(site + '/profile', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /delete my account/i }).click();
  await page.locator('#delete-password').fill(password);
  await page.getByRole('button', { name: /delete everything/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/profile'), { timeout: 30000 });
});

await browser.close();
for (const r of results) console.log(r.line);
console.log('\nConsole errors:', consoleErrors.length ? '\n  ' + [...new Set(consoleErrors)].join('\n  ') : 'none');
console.log('Failed API calls:', failedApi.length ? '\n  ' + [...new Set(failedApi)].join('\n  ') : 'none');
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
