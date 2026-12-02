import { del } from '@vercel/blob';

// Blob tokens look like vercel_blob_rw_<storeId>_<secret>; public URLs are https://<storeId>.public.blob.vercel-storage.com/...
const getBlobStoreId = () => {
    const token = process.env.BLOB_READ_WRITE_TOKEN || '';
    const match = token.match(/^vercel_blob_rw_([^_]+)_/);
    return match ? match[1].toLowerCase() : null;
};

/**
 * True when `value` is an https URL of a document file in this app's own Blob store.
 * @param {string} value
 */
export const isOwnBlobUrl = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:') return false;
        if (!url.hostname.endsWith('.public.blob.vercel-storage.com')) return false;
        if (!url.pathname.startsWith('/documents/')) return false;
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
    const own = [].concat(urls || []).filter(isOwnBlobUrl);
    for (let i = 0; i < own.length; i += 100) {
        await del(own.slice(i, i + 100)).catch(err => console.error('Failed to delete blobs:', err.message));
    }
};
