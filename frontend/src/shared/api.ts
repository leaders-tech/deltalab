/*
This file sends frontend requests to the backend: JSON, forms with files, and requests that download a file.
Edit this file when API path rules, shared fetch behavior, session refresh, or API error parsing changes.
Copy the helper pattern here when you add another shared browser API helper.
*/

import type { ApiResponse } from "./types";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getApiBasePath(): string {
  const configured = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim();
  if (configured) {
    const withLeadingSlash = configured.startsWith("/") ? configured : `/${configured}`;
    return withLeadingSlash.replace(/\/+$/, "");
  }
  return "/api";
}

const apiBasePath = getApiBasePath();

async function readApiPayload<T>(response: Response): Promise<ApiResponse<T>> {
  const text = await response.text();
  if (!text) {
    throw new ApiError(response.status, "empty_response", "Сервер вернул пустой ответ.");
  }

  try {
    return JSON.parse(text) as ApiResponse<T>;
  } catch {
    throw new ApiError(response.status, "invalid_json", "Сервер недоступен или вернул ошибку. Попробуйте позже.");
  }
}

async function sendPost(path: string, body: unknown): Promise<Response> {
  // FormData goes as multipart (the browser sets the Content-Type itself); everything else goes as JSON.
  const isForm = body instanceof FormData;
  try {
    return await fetch(`${apiBasePath}${path}`, {
      method: "POST",
      credentials: "include",
      headers: isForm ? undefined : { "Content-Type": "application/json" },
      body: isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network_error", "Нет связи с сервером. Проверьте интернет и попробуйте снова.");
  }
}

async function sendWithRefresh(path: string, body: unknown): Promise<Response> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  let response = await sendPost(normalizedPath, body);

  // The login cookie lives for a short time. When it runs out, ask for a new one once and repeat the request.
  // Auth endpoints are skipped so a failed refresh cannot loop forever.
  if (response.status === 401 && !normalizedPath.startsWith("/auth/")) {
    const refreshResponse = await sendPost("/auth/refresh", {});
    if (refreshResponse.ok) {
      response = await sendPost(normalizedPath, body);
    }
  }
  return response;
}

/** POST to the backend and return `data` from the answer. A FormData body is sent as multipart form data (for files). */
export async function postJson<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await sendWithRefresh(path, body);
  const payload = await readApiPayload<T>(response);
  if (!payload.ok) {
    throw new ApiError(response.status, payload.error.code, payload.error.message);
  }
  return payload.data;
}

/** POST to the backend and get a file back (for example a zip). Errors still come as the usual JSON answer. */
export async function postForFile(path: string, body: unknown = {}): Promise<{ blob: Blob; filename: string }> {
  const response = await sendWithRefresh(path, body);
  if (!response.ok) {
    const payload = await readApiPayload<unknown>(response);
    throw payload.ok
      ? new ApiError(response.status, "bad_response", "Сервер вернул ошибку.")
      : new ApiError(response.status, payload.error.code, payload.error.message);
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "download";
  return { blob: await response.blob(), filename };
}

/** Full URL of an API path, for navigator.sendBeacon when the page closes. */
export function apiUrl(path: string): string {
  return `${apiBasePath}${path.startsWith("/") ? path : `/${path}`}`;
}
