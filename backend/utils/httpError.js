/**
 * Create an Error carrying an HTTP status code whose message is safe to show to users.
 * @param {number} statusCode
 * @param {string} message
 */
export const httpError = (statusCode, message) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    error.expose = true;
    return error;
};
