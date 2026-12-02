// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    let statusCode = err.statusCode || (res.statusCode >= 400 ? res.statusCode : 500);
    let message = err.message || 'Internal Server Error';

    // Mongoose bad ObjectId
    if (err.name === 'CastError') {
        statusCode = 404;
        message = 'Resource not found';
    }

    // Mongoose duplicate key
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue || {})[0] || 'field';
        statusCode = 400;
        message = `That ${field} is already in use`;
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors).map(val => val.message).join(', ');
    }

    // Malformed JSON body
    if (err.type === 'entity.parse.failed') {
        statusCode = 400;
        message = 'Invalid JSON body';
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        message = 'Invalid token. Please log in again.';
        statusCode = 401;
    }
    if (err.name === 'TokenExpiredError') {
        message = 'Your token has expired. Please log in again.';
        statusCode = 401;
    }

    if (statusCode >= 500) {
        console.error('Error:', err);
        // Don't leak internals to clients
        if (process.env.NODE_ENV === 'production' && !err.expose) {
            message = err.publicMessage || 'Something went wrong. Please try again.';
        }
    }

    res.status(statusCode).json({
        success: false,
        error: message,
        message,
        statusCode,
        // A machine-readable reason, when the handler gave one (e.g. 'deadline_passed')
        ...(err.code && typeof err.code === 'string' && err.expose ? { code: err.code } : {}),
    });
};

export default errorHandler;
