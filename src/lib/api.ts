let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
  if (token) {
    sessionStorage.setItem('smartattend_outr_token', token);
  } else {
    sessionStorage.removeItem('smartattend_outr_token');
  }
}

export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  const saved = sessionStorage.getItem('smartattend_outr_token');
  if (saved) memoryToken = saved;
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  reasonCode?: string;
  data?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    reasonCode?: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.reasonCode = reasonCode;
    this.data = data;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw new ApiError(
      String(json.error || `Request failed with status ${res.status}`),
      res.status,
      typeof json.reasonCode === 'string' ? json.reasonCode : undefined,
      json
    );
  }

  return json as T;
}
