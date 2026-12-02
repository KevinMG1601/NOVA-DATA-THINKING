import { ApiError } from '@/services/apiClient';

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/** Reintentar solo fallos de red o HTTP 5xx (no 4xx de validación/auth). */
export function isRetriableUploadError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status >= 500 && error.status <= 599;
  }
  if (error instanceof TypeError) return true; // fetch network failure
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return msg.includes('network') || msg.includes('failed to fetch') || msg.includes('timeout');
  }
  return false;
}

export function retryDelayMs(attempt: number, baseDelayMs = 400): number {
  const exp = baseDelayMs * 2 ** Math.max(0, attempt - 1);
  return Math.min(exp, 4000);
}

export async function withUploadRetry<T>(
  task: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !isRetriableUploadError(error)) throw error;
      await sleep(retryDelayMs(attempt, baseDelayMs));
    }
  }
  throw lastError;
}
