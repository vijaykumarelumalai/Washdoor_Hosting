export interface NormalizedError {
  name: string;
  message: string;
  code?: string;
  status?: number;
  stack?: string;
}

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|api[-_]?key|apikey|cookie|jwt|session)/i;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return '[MaxDepth]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : redactSensitive(entry, depth + 1);
  }
  return result;
}

export function normalizeError(error: unknown): NormalizedError {
  if (error instanceof Error) {
    const details = error as Error & { code?: unknown; status?: unknown };
    const normalized: NormalizedError = {
      name: error.name || 'Error',
      message: error.message || 'Unknown error',
    };
    if (typeof details.code === 'string') {
      normalized.code = details.code;
    }
    if (typeof details.status === 'number') {
      normalized.status = details.status;
    }
    if (typeof error.stack === 'string') {
      normalized.stack = error.stack;
    }
    return normalized;
  }

  if (isPlainObject(error)) {
    const normalized: NormalizedError = {
      name: 'Error',
      message:
        typeof error.message === 'string'
          ? error.message
          : JSON.stringify(redactSensitive(error)),
    };
    if (typeof error.code === 'string') {
      normalized.code = error.code;
    }
    if (typeof error.status === 'number') {
      normalized.status = error.status;
    }
    return normalized;
  }

  if (typeof error === 'string') {
    return { name: 'Error', message: error };
  }

  return { name: 'Error', message: error === undefined ? 'Unknown error' : String(error) };
}
