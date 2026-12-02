import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isValidTimezone } from '../utils/day.js';

const unauthorized = (res, message) =>
    res.status(401).json({ success: false, error: message, message, statusCode: 401 });

const protect = async (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
        return unauthorized(res, 'Not authorized, no token');
    }

    let decoded;
    try {
        decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    } catch (error) {
        return unauthorized(res, error.name === 'TokenExpiredError'
            ? 'Your session has expired. Please log in again.'
            : 'Not authorized, token failed');
    }

    try {
        const user = await User.findById(decoded.id).select('-password');
        if (!user) {
            return unauthorized(res, 'User not found');
        }

        // Tokens issued before a password change (or other revocation) are no longer valid
        if ((decoded.v ?? 0) !== (user.tokenVersion ?? 0)) {
            return unauthorized(res, 'Your session has expired. Please log in again.');
        }

        // Keep the user's time zone in sync with their browser (used for daily limits and streaks)
        const timezone = req.headers['x-timezone'];
        if (timezone && timezone !== user.timezone && isValidTimezone(timezone)) {
            user.timezone = timezone;
            await User.updateOne({ _id: user._id }, { timezone });
        }

        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};

export default protect;
