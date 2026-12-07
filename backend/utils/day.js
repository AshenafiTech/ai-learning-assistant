/**
 * Return true when `timezone` is a valid IANA time zone name.
 * @param {string} timezone
 */
export const isValidTimezone = (timezone) => {
    if (!timezone || typeof timezone !== 'string' || timezone.length > 64) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        return true;
    } catch {
        return false;
    }
};

/**
 * The calendar day (YYYY-MM-DD) for `date` in `timezone` (falls back to UTC).
 * @param {string} [timezone]
 * @param {Date} [date]
 */
export const dayKey = (timezone = 'UTC', date = new Date()) => {
    const tz = isValidTimezone(timezone) ? timezone : 'UTC';
    // en-CA formats as YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
};

/**
 * Consecutive days with activity ending today (or yesterday, so the streak survives until tonight).
 * @param {string[]} days YYYY-MM-DD keys in `timezone`
 * @param {string} [timezone]
 */
export const computeStreak = (days, timezone) => {
    const set = new Set(days);
    const cursor = new Date();
    if (!set.has(dayKey(timezone, cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
    let streak = 0;
    while (set.has(dayKey(timezone, cursor))) {
        streak += 1;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    return streak;
};
