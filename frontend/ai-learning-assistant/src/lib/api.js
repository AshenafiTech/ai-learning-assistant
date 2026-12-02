import axiosInstance from "../utils/axiosInstance";
import i18n from "../i18n";

/**
 * Error thrown by the api helper. `message` is always user-presentable; the API's own
 * fields (error, statusCode, quota, ...) are copied on for callers that need them.
 */
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    if (data && typeof data === "object") {
      for (const [key, value] of Object.entries(data)) {
        if (!(key in this)) this[key] = value;
      }
    }
  }
}

export const toApiError = (error, fallback) => {
  if (error instanceof ApiError) return error;
  const data = error?.response?.data;
  let message = data?.error || data?.message;
  if (!message) {
    if (error?.code === "ECONNABORTED") message = i18n.t("common:errors.timeout");
    else if (!error?.response) message = i18n.t("common:errors.network");
    else message = fallback || i18n.t("common:errors.generic");
  }
  return new ApiError(message, error?.response?.status, data);
};

const call = (promise, fallback) =>
  promise.then((res) => res.data).catch((error) => {
    throw toApiError(error, fallback);
  });

/** Thin wrapper over axios: resolves to the response body, rejects with ApiError. */
export const api = {
  get: (url, config, fallback) => call(axiosInstance.get(url, config), fallback),
  post: (url, body, config, fallback) => call(axiosInstance.post(url, body, config), fallback),
  put: (url, body, config, fallback) => call(axiosInstance.put(url, body, config), fallback),
  delete: (url, config, fallback) => call(axiosInstance.delete(url, config), fallback),
};
