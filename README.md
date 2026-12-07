# Gobez (ጎበዝ) — study smart, hear “Gobez!”

A study copilot that turns PDFs into actionable study materials so you stop rereading and start retaining. It solves:
- Scattered study workflows: upload once, get flashcards, quizzes, summaries, and chat in one place.
- Slow comprehension: AI chat answers questions with document-grounded context.
- Passive reading: auto-generated quizzes and flashcards promote active recall.
- Content overload: concise summaries highlight what matters.
- Context loss: dashboard tracks documents, flashcard sets, quizzes, and progress per user.

## What you get
- PDF upload straight to Vercel Blob storage, with text extraction and chunking
- AI-powered flashcards, quizzes, summaries, study guides, mind maps, concept explanations and document chat (Gemini via the AI SDK), and optional audio overviews
- Exam prep: the driver's license theory test and university exit exam practice by department
- Secure user accounts with JWT auth
- Document viewer with direct PDF access
- Flashcard study mode, quizzes with results, profile page, and a progress dashboard

## Translations
UI strings live in `frontend/ai-learning-assistant/src/locales/<lang>/<namespace>.json`. English is the source; Amharic drafts are generated with Gemini and reviewed by a human:
`cd frontend/ai-learning-assistant && GEMINI_API_KEY=... node scripts/translate-locales.mjs` translates only new or changed strings and writes the list to review in `scripts/translation-review-am.md`.

## Live
- App: https://gobez-study.vercel.app (also https://ai-learning-assistant-iota.vercel.app) — installable as an app (PWA) on phones
- API: https://gobez-api.vercel.app (health: `/health`)

## Tech
- Backend: Express 5 on Vercel Functions, MongoDB Atlas + Mongoose, JWT auth, Vercel Blob (PDF storage), unpdf (text extraction), AI SDK + Gemini (structured output)
- Frontend: React 19 + Vite, React Router, Tailwind v4 design tokens (light/dark), TanStack Query, react-i18next (English + Amharic), PWA (vite-plugin-pwa), `@vercel/blob/client` for direct uploads

## Local setup
1) Backend
   - `cd backend && npm install`
   - `vercel link` (project `ai-learning-assistant-api`) then `vercel env pull .env.local`, or copy `.env.example` to `.env` and fill it in
   - `npm run dev` (http://localhost:5000)
   - On macOS, AirPlay Receiver already listens on port 5000 (requests get a 403 from `AirTunes`): set `PORT=5050` in `backend/.env` and point the frontend's `VITE_API_BASE_URL` at it, or turn AirPlay Receiver off in System Settings
2) Frontend
   - `cd frontend/ai-learning-assistant && npm install`
   - Copy `.env.example` to `.env` (`VITE_API_BASE_URL=http://localhost:5000`)
   - `npm run dev` (http://localhost:5173)

## Environment variables
- Backend (see `backend/.env.example`)
  - `MONGODB_URI` - MongoDB Atlas connection string
  - `JWT_SECRET`, `JWT_EXPIRE` (default `7d`)
  - `GEMINI_API_KEY` - from https://aistudio.google.com/apikey (if unset, requests go through Vercel AI Gateway)
  - `AI_MODEL` (default `gemini-3.5-flash-lite`)
  - `BLOB_READ_WRITE_TOKEN` - set automatically when the Blob store is connected to the Vercel project
  - `MAX_FILE_SIZE` (default 10 MB)
  - `FRONTEND_URLS` - comma-separated allowed origins
  - `ADMIN_EMAILS` - comma-separated emails of the accounts that review question reports (unset: no admins)
  - Optional limits: `QUOTA_GENERATE_PER_DAY`, `QUOTA_CHAT_PER_DAY`, `QUOTA_AUDIO_PER_DAY`, `AI_GLOBAL_DAILY_BUDGET`
  - Audio overviews (off by default): `AUDIO_OVERVIEWS=on`, optional `AUDIO_MODEL`, `AUDIO_VOICE`
- Frontend
  - `VITE_API_BASE_URL` - backend URL

Never commit `.env` files; secrets live in Vercel project environment variables.

## Spaced repetition (FSRS)
Flashcards are scheduled with FSRS-7 (`ts-fsrs`, 90% target retention). `/review` shows due cards first, then up to
`NEW_CARDS_PER_DAY` (default 20) new cards; ratings are Again/Hard/Good/Easy (keys 1–4), with undo. Each card stores its
scheduling state (`cards[].srs`); every review is logged in `ReviewLog` (streaks, retention, forecast, undo, idempotent retries).

## Document chat with citations
`POST /api/ai/chat/stream` streams answers as an AI SDK UI message stream (`useChat` on the client). PDFs are chunked
page by page; each question gets the best-matching excerpts (BM25, Unicode-aware with Amharic prefix and character-pair
matching; short documents are sent whole, and questions that share no words with the document, such as Amharic questions
about English notes, get as much of the document as fits). Excerpts are labelled `[S1]…` with their page; the answer cites
them, and the server sends the cited sources with a verbatim supporting quote (`data-sources` part). The chat shows them as
chips that open the quote and jump to the page in the in-app PDF viewer. `POST /api/ai/chat` is the same without streaming.
Summaries are saved per document and language (`StudyAsset`), so reopening one costs no AI quota.

## Study guide, mind map and audio overview
On a document's AI tab, next to the summary (all saved per document and language in `StudyAsset`, so reopening costs
no quota; failed requests are refunded):
- Study guide (`POST /api/ai/generate-study-guide`, `GET /api/ai/study-guide/:documentId`): overview, key terms, main ideas
  and likely exam questions with model answers (hidden until opened), each linked to its PDF page. Pages the document
  doesn't have are dropped. Uses the "generate" allowance.
- Mind map (`POST /api/ai/generate-mind-map`, `GET /api/ai/mind-map/:documentId`): a central topic with 4-7 branches,
  their sub-topics and details, drawn as nested lists (readable on phones and by screen readers). "Generate" allowance.
- Audio overview (`POST /api/ai/generate-audio`, `GET /api/ai/audio/:documentId`): AI writes a 1-2 minute script, a Gemini
  speech model reads it (`generateSpeech`, WAV 24 kHz mono, about 3-6 MB), and it's stored in Vercel Blob under `audio/` and
  deleted with its document or account. **Off by default**: set `AUDIO_OVERVIEWS=on` (needs `GEMINI_API_KEY`; speech
  doesn't go through the AI Gateway). Optional `AUDIO_MODEL` (default `gemini-3.8-flash-lite-tts`) and `AUDIO_VOICE`
  (default `Kore`). Uses the "audio" allowance (`QUOTA_AUDIO_PER_DAY`, default 3). Checked on a preview (2026-12-07):
  ~17 s to make, a 77 s / 3.5 MB recording for a library topic. On for `exam-prep` previews only so far.

## Quizzes
Quizzes are generated with options (`POST /api/ai/generate-quiz`: question count, types `mcq`/`truefalse`/`short`,
difficulty, topic, and `focus: 'weak'` to target questions the student missed and flashcards they keep forgetting); each
question records its PDF page. Every try is a `QuizAttempt` (`/api/quizzes/:id/attempts`): practice attempts grade each
answer at once, exam attempts save answers (optional time limit) and grade on submit; an unfinished attempt resumes after
a refresh, and quizzes can be retaken. Short answers are graded by AI in one batched call, with an automatic word-overlap
fallback when AI is unavailable. Results offer "explain my mistake" (AI, citing pages, saved) and turning missed questions
into a flashcard deck. Older completed quizzes are converted into an attempt the first time they're opened.

## Exam prep
New accounts are asked what they're preparing for (`/start`). Exam prep tracks live in `backend/prep/<id>/`
(`track.json`: units → skills, mock exam format, daily goal; `questions.json`: the bank, first option correct). Every folder
with a `track.json` is loaded and validated at startup and in tests, so a broken edit fails fast.
- Driver's license theory test (`driving`): English and Amharic, with road signs the app draws.
- University exit exam, by department (`exit-<department>`, the key from `frontend/.../src/lib/departments.js`):
  English only, like the real exam (`"languages": ["en"]`; titles stay bilingual). Pilot banks: Nursing (units follow the
  Ministry of Education's 2023 test blueprint for BSc Comprehensive Nursing) and Software Engineering (the Ministry's
  competency focus areas). Mock exams are 50 questions in 75 minutes with a 50% pass mark: a practice format, not the
  official one. Departments without a bank say practice is coming. To add one, create `backend/prep/exit-<department>/`.
- Practice by unit with instant feedback, timed mock exams across every unit, per-skill mastery and readiness, results by
  unit, and cards from missed questions (pictures and code kept). Students can report a question.
- All questions are drafts (`"review": "draft"`) until a qualified reviewer checks them.
- Question reports: accounts listed in `ADMIN_EMAILS` get "Question reports" in the sidebar (`/admin/reports`). Reports
  are grouped by question, most reported first, with the question in every language and the correct answer marked
  (never who reported it). Fix the question in the bank, deploy, then mark its reports fixed (or dismiss them). Everyone
  else gets a 404 from `/api/admin/*`.

## AI models and quota
The app uses `AI_MODEL` (default `gemini-3.5-flash-lite`) and falls back through `AI_MODEL_FALLBACKS`
(default `gemini-3.1-flash-lite,gemini-2.5-flash-lite,gemini-3.5-flash`) when a model is out of quota (429) or
overloaded (503). Gemini's free tier limits each model per project per day (3.5 Flash Lite about 500 requests,
2.5 Flash Lite only 20), so the biggest quotas go first. `AI_GLOBAL_DAILY_BUDGET` should stay below the chain's
combined daily capacity. Content scripts (library build,
translations) should use a separate key from another Google Cloud project via `CONTENT_GEMINI_API_KEY`, so they never
consume the live app's quota.

## Daily AI limits
Each account has daily allowances (reset at midnight in the user's time zone, sent by the browser as `X-Timezone`):
`QUOTA_GENERATE_PER_DAY` (flashcards, quizzes, summaries; default 15), `QUOTA_CHAT_PER_DAY` (chat and explanations; default 50), `QUOTA_AUDIO_PER_DAY` (default 3).
`AI_GLOBAL_DAILY_BUDGET` (default 900 units; chat = 1, generation = 3, audio = 20) stops AI for the day before the free-tier
models run out (roughly 1,000 requests a day across the model chain), so students see a clear message instead of errors.
Raise these if Gemini billing is enabled.
`GET /api/usage` returns today's usage; failed AI calls are refunded.

## Testing
- Backend unit/integration tests (in-memory MongoDB, mocked Blob and AI): `cd backend && npm test`
- End-to-end checks against a running deployment (creates a throwaway account and deletes it afterwards):
  - `cd e2e && npm install`
  - API: `node api.mjs <apiUrl> <file.pdf> --ai` (set `FRONTEND_ORIGIN` when testing a non-production frontend)
  - Library journey: `node library-flow.mjs <siteUrl> <apiUrl>`; review session: `node review-flow.mjs <siteUrl> <apiUrl>`
  - Browser: `npx playwright install chromium && node ui-smoke.mjs <siteUrl> <file.pdf>` (screenshots in `e2e/shots/`)
  - Quizzes and Learn mode: `node quiz-flow.mjs <siteUrl> <apiUrl>` (`NO_AI=1` skips the one AI request)
  - Exam prep: `node prep-api.mjs <apiUrl>` and `node prep-ui.mjs <siteUrl>` (`--report` on prep-api files a real
    question report, which deleting the account doesn't remove: leave it off against shared databases)
  - Study guide and mind map: `node study-tools-flow.mjs <siteUrl> <apiUrl>` (2 AI requests)
  - Question report review: `ADMIN_EMAIL=<an address in ADMIN_EMAILS, without an account> node admin-reports.mjs <siteUrl>`
  - Against a local stack, start the backend on a throwaway database (not the one in `.env`), seed the library
    (`MONGODB_URI=... node scripts/library/seed.mjs`), and raise `REGISTER_LIMIT_PER_HOUR`: every flow signs up a new
    account and the default allows 10 an hour per network
- CI (GitHub Actions) runs backend tests and frontend lint + build on every pull request and push to `main`.

## Deploy
Both apps are Vercel projects.
- Frontend: project `ai-learning-assistant`, root `frontend/ai-learning-assistant` (Vite). `vercel.json` adds the SPA fallback so deep links work.
- Backend: project `ai-learning-assistant-api`, root `backend` (Express, region `bom1` near the Atlas cluster in `ap-south-1`).
- Pushing to `main` deploys both. Manual deploy: `vercel deploy --prod` from each app's directory.
- Atlas free (M0) clusters pause after long inactivity; if `/health` reports the database unavailable, resume the cluster in the Atlas UI.

## How uploads work
1. The browser asks `POST /api/documents/upload-token` (authenticated) for a short-lived Blob upload token (PDF only, max 10 MB).
2. The browser uploads the PDF directly to Vercel Blob (bypasses the 4.5 MB serverless body limit).
3. The browser calls `POST /api/documents` with the blob URL; the API verifies it belongs to our store, extracts the text and stores chunks for AI features.
