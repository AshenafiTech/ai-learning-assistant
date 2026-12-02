// API errors arrive as { success: false, error, message } (or a plain { message } on network failure)
export const getErrorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  (typeof err === "string" && err) || err?.error || err?.message || fallback;
