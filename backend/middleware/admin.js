/**
 * Admins are the accounts whose email is listed in ADMIN_EMAILS (comma-separated, any case).
 * With ADMIN_EMAILS unset nobody is an admin.
 */
const adminEmails = () =>
    new Set(
        (process.env.ADMIN_EMAILS || '')
            .split(',')
            .map((email) => email.trim().toLowerCase())
            .filter(Boolean)
    );

export const isAdmin = (user) => Boolean(user?.email) && adminEmails().has(String(user.email).toLowerCase());

/**
 * Use after `protect`. Everyone else gets the same 404 as a route that doesn't exist, so admin
 * routes aren't discoverable.
 */
const requireAdmin = (req, res, next) => {
    if (isAdmin(req.user)) return next();
    return res.status(404).json({ success: false, error: 'Route not found', message: 'Route not found', statusCode: 404 });
};

export default requireAdmin;
