import { api } from "../lib/api";

// Exam prep tracks (driver's license theory test, exit exams by department). Practice sessions and
// mock exams are quizzes, taken with the normal quiz player: starting one resolves to { quizId, attemptId }.

/** Tracks there are questions for: [{ id, exam, department, title, subtitle, questionCount, review }]. */
const listTracks = () => api.get("/api/prep").then((body) => body?.data || []);

/** Track home: units with mastery, readiness, today's goal, streak, mock exams. */
const getTrack = (track) => api.get(`/api/prep/${encodeURIComponent(track)}`).then((body) => body?.data);

/** Practice a unit (default: the one to study next). */
const startPractice = (track, unit) =>
  api.post(`/api/prep/${encodeURIComponent(track)}/practice`, unit ? { unit } : {}).then((body) => body?.data);

/** A timed mock exam over every unit (resumes an unfinished one). */
const startMock = (track) => api.post(`/api/prep/${encodeURIComponent(track)}/mock`).then((body) => body?.data);

/** Report a problem with a question: reason is wrong_answer | unclear | translation | other. */
const reportQuestion = (track, { quizId, questionIndex, reason, note }) =>
  api.post(`/api/prep/${encodeURIComponent(track)}/report`, { quizId, questionIndex, reason, note });

const prepService = { listTracks, getTrack, startPractice, startMock, reportQuestion };

export default prepService;
