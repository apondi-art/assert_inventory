/** Typed fetch wrapper for the IAMRS API. Same-origin (/api/v1), cookie session, RFC 7807 errors. */
export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public errors: FieldError[] = [],
    public body: Record<string, any> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
  /** First message for a field, for inline form errors. */
  field(name: string): string | undefined {
    return this.errors.find((e) => e.field === name)?.message;
  }
}

type StepUpHandler = () => Promise<void>;
let stepUpHandler: StepUpHandler | null = null;
export const setStepUpHandler = (h: StepUpHandler | null) => {
  stepUpHandler = h;
};

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (h: (() => void) | null) => {
  onUnauthorized = h;
};

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Send an Idempotency-Key so a retried request on a weak connection never posts twice. */
  idempotent?: boolean;
  /** Send this key instead of a new one, so a repeated attempt at the same write is recognised. */
  idempotencyKey?: string;
  formData?: FormData;
  raw?: boolean;
}

const BASE = "/api/v1";

function qs(q?: Query) {
  if (!q) return "";
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random();

async function parseError(res: Response): Promise<ApiError> {
  let body: Record<string, any> = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  return new ApiError(res.status, body.code ?? "ERROR", body.detail ?? body.error ?? res.statusText ?? "Request failed", body.errors ?? [], body);
}

export async function request<T = unknown>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (opts.formData) body = opts.formData;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  if (opts.idempotent || opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey ?? newKey();
  const res = await fetch(`${path.startsWith("http") ? path : BASE + path}${qs(opts.query)}`, {
    method: opts.method ?? "GET",
    headers,
    body,
    credentials: "same-origin",
    signal: opts.signal,
  });
  if (res.ok) {
    if (opts.raw) return res as unknown as T;
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
  const err = await parseError(res);
  if (err.code === "STEP_UP_REQUIRED" && stepUpHandler && !retried) {
    await stepUpHandler(); // throws if the user cancels
    return request<T>(path, opts, true);
  }
  if (res.status === 401 && err.code !== "STEP_UP_REQUIRED" && err.code !== "INVALID_CREDENTIALS" && err.code !== "INVALID_MFA_CODE" && err.code !== "CAPTCHA_REQUIRED") {
    onUnauthorized?.();
  }
  throw err;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, o: Partial<RequestOptions> = {}) => request<T>(path, { method: "POST", body, ...o }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  del: <T>(path: string, body?: unknown) => request<T>(path, { method: "DELETE", body }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", formData: form }),
};

/** Download a response as a file (exports, templates, error reports). */
export async function downloadFrom(path: string, init: { method?: "GET" | "POST"; body?: unknown; fallbackName: string }) {
  const res = await request<Response>(path, { method: init.method ?? "GET", body: init.body, raw: true });
  const cd = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? init.fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { name, size: blob.size, contentType: res.headers.get("Content-Type") };
}

export const errorMessage = (e: unknown): string =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Something went wrong";
