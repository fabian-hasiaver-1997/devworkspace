/**
 * Secure API Client Helper
 * Automatically injects JWT Bearer authentication header into outgoing fetch requests.
 */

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

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const updatedInit: RequestInit = {
    ...init,
    headers
  };

  return await fetch(input, updatedInit);
}
