import { API_BASE } from '@/config/constants';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type TokenProvider = () => Promise<string | null>;
type UnauthorizedHandler = () => void;

let getToken: TokenProvider = async () => null;
let onUnauthorized: UnauthorizedHandler = () => undefined;
let forceRefreshToken: TokenProvider = async () => null;

export function configureApiClient(options: {
  getToken: TokenProvider;
  forceRefreshToken?: TokenProvider;
  onUnauthorized: UnauthorizedHandler;
}): void {
  getToken = options.getToken;
  forceRefreshToken = options.forceRefreshToken ?? options.getToken;
  onUnauthorized = options.onUnauthorized;
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error || 'No fue posible completar la solicitud.';
  } catch {
    return 'No fue posible completar la solicitud.';
  }
}

async function request(path: string, init: RequestInit, token: string | null): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}

export async function apiClient<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiRaw(path, init);
  return response.json() as Promise<T>;
}

export async function apiRaw(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = await getToken();
  let response = await request(path, init, token);
  if (response.status === 401 && !retried) {
    let refreshed: string | null;
    try { refreshed = await forceRefreshToken(); }
    catch { onUnauthorized(); throw new ApiError('La sesión expiró. Vuelve a ingresar.', 401); }
    if (refreshed && refreshed !== token) {
      response = await request(path, init, refreshed);
    }
  }
  if (response.status === 401) {
    onUnauthorized();
    throw new ApiError('La sesión expiró. Vuelve a ingresar.', 401);
  }
  if (response.status === 403) {
    throw new ApiError((await parseError(response)) || 'No tienes permiso para esta acción.', 403);
  }
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  return response;
}

export async function apiBlob(path: string, init: RequestInit = {}): Promise<{ blob: Blob; mime: string; filename: string }> {
  const response = await apiRaw(path, init);
  const blob = await response.blob();
  const mime = blob.type || response.headers.get('Content-Type') || 'application/octet-stream';
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  return { blob, mime, filename: match?.[1] ?? 'evidencia' };
}
