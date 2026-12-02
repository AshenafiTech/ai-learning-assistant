import { api } from "../lib/api";

// Ready-made study topics. Browsing is public; adding requires sign-in.

/** { data: topics[] } — params: { lang, audience, subject, q } */
const listTopics = (params = {}) => api.get("/api/library", { params });

/** Topic with notes in `lang`. */
const getTopic = (slug, lang) =>
    api.get(`/api/library/${encodeURIComponent(slug)}`, { params: { lang } }).then((body) => body?.data);

/** Adds the topic to the user's documents (idempotent). Resolves to { documentId, created }. */
const addTopic = (slug) =>
    api.post(`/api/library/${encodeURIComponent(slug)}/add`).then((body) => body?.data);

const libraryService = { listTopics, getTopic, addTopic };

export default libraryService;
