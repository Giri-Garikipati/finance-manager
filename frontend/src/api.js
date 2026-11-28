// Every request to the back end goes through api(), so the token, the address and
// error messages are handled in one place.

// Where the back end is. Comes from frontend/.env, so the deployed app can use another address.
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// What to do when the back end says the login is no longer valid (401). auth.jsx sets this.
let onLoggedOut = () => {};
export function whenLoggedOut(handler) {
  onLoggedOut = handler;
}

/**
 * Call the back end.
 * api("/dashboard/summary", { token, params: { currency: "INR" } })
 * api("/transactions", { method: "POST", token, json: { ... } })
 */
export async function api(path, { method = "GET", token, params, json, form } = {}) {
  const url = new URL(API_URL + path);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }

  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    body = form; // a form or a file upload: the browser sets the right Content-Type itself
  }

  let response;
  try {
    response = await fetch(url, { method, headers, body });
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the back end running?");
  }

  if (response.status === 401 && token) {
    onLoggedOut();
    throw new ApiError(401, "Your login has expired. Please log in again.");
  }
  if (response.status === 204) return null; // "done, nothing to send back"

  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, readError(data));
  return data;
}

/** FastAPI sends errors as {"detail": "..."} or, for 422, a list of problems. */
function readError(data) {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((problem) => `${problem.loc?.at(-1)}: ${problem.msg}`).join("; ");
  }
  return "Something went wrong. Please try again.";
}
