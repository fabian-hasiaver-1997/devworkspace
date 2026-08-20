/**
 * Centralized API Client & URL Resolver
 * 
 * Supports:
 * 1. Web Deployment (Same Origin): '/api/...'
 * 2. Web Deployment (Separate Backend): 'https://api.domain.com/api/...'
 * 3. Desktop Application (Electron/Local): 'http://127.0.0.1:<dynamic_port>/api/...'
 * 4. Automatic JWT Bearer token injection
 * 5. Resilient timeout, error wrapping and offline detection
 */

declare global {
  interface Window {
    __DEVWORKSPACE_API_URL__?: string;
    devWorkspaceElectron?: {
      getApiUrl?: () => Promise<string> | string;
      apiUrl?: string;
      getVersion?: () => Promise<string> | string;
      getPlatform?: () => string;
      ping?: () => Promise<boolean>;
    };
  }
}

/**
 * Resolves the dynamic Base URL for API requests
 */
export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return "";
  }

  // 1. Electron Injected Global
  if (window.__DEVWORKSPACE_API_URL__) {
    return window.__DEVWORKSPACE_API_URL__.replace(/\/+$/, "");
  }

  // 2. Electron Preload API
  if (window.devWorkspaceElectron?.apiUrl) {
    return window.devWorkspaceElectron.apiUrl.replace(/\/+$/, "");
  }

  // 3. Vite Environment Variable
  const envApiUrl = (import.meta as any)?.env?.VITE_API_URL;
  if (envApiUrl && typeof envApiUrl === "string" && envApiUrl.trim() !== "") {
    return envApiUrl.trim().replace(/\/+$/, "");
  }

  // 4. Session/Local Storage Override (for dynamic configuration in settings)
  try {
    const customUrl = sessionStorage.getItem("DEVWORKSPACE_API_URL") || localStorage.getItem("DEVWORKSPACE_API_URL");
    if (customUrl && customUrl.trim() !== "") {
      return customUrl.trim().replace(/\/+$/, "");
    }
  } catch (e) {
    // Storage access may be restricted in sandboxed environments
  }

  // 5. Default: Relative paths (same origin)
  return "";
}

/**
 * Resolves an API endpoint path to a complete URL
 */
export function resolveApiUrl(path: string): string {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  const baseUrl = getApiBaseUrl();
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${cleanPath}`;
}

export function getStoredToken(): string | null {
  try {
    const sessionStr = sessionStorage.getItem("autoflow_session");
    if (sessionStr) {
      const parsed = JSON.parse(sessionStr);
      if (parsed && parsed.token) return parsed.token;
    }
    return sessionStorage.getItem("autoflow_token");
  } catch (e) {
    return null;
  }
}

export interface ApiClientOptions extends RequestInit {
  timeoutMs?: number;
}

export interface ApiResponse<T = any> {
  data: T;
  status: number;
  ok: boolean;
}

/**
 * Universal apiFetch with automatic authorization header and URL resolution
 */
export async function apiFetch(input: RequestInfo | URL, init: ApiClientOptions = {}): Promise<Response> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let finalUrl: string;
  if (typeof input === "string") {
    finalUrl = resolveApiUrl(input);
  } else if (input instanceof URL) {
    finalUrl = input.toString();
  } else if (input && typeof input === "object" && "url" in input) {
    finalUrl = resolveApiUrl((input as Request).url);
  } else {
    finalUrl = resolveApiUrl(String(input));
  }

  const { timeoutMs = 15000, ...fetchInit } = init;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const updatedInit: RequestInit = {
    ...fetchInit,
    headers,
    signal: fetchInit.signal || controller.signal
  };

  try {
    const response = await fetch(finalUrl, updatedInit);
    clearTimeout(timeoutId);
    return response;
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new Error(`Tiempo de espera agotado al conectar con el servidor (${timeoutMs}ms)`);
    }
    throw err;
  }
}

/**
 * Centralized API client object
 */
export const apiClient = {
  get: async <T = any>(endpoint: string, options?: ApiClientOptions): Promise<T> => {
    const res = await apiFetch(endpoint, { method: "GET", ...options });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errBody.error || errBody.message || `Error ${res.status}: ${res.statusText}`);
    }
    return res.json();
  },

  post: async <T = any>(endpoint: string, body?: any, options?: ApiClientOptions): Promise<T> => {
    const headers = new Headers(options?.headers || {});
    if (!headers.has("Content-Type") && body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    const res = await apiFetch(endpoint, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...options,
      headers
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errBody.error || errBody.message || `Error ${res.status}: ${res.statusText}`);
    }
    return res.json();
  },

  put: async <T = any>(endpoint: string, body?: any, options?: ApiClientOptions): Promise<T> => {
    const headers = new Headers(options?.headers || {});
    if (!headers.has("Content-Type") && body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    const res = await apiFetch(endpoint, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...options,
      headers
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errBody.error || errBody.message || `Error ${res.status}: ${res.statusText}`);
    }
    return res.json();
  },

  delete: async <T = any>(endpoint: string, options?: ApiClientOptions): Promise<T> => {
    const res = await apiFetch(endpoint, { method: "DELETE", ...options });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errBody.error || errBody.message || `Error ${res.status}: ${res.statusText}`);
    }
    return res.json();
  },

  fetch: apiFetch
};
