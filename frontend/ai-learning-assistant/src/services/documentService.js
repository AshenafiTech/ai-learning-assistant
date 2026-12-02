import { api, toApiError } from "../lib/api";
import { API_PATHS, BASE_URL } from "../utils/apiPaths";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (enforced server-side too)

export const isPdfFile = (file) =>
    Boolean(file) &&
    (file.type === "application/pdf" || /\.pdf$/i.test(file.name || ""));

// Blob pathnames should be URL-safe; the server adds a random suffix.
const sanitizeFileName = (name = "document.pdf") => {
    const base = name
        .replace(/\.[^/.]+$/, "")
        .normalize("NFKD")
        .replace(/[^\w-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80);
    return `${base || "document"}.pdf`;
};

// { success, count, data: documents[] }
const getDocuments = () => api.get(API_PATHS.DOCUMENTS.GET_DOCUMENTS);

/**
 * Upload a PDF straight from the browser to Vercel Blob, then register it with the API
 * (which extracts the text). Bypasses the 4.5 MB serverless request-body limit.
 * @param {File} file
 * @param {string} title
 * @param {(percentage: number) => void} [onProgress]
 */
const uploadDocument = async (file, title, onProgress) => {
    let blob;
    try {
        const { upload } = await import("@vercel/blob/client"); // only loaded when uploading
        const token = localStorage.getItem("token");
        blob = await upload(`documents/${sanitizeFileName(file.name)}`, file, {
            access: "public",
            handleUploadUrl: `${BASE_URL}${API_PATHS.DOCUMENTS.UPLOAD_TOKEN}`,
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            contentType: "application/pdf",
            multipart: false,
            onUploadProgress: onProgress
                ? ({ percentage }) => onProgress(Math.round(percentage))
                : undefined,
        });
    } catch (error) {
        throw toApiError(error, error?.message || "Failed to upload file");
    }

    return api.post(
        API_PATHS.DOCUMENTS.CREATE,
        { title, fileUrl: blob.url, fileName: file.name, fileSize: file.size },
        { timeout: 120000 }
    );
};

const deleteDocument = (documentId) => api.delete(API_PATHS.DOCUMENTS.DELETE_DOCUMENT(documentId));

// Returns the document object itself
const getDocumentById = (documentId) =>
    api.get(API_PATHS.DOCUMENTS.GET_DOCUMENT_BY_ID(documentId)).then((body) => body?.data || body);

const documentService = { getDocuments, uploadDocument, deleteDocument, getDocumentById };

export default documentService;
