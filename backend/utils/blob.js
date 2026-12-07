import { del, put } from '@vercel/blob';

// Blob tokens look like vercel_blob_rw_<storeId>_<secret>; public URLs are https://<storeId>.public.blob.vercel-storage.com/...
const getBlobStoreId = () => {
    const token = process.env.BLOB_READ_WRITE_TOKEN || '';
    const match = token.match(/^vercel_blob_rw_([^_]+)_/);
    return match ? match[1].toLowerCase() : null;
};

/**
 * True when `value` is an https URL of a file in this app's own Blob store, in one of `folders`
 * (by default only uploaded documents).
 * @param {string} value
 * @param {string[]} [folders]
 */
export const isOwnBlobUrl = (value, folders = ['documents']) => {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:') return false;
        if (!url.hostname.endsWith('.public.blob.vercel-storage.com')) return false;
        if (!folders.some((folder) => url.pathname.startsWith(`/${folder}/`))) return false;
        const storeId = getBlobStoreId();
        return !storeId || url.hostname.split('.')[0].toLowerCase() === storeId;
    } catch {
        return false;
    }
};

/**
 * Delete blobs that belong to this app, ignoring other URLs and errors.
 * @param {string | string[]} urls
 */
export const deleteBlobsQuietly = async (urls) => {
    const own = [].concat(urls || []).filter((url) => isOwnBlobUrl(url, ['documents', 'audio']));
    for (let i = 0; i < own.length; i += 100) {
        await del(own.slice(i, i + 100)).catch(err => console.error('Failed to delete blobs:', err.message));
    }
};

/**
 * Store a generated audio overview; resolves to its public URL.
 * @param {Uint8Array} bytes
 * @param {string} contentType
 */
export const putAudio = async (bytes, contentType) => {
    const blob = await put('audio/overview.wav', Buffer.from(bytes), { access: 'public', contentType, addRandomSuffix: true });
    return blob.url;
};
