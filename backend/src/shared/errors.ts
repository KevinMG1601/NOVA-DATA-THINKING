export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function ensure(condition: unknown, message: string, status = 400, code = 'BAD_REQUEST'): asserts condition {
  if (!condition) throw new AppError(message, status, code);
}
