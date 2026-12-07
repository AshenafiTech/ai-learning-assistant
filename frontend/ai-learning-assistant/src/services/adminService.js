import { api } from "../lib/api";

// Admin pages (accounts in the API's ADMIN_EMAILS). Everyone else gets 404 from these routes.

/**
 * Exam prep question reports grouped by question:
 * { questions: [{ track, trackTitle, questionId, question, count, byReason, latestAt, reports }], tracks, truncated }
 */
const listReports = ({ status = "open", track, reason } = {}) =>
  api
    .get("/api/admin/reports", { params: { status, ...(track ? { track } : {}), ...(reason ? { reason } : {}) } })
    .then((body) => body?.data);

/** Move every report of a question with status `from` (default open) to `status`. */
const setQuestionStatus = ({ track, questionId, status, from }) =>
  api.put("/api/admin/reports/question", { track, questionId, status, from }).then((body) => body?.data);

const adminService = { listReports, setQuestionStatus };

export default adminService;
