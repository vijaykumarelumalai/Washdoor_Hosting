export function apiObject<T>(value: unknown): T {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Unexpected API response shape.');
  }
  return value as T;
}

export function apiArray<T>(value: unknown): T[] {
  if (!Array.isArray(value)) {
    throw new Error('Unexpected API list response shape.');
  }
  return value as T[];
}
