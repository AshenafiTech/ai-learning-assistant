import { upload } from "@vercel/blob/client";
import axiosInstance from "../utils/axiosInstance";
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

const getDocuments = async () => {
    try {
        const response = await axiosInstance.get(API_PATHS.DOCUMENTS.GET_DOCUMENTS);
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to fetch documents" };
    }
};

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
        throw { message: error?.message || "Failed to upload file" };
    }

    try {
        const response = await axiosInstance.post(
            API_PATHS.DOCUMENTS.CREATE,
            {
                title,
                fileUrl: blob.url,
                fileName: file.name,
                fileSize: file.size,
            },
            { timeout: 120000 }
        );
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to process document" };
    }
};

const deleteDocument = async (documentId) => {
    try {
        const response = await axiosInstance.delete(API_PATHS.DOCUMENTS.DELETE_DOCUMENT(documentId));
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to delete document" };
    }
};

const getDocumentById = async (documentId) => {
    try {
        const response = await axiosInstance.get(API_PATHS.DOCUMENTS.GET_DOCUMENT_BY_ID(documentId));
        // return the actual document object (backend wraps it in { success, data })
        return response.data?.data || response.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to fetch document" };
    }
};

const documentService = {
    getDocuments,
    uploadDocument,
    deleteDocument,
    getDocumentById,
};

export default documentService;
