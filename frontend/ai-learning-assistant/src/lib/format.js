import i18n from "../i18n";

// Date/number formatting with Intl in the current UI language (replaces moment.js).
const locale = () => (i18n.language === "am" ? "am-ET" : "en-US");

const UNITS = [
  ["year", 60 * 60 * 24 * 365],
  ["month", 60 * 60 * 24 * 30],
  ["week", 60 * 60 * 24 * 7],
  ["day", 60 * 60 * 24],
  ["hour", 60 * 60],
  ["minute", 60],
];

/** "3 days ago", "in 2 hours", "just now". */
export const timeAgo = (value) => {
  if (!value) return "";
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  if (Math.abs(seconds) < 45) return i18n.t("common:time.justNow");
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(Math.round(seconds / 60), "minute");
};

/** "Dec 2, 2026" (style "medium") or "December 2, 2026" (style "long"). */
export const formatDate = (value, style = "medium") => {
  if (!value) return "";
  return new Intl.DateTimeFormat(locale(), { dateStyle: style }).format(new Date(value));
};

/** "Dec 2, 2026, 4:30 PM". */
export const formatDateTime = (value) => {
  if (!value) return "";
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
};

/** "1.2 MB". */
export const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
};
