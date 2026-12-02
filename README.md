# AI Learning Assistant

A study copilot that turns PDFs into actionable study materials so you stop rereading and start retaining. It solves:
- Scattered study workflows: upload once, get flashcards, quizzes, summaries, and chat in one place.
- Slow comprehension: AI chat answers questions with document-grounded context.
- Passive reading: auto-generated quizzes and flashcards promote active recall.
- Content overload: concise summaries highlight what matters.
- Context loss: dashboard tracks documents, flashcard sets, quizzes, and progress per user.

## What you get
- PDF upload straight to Vercel Blob storage, with text extraction and chunking
- AI-powered flashcards, quizzes, summaries, concept explanations and document chat (Gemini via the AI SDK)
- Secure user accounts with JWT auth
- Document viewer with direct PDF access
- Flashcard study mode, quizzes with results, profile page, and a progress dashboard

## Live
- App: https://ai-learning-assistant-iota.vercel.app
- API: https://ai-learning-assistant-api-rho.vercel.app (health: `/health`)

## Tech
- Backend: Express 5 on Vercel Functions, MongoDB Atlas + Mongoose, JWT auth, Vercel Blob (PDF storage), unpdf (text extraction), AI SDK + Gemini (structured output)
- Frontend: React 19 + Vite, React Router, Tailwind, axios, `@vercel/blob/client` for direct uploads

## Local setup
1) Backend
   - `cd backend && npm install`
   - `vercel link` (project `ai-learning-assistant-api`) then `vercel env pull .env.local`, or copy `.env.example` to `.env` and fill it in
   - `npm run dev` (http://localhost:5000)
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
- Frontend
  - `VITE_API_BASE_URL` - backend URL

Never commit `.env` files; secrets live in Vercel project environment variables.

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
