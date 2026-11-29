/**
 * API client. The access token lives only in memory; the refresh token is an httpOnly cookie
 * scoped to /api/v1/auth that JavaScript cannot read. On 401 we refresh once and retry.
 */
import type { TokenResponse } from "@/types/api";

/** Uses NEXT_PUBLIC_API_URL when set; otherwise the API on port 8000 of whatever host served the page
 *  (so http://192.168.x.x:3000 on a phone talks to http://192.168.x.x:8000, not the phone's own localhost). */
function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const envIsLocal = !env || /localhost|127\.0\.0\.1/.test(env);
    if (envIsLocal && host && host !== "localhost" && host !== "127.0.0.1") return `${window.location.protocol}//${host}:8000`;
  }
  return env || "http://localhost:8000";
}
export const API_URL = apiBase() + "/api/v1";

let accessToken: string | null = null;
let refreshing: Promise<TokenResponse | null> | null = null;
type Listener = (t: TokenResponse | null) => void;
const listeners = new Set<Listener>();

export const tokenStore = {
  get: () => accessToken,
  set: (t: string | null) => { accessToken = t; },
  subscribe: (fn: Listener) => { listeners.add(fn); return () => listeners.delete(fn); },
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors?: { field: string; message: string }[]) { super(message); }
}

function doRefresh(): Promise<TokenResponse | null> {
  return fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" })
    .then(async (r) => (r.ok ? ((await r.json()) as TokenResponse) : null))
    .catch(() => null);
}

/**
 * One refresh at a time — per tab (shared promise) and across tabs (Web Locks), because every tab shares the
 * same rotating refresh cookie. Without this, two tabs refreshing together could present an already-rotated
 * token and be treated as a stolen session.
 */
export async function refreshSession(): Promise<TokenResponse | null> {
  if (!refreshing) {
    const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
    const run = locks ? locks.request("medinet-refresh", () => doRefresh()) : doRefresh();
    refreshing = Promise.resolve(run)
      .then((t) => { accessToken = t?.access_token ?? null; listeners.forEach((l) => l(t)); return t; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

type Opts = Omit<RequestInit, "body"> & { body?: unknown; query?: Record<string, string | number | boolean | null | undefined>; retry?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const { body, query, retry = true, headers, ...rest } = opts;
  const qs = query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString() : "";
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(`${API_URL}${path}${qs}`, {
    ...rest,
    credentials: "include",
    headers: { ...(isForm || body === undefined ? {} : { "Content-Type": "application/json" }), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...headers },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  if (res.status === 401 && retry && accessToken !== null && !path.startsWith("/auth/login")) {
    const t = await refreshSession();
    if (t) return api<T>(path, { ...opts, retry: false });
  }
  if (!res.ok) {
    let detail = res.statusText, errors;
    try { const j = await res.json(); detail = typeof j.detail === "string" ? j.detail : detail; errors = j.errors; } catch { /* non-JSON */ }
    throw new ApiError(res.status, detail || "Request failed", errors);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const fileUrl = (path: string) => `${API_URL}${path}`;
