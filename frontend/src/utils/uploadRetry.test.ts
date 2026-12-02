import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiClient';
import { isRetriableUploadError, retryDelayMs, withUploadRetry } from './uploadRetry';

describe('uploadRetry', () => {
  it('reintenta solo red y 5xx', () => {
    expect(isRetriableUploadError(new ApiError('boom', 503))).toBe(true);
    expect(isRetriableUploadError(new ApiError('no', 400))).toBe(false);
    expect(isRetriableUploadError(new ApiError('auth', 401))).toBe(false);
    expect(isRetriableUploadError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isRetriableUploadError(new Error('archivo inválido'))).toBe(false);
  });

  it('backoff exponencial acotado', () => {
    expect(retryDelayMs(1, 400)).toBe(400);
    expect(retryDelayMs(2, 400)).toBe(800);
    expect(retryDelayMs(3, 400)).toBe(1600);
    expect(retryDelayMs(10, 400)).toBe(4000);
  });

  it('reintenta 5xx y luego resuelve', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const task = vi.fn()
      .mockRejectedValueOnce(new ApiError('tmp', 502))
      .mockResolvedValueOnce('ok-id');
    await expect(withUploadRetry(task, { sleep, maxAttempts: 3, baseDelayMs: 10 })).resolves.toBe('ok-id');
    expect(task).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('no reintenta 4xx', async () => {
    const sleep = vi.fn();
    const task = vi.fn().mockRejectedValue(new ApiError('bad', 413));
    await expect(withUploadRetry(task, { sleep, maxAttempts: 3 })).rejects.toThrow('bad');
    expect(task).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});
