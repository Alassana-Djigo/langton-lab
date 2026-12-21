// Talking to the REST API of the server with fetch. Authentication uses the session cookie, and
// Django wants its CSRF token in a header on every request that changes something.

export class ApiError extends Error {
  /** `status` is the HTTP status, or 0 when the server could not be reached at all. */
  constructor(status, body) {
    super(`API error ${status}`);
    this.status = status;
    this.body = body;
  }
}

/** The token Django put in the `csrftoken` cookie, or an empty string. */
export function csrfToken(cookies = globalThis.document?.cookie ?? "") {
  for (const part of cookies.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "csrftoken") return decodeURIComponent(rest.join("="));
  }
  return "";
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Sends a JSON request and returns the parsed JSON (or null). Throws an ApiError on failure. */
export async function request(method, url, body = undefined) {
  const headers = { Accept: "application/json" };
  const init = { method, headers, credentials: "same-origin" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  if (!SAFE_METHODS.has(method)) {
    headers["X-CSRFToken"] = csrfToken();
  }

  let response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(0, null);
  }
  const text = response.status === 204 ? "" : await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

export const api = {
  session: () => request("GET", "/api/auth/session/"),
  register: (username, password) => request("POST", "/api/auth/register/", { username, password }),
  login: (username, password) => request("POST", "/api/auth/login/", { username, password }),
  logout: () => request("POST", "/api/auth/logout/"),
};

const FIELD_NAMES = { username: "Username", password: "Password" };

/** A sentence a person can act on for an ApiError. Other errors are bugs and are rethrown. */
export function describeError(error) {
  if (!(error instanceof ApiError)) throw error;
  const { status, body } = error;
  if (status === 0) return "Could not reach the server. Check your connection and try again.";
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  if (status === 403) return "Your session has expired. Reload the page and try again.";
  if (status === 400 && body && typeof body === "object") {
    const parts = Object.entries(body).map(([field, messages]) => {
      const text = Array.isArray(messages) ? messages.join(" ") : String(messages);
      return field === "detail" || field === "non_field_errors"
        ? text
        : `${FIELD_NAMES[field] ?? field}: ${text}`;
    });
    if (parts.length > 0) return parts.join(" ");
  }
  return "Something went wrong on the server. Try again in a moment.";
}
