interface ApiErrorLike {
  userMessage?: string;
  message?: string;
  status?: number;
}

function isApiErrorLike(value: unknown): value is ApiErrorLike {
  if (value === null || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return 'message' in record || 'userMessage' in record || 'status' in record;
}

export function staffErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (isApiErrorLike(error)) return error.userMessage ?? error.message ?? 'Request failed.';
  return 'Request failed.';
}

export function isConflict(error: unknown): boolean {
  return isApiErrorLike(error) && error.status === 409;
}

export function isNotFound(error: unknown): boolean {
  return isApiErrorLike(error) && error.status === 404;
}
