// End-to-end API test against a deployed backend.
// Usage: node api.mjs <apiBaseUrl> <pdfPath> [--ai]
// FRONTEND_ORIGIN (default: production frontend) is sent as Origin to check CORS.
// Creates a throwaway account and deletes it (with all its data and files) at the end.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as blobClient from '@vercel/blob/client';

const [base, pdfPath, aiFlag] = process.argv.slice(2);
if (!base || !pdfPath) {
  console.error('Usage: node api.mjs <apiBaseUrl> <pdfPath> [--ai]');
  process.exit(2);
}
const ORIGIN = process.env.FRONTEND_ORIGIN || 'https://ai-learning-assistant-iota.vercel.app';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const api = async (method, url, token, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json, headers: res.headers };
};

const stamp = Date.now();
const email = `E2E.User${stamp}@Example.com`;
const password = 'secret123';

let r = await api('GET', '/health');
check('health', r.status === 200 && r.json?.database === 'connected', JSON.stringify(r.json));

r = await api('POST', '/api/auth/register', null, { username: 'ab', email: 'bad', password: '1' });
check('register validation rejects bad input', r.status === 400, r.json?.error);

r = await api('POST', '/api/auth/register', null, { username: `e2e${stamp}`, email, password });
check('register', r.status === 201 && r.json?.data?.token, r.json?.error);

r = await api('POST', '/api/auth/login', null, { email: email.toUpperCase(), password });
check('login (case-insensitive email)', r.status === 200 && r.json?.token && r.json?.user?.username, r.json?.error);
let token = r.json?.token;
check('CORS header for frontend origin', r.headers.get('access-control-allow-origin') === ORIGIN);

r = await api('POST', '/api/auth/login', null, { email, password: 'wrong' });
check('login wrong password -> 401', r.status === 401);

r = await api('GET', '/api/documents', null);
check('protected route without token -> 401', r.status === 401);

// Upload via Vercel Blob client flow
const bytes = await readFile(pdfPath);
const file = new File([bytes], path.basename(pdfPath), { type: 'application/pdf' });
let blob;
try {
  blob = await blobClient.upload(`documents/${path.basename(pdfPath).replace(/[^\w.\-]+/g, '_')}`, file, {
    access: 'public',
    handleUploadUrl: `${base}/api/documents/upload-token`,
    headers: { Authorization: `Bearer ${token}` },
    contentType: 'application/pdf',
  });
  check('blob client upload', !!blob?.url, blob?.url);
} catch (e) {
  check('blob client upload', false, e.message);
}

try {
  await blobClient.upload('documents/evil.txt', new File(['x'], 'evil.txt', { type: 'text/plain' }), {
    access: 'public', handleUploadUrl: `${base}/api/documents/upload-token`, headers: { Authorization: `Bearer ${token}` },
  });
  check('non-PDF upload rejected', false);
} catch (e) {
  check('non-PDF upload rejected', true, e.message.slice(0, 80));
}

r = await api('POST', '/api/documents', token, { title: 'E2E Doc', fileUrl: 'https://evil.example.com/documents/x.pdf', fileName: 'x.pdf' });
check('foreign file URL rejected', r.status === 400, r.json?.error);

r = await api('POST', '/api/documents', token, { title: 'E2E Doc', fileUrl: blob?.url, fileName: file.name, fileSize: file.size });
check('create document + extract text', r.status === 201 && r.json?.data?.status === 'ready', r.json?.error || `status=${r.json?.data?.status}`);
const docId = r.json?.data?._id;

r = await api('GET', '/api/documents', token);
check('list documents', r.status === 200 && r.json?.data?.length === 1 && r.json.data[0].flashcardSetCount === 0);

r = await api('GET', `/api/documents/${docId}`, token);
check('get document', r.status === 200 && r.json?.data?.fileAvailable === true && r.json?.data?.extractedText === undefined);

r = await api('GET', `/api/documents/not-an-id`, token);
check('bad document id -> 404', r.status === 404);

if (aiFlag === '--ai') {
  r = await api('POST', '/api/ai/generate-flashcards', token, { documentId: docId, count: 5 });
  check('AI flashcards', r.status === 201 && r.json?.data?.cards?.length > 0, r.json?.error || `${r.json?.data?.cards?.length} cards`);
  const cardId = r.json?.data?.cards?.[0]?._id;
  const setId = r.json?.data?._id;

  r = await api('POST', `/api/flashcards/${cardId}/review`, token);
  check('review flashcard', r.status === 200);
  r = await api('PUT', `/api/flashcards/${cardId}/star`, token);
  check('star flashcard', r.status === 200);

  r = await api('POST', '/api/ai/generate-quiz', token, { documentId: docId, numQuestions: 3 });
  const quiz = r.json?.data;
  check('AI quiz', r.status === 201 && quiz?.questions?.length > 0 && quiz.questions.every(q => q.options.length === 4),
    r.json?.error || `${quiz?.questions?.length} questions`);
  check('quiz answers hidden before submission', quiz?.questions?.every(q => q.correctAnswer === undefined && q.explanation === undefined));

  if (quiz?._id) {
    const answers = quiz.questions.map((q, i) => ({ questionIndex: i, selectedAnswer: q.options[0] }));
    r = await api('POST', `/api/quizzes/${quiz._id}/submit`, token, { answers });
    const correctCount = r.json?.data?.correctCount;
    check('submit quiz', r.status === 200 && typeof correctCount === 'number', `score=${r.json?.data?.score}`);
    r = await api('GET', `/api/quizzes/${quiz._id}/results`, token);
    const quizResults = r.json?.data?.results || [];
    check('quiz results', r.status === 200 && quizResults.length === quiz.questions.length
      && quizResults.filter(x => x.isCorrect).length === correctCount
      && quizResults.every(x => x.options.includes(x.correctAnswer)));
  }

  r = await api('POST', '/api/ai/generate-summary', token, { documentId: docId });
  check('AI summary', r.status === 200 && (r.json?.data?.summary || '').length > 50, r.json?.error);

  r = await api('POST', '/api/ai/chat', token, { documentId: docId, question: 'What are the main topics covered (briefly)?' });
  check('AI chat', r.status === 200 && (r.json?.data?.answer || '').length > 20, r.json?.error);
  r = await api('POST', '/api/ai/chat', token, { documentId: docId, question: 'Can you expand on the first one?' });
  check('AI chat follow-up', r.status === 200 && (r.json?.data?.answer || '').length > 20, r.json?.error);

  r = await api('GET', `/api/ai/chat-history/${docId}`, token);
  check('chat history', r.status === 200 && r.json?.data?.length === 4);

  r = await api('POST', '/api/ai/explain-concept', token, { documentId: docId, concept: 'variables (in C++)' });
  check('AI explain concept', r.status === 200 && (r.json?.data?.explanation || '').length > 50, r.json?.error);

  r = await api('GET', '/api/progress/dashboard', token);
  check('dashboard', r.status === 200 && r.json?.data?.overview?.totalFlashcardSets === 1 && r.json.data.overview.studyStreak >= 1,
    `streak=${r.json?.data?.overview?.studyStreak}`);
  void setId;
}

r = await api('PUT', '/api/auth/profile', token, { username: `e2e${stamp}b` });
check('update profile', r.status === 200 && r.json?.data?.username === `e2e${stamp}b`);
r = await api('POST', '/api/auth/change-password', token, { currentPassword: 'nope', newPassword: 'abcdef' });
check('change password wrong current -> 400', r.status === 400);
const oldToken = token;
r = await api('POST', '/api/auth/change-password', token, { currentPassword: password, newPassword: 'newsecret1' });
check('change password returns a new token', r.status === 200 && !!r.json?.data?.token);
token = r.json?.data?.token || token;
r = await api('GET', '/api/auth/profile', oldToken);
check('old token revoked after password change', r.status === 401);

r = await api('GET', '/api/usage', token);
check('usage endpoint', r.status === 200 && typeof r.json?.data?.kinds?.chat?.remaining === 'number',
  JSON.stringify(r.json?.data?.kinds || {}));

r = await api('DELETE', `/api/documents/${docId}`, token);
check('delete document', r.status === 200);
if (blob?.url) {
  const head = await fetch(blob.url, { method: 'HEAD', cache: 'no-store' });
  check('blob deleted with document', head.status === 404 || head.status === 403, `HEAD ${head.status}`);
}
r = await api('GET', '/api/progress/dashboard', token);
check('cascade delete (no orphan sets/quizzes)', r.status === 200 && r.json?.data?.overview?.totalFlashcardSets === 0 && r.json?.data?.overview?.totalQuizzes === 0);

r = await api('DELETE', '/api/auth/account', token, { password: 'newsecret1' });
check('delete account (cleanup)', r.status === 200);
r = await api('GET', '/api/auth/profile', token);
check('deleted account token rejected', r.status === 401);

const failed = results.filter(x => !x.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
