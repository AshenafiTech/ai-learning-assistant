// End-to-end API test of exam prep (driver's license and exit exam tracks) against a running backend.
// Usage: node prep-api.mjs <apiBaseUrl> [--report]
// Creates a throwaway account and deletes it at the end. --report also files a real question
// report (account deletion doesn't remove reports, so leave it off against shared databases).
// For a protected Vercel preview, run it through `vercel env run` from the linked project so
// VERCEL_OIDC_TOKEN is set; it is sent as x-vercel-trusted-oidc-idp-token and never printed.
import { randomBytes } from 'node:crypto';

const [base, flag] = process.argv.slice(2);
if (!base) {
  console.error('Usage: node prep-api.mjs <apiBaseUrl> [--report]');
  process.exit(2);
}
const fileReport = flag === '--report';
const protection = process.env.VERCEL_OIDC_TOKEN ? { 'x-vercel-trusted-oidc-idp-token': process.env.VERCEL_OIDC_TOKEN } : {};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const api = async (method, url, token, body) => {
  const res = await fetch(base.replace(/\/$/, '') + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...protection, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
};

const stamp = Date.now();
const email = `prep.e2e${stamp}@example.com`;
const password = randomBytes(12).toString('base64url');
let token;

try {
  let r = await api('GET', '/health');
  check('health', r.status === 200 && r.json?.database === 'connected', `status ${r.status}`);

  r = await api('POST', '/api/auth/register', null, { username: `prep${stamp}`, email, password });
  token = r.json?.data?.token;
  check('register throwaway account', r.status === 201 && token, r.json?.error);
  check('new user has no study goal yet', r.json?.data?.user?.studyGoal === null, JSON.stringify(r.json?.data?.user?.studyGoal));

  // "What are you preparing for?"
  r = await api('PUT', '/api/auth/profile', token, { studyGoal: 'flying' });
  check('unknown study goal -> 400', r.status === 400, r.json?.error);
  r = await api('PUT', '/api/auth/profile', token, { studyGoal: 'exit', examDepartment: 'civil-engineering' });
  check('save exit exam goal + department', r.status === 200 && r.json?.data?.studyGoal === 'exit' && r.json?.data?.examDepartment === 'civil-engineering', JSON.stringify(r.json?.data && { g: r.json.data.studyGoal, d: r.json.data.examDepartment }));
  r = await api('PUT', '/api/auth/profile', token, { studyGoal: 'driving' });
  check('switch goal to driving', r.status === 200 && r.json?.data?.studyGoal === 'driving');

  // Track home before any practice
  r = await api('GET', '/api/prep/nope', token);
  check('unknown track -> 404', r.status === 404, `status ${r.status}`);
  r = await api('GET', '/api/prep/driving', token);
  let home = r.json?.data;
  check('track home', r.status === 200 && home?.id === 'driving', `status ${r.status}`);
  check('track: 8 units, 68 questions, marked draft', home?.units?.length === 8 && home?.questionCount === 68 && home?.review === 'draft',
    `${home?.units?.length} units, ${home?.questionCount} questions, review=${home?.review}`);
  check('track: fresh state', home?.started === false && home?.readiness === 0 && home?.answeredToday === 0 && home?.streak === 0,
    `started=${home?.started} readiness=${home?.readiness} today=${home?.answeredToday} streak=${home?.streak}`);
  check('track: mock format 25 questions / 25 min', home?.mock?.questions === 25 && home?.mock?.minutes === 25, JSON.stringify(home?.mock));
  const firstUnit = home?.nextUnit;
  check('track suggests a unit to start with', !!firstUnit, firstUnit);

  // Practice session on the suggested unit
  r = await api('POST', '/api/prep/driving/practice', token, { unit: 'no-such-unit' });
  check('practice on unknown unit -> 400', r.status === 400, r.json?.error);
  r = await api('POST', '/api/prep/driving/practice', token, {});
  const practice = r.json?.data;
  check('start practice', r.status === 201 && practice?.quizId && practice?.attemptId, r.json?.error);

  r = await api('GET', `/api/quizzes/attempts/${practice.attemptId}`, token);
  let attempt = r.json?.data;
  check('practice attempt is a prep practice on that unit', attempt?.prep?.track === 'driving' && attempt?.prep?.kind === 'practice' && attempt?.prep?.unit === firstUnit,
    JSON.stringify(attempt?.prep));
  const questions = attempt?.questions || [];
  check('practice questions all from that unit', questions.length > 0 && questions.every((q) => q.unit === firstUnit), `${questions.length} questions`);
  check('correct answers hidden before answering', questions.every((q) => q.correctAnswer === undefined));

  // Answer every question with its first option (options are shuffled, so some will be right)
  let correct = 0;
  for (const q of questions) {
    r = await api('PUT', `/api/quizzes/attempts/${practice.attemptId}/answers/${q.index}`, token, { response: q.options[0] });
    const graded = r.json?.data;
    if (r.status !== 200 || !graded) {
      check(`answer question ${q.index}`, false, `status ${r.status} ${r.json?.error || ''}`);
      continue;
    }
    if (graded.answer?.grade === 'correct' || graded.grade === 'correct') correct += 1;
  }
  r = await api('GET', `/api/quizzes/attempts/${practice.attemptId}`, token);
  attempt = r.json?.data;
  check('every practice answer graded with feedback', attempt?.answers?.length === questions.length && attempt.answers.every((a) => a.grade),
    `${attempt?.answers?.filter((a) => a.grade).length}/${questions.length} graded`);
  check('correct answers + explanations revealed after answering', attempt?.questions?.every((q) => q.correctAnswer && q.explanation));
  correct = attempt?.answers?.filter((a) => a.grade === 'correct').length ?? correct;

  r = await api('PUT', `/api/quizzes/attempts/${practice.attemptId}/answers/0`, token, { response: questions[0].options[1] });
  check('answering twice -> 409', r.status === 409, r.json?.error);

  r = await api('POST', `/api/quizzes/attempts/${practice.attemptId}/submit`, token);
  attempt = r.json?.data;
  check('submit practice', r.status === 200 && attempt?.status === 'completed', r.json?.error);
  const unitRow = attempt?.units?.find((u) => u.id === firstUnit);
  check('results: per-unit breakdown', attempt?.units?.length === 1 && unitRow?.total === questions.length && unitRow?.correct === correct,
    JSON.stringify(attempt?.units));

  // The results page reads the completed attempt
  r = await api('GET', `/api/quizzes/attempts/${practice.attemptId}`, token);
  check('completed attempt keeps the unit breakdown', r.status === 200 && r.json?.data?.units?.[0]?.id === firstUnit, `status ${r.status}`);

  // Track home after practising
  r = await api('GET', '/api/prep/driving', token);
  home = r.json?.data;
  const unit = home?.units?.find((u) => u.id === firstUnit);
  const levels = unit?.skills?.map((s) => s.level) || [];
  check('track: progress recorded', home?.started === true && home?.answeredToday === questions.length && home?.streak === 1,
    `started=${home?.started} today=${home?.answeredToday} streak=${home?.streak}`);
  check('track: practised skills moved off not_started', levels.some((l) => l !== 'not_started'), levels.join(','));
  check('track: readiness is a number 0-100', typeof home?.readiness === 'number' && home.readiness >= 0 && home.readiness <= 100, String(home?.readiness));

  // Prep stays out of the regular lists and counts
  r = await api('GET', '/api/documents', token);
  check('hidden track document not in documents list', r.status === 200 && (r.json?.data?.length ?? r.json?.documents?.length ?? 0) === 0, `status ${r.status}`);
  r = await api('GET', '/api/quizzes', token);
  check('prep quizzes not in quizzes list', r.status === 200 && (r.json?.data?.length ?? 0) === 0, `${r.json?.data?.length} quizzes`);
  r = await api('GET', '/api/progress/dashboard', token);
  const overview = r.json?.data?.overview;
  check('dashboard counts exclude prep', r.status === 200 && overview?.totalDocuments === 0 && overview?.totalQuizzes === 0, JSON.stringify(overview && { d: overview.totalDocuments, q: overview.totalQuizzes }));

  // Mock exam
  r = await api('POST', '/api/prep/driving/mock', token);
  const mock = r.json?.data;
  check('start mock exam', r.status === 201 && mock?.attemptId && mock?.resumed === false, r.json?.error);
  r = await api('GET', `/api/quizzes/attempts/${mock.attemptId}`, token);
  attempt = r.json?.data;
  const mockUnits = new Set(attempt?.questions?.map((q) => q.unit));
  check('mock: 25 questions, timed exam, every unit covered', attempt?.questions?.length === 25 && attempt?.mode === 'exam' && attempt?.timeLimitSec === 1500 && mockUnits.size === 8,
    `${attempt?.questions?.length} questions, mode=${attempt?.mode}, ${attempt?.timeLimitSec}s, ${mockUnits.size} units`);
  check('mock: road-sign pictures included', attempt?.questions?.some((q) => q.image), `${attempt?.questions?.filter((q) => q.image).length} with images`);
  r = await api('POST', '/api/prep/driving/mock', token);
  check('starting again resumes the open mock', r.status === 200 && r.json?.data?.resumed === true && r.json?.data?.attemptId === mock.attemptId);

  r = await api('PUT', `/api/quizzes/attempts/${mock.attemptId}/answers/0`, token, { response: attempt.questions[0].options[0] });
  check('mock answers are not revealed before submitting', r.status === 200 && !JSON.stringify(r.json?.data?.questions?.[0] ?? {}).includes('correctAnswer'));
  r = await api('POST', `/api/quizzes/attempts/${mock.attemptId}/submit`, token);
  attempt = r.json?.data;
  check('submit mock', r.status === 200 && attempt?.status === 'completed' && attempt?.units?.length === 8, `${attempt?.units?.length} units in breakdown`);
  r = await api('GET', '/api/prep/driving', token);
  check('track: mock count and last score', r.json?.data?.mock?.count === 1 && typeof r.json?.data?.mock?.lastScore === 'number' && !r.json?.data?.mock?.inProgress,
    JSON.stringify(r.json?.data?.mock && { count: r.json.data.mock.count, lastScore: r.json.data.mock.lastScore }));

  // Reporting a question
  r = await api('POST', '/api/prep/driving/report', token, { quizId: practice.quizId, questionIndex: 0, reason: 'nonsense' });
  check('report with unknown reason -> 400', r.status === 400, r.json?.error);
  r = await api('POST', '/api/prep/driving/report', token, { quizId: '000000000000000000000000', questionIndex: 0, reason: 'unclear' });
  check('report on a quiz that is not yours -> 404', r.status === 404, r.json?.error);
  if (fileReport) {
    r = await api('POST', '/api/prep/driving/report', token, { quizId: practice.quizId, questionIndex: 0, reason: 'unclear', note: 'e2e test' });
    check('report a question', r.status === 201, r.json?.error || r.json?.message);
  }

  // Exit exam: departments with a question bank
  r = await api('GET', '/api/prep', token);
  const exitTracks = (r.json?.data || []).filter((t) => t.exam === 'exit');
  check('track list includes driving and exit exam departments', r.status === 200 && r.json.data.some((t) => t.id === 'driving') && exitTracks.length > 0,
    exitTracks.map((t) => t.id).join(', '));
  const exit = exitTracks[0];
  if (exit) {
    r = await api('PUT', '/api/auth/profile', token, { studyGoal: 'exit', examDepartment: exit.department });
    check('choose a department with practice', r.status === 200 && r.json?.data?.examDepartment === exit.department);
    r = await api('GET', `/api/prep/${exit.id}`, token);
    home = r.json?.data;
    check('exit track home: English questions, pass mark, fresh', r.status === 200 && home?.exam === 'exit' && home?.languages?.join() === 'en' &&
      home?.mock?.passMark > 0 && home?.started === false, JSON.stringify(home && { exam: home.exam, languages: home.languages, mock: home.mock }));
    r = await api('POST', `/api/prep/${exit.id}/practice`, token, {});
    const exitPractice = r.json?.data;
    check('start exit exam practice', r.status === 201 && exitPractice?.attemptId, r.json?.error);
    r = await api('GET', `/api/quizzes/attempts/${exitPractice.attemptId}`, token);
    attempt = r.json?.data;
    check('exit practice attempt', attempt?.prep?.track === exit.id && attempt?.prep?.exam === 'exit' && attempt?.questions?.length > 0,
      `${attempt?.questions?.length} questions`);
    let graded = 0;
    for (const q of attempt?.questions || []) {
      r = await api('PUT', `/api/quizzes/attempts/${exitPractice.attemptId}/answers/${q.index}`, token, { response: q.options[0] });
      if (r.json?.data?.grade) graded += 1;
    }
    check('every exit practice answer graded', graded === attempt?.questions?.length, `${graded}/${attempt?.questions?.length}`);
    r = await api('POST', `/api/prep/${exit.id}/mock`, token);
    const exitMock = r.json?.data;
    r = await api('GET', `/api/quizzes/attempts/${exitMock?.attemptId}`, token);
    attempt = r.json?.data;
    check('exit mock: timed, every unit, pass mark', attempt?.mode === 'exam' && attempt?.questions?.length === home?.mock?.questions &&
      new Set(attempt.questions.map((q) => q.unit)).size === home?.units?.length && attempt?.prep?.passMark === home?.mock?.passMark,
      `${attempt?.questions?.length} questions, passMark ${attempt?.prep?.passMark}`);
    r = await api('GET', `/api/prep/${exit.id}`, token);
    check('exit track shows progress', r.json?.data?.started === true && r.json?.data?.answeredToday === graded, `today=${r.json?.data?.answeredToday}`);
  }
} catch (error) {
  check('run without crashing', false, error.message);
} finally {
  if (token) {
    const r = await api('DELETE', '/api/auth/account', token, { password });
    check('delete throwaway account', r.status === 200, r.json?.error);
    const again = await api('POST', '/api/auth/login', null, { email, password });
    check('deleted account can no longer sign in', again.status === 401);
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
