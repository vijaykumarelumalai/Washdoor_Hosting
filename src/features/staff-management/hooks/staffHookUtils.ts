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

export interface SharedListCache<T> {
  get: () => T[] | null;
  subscribe: (listener: (items: T[]) => void) => () => void;
  set: (items: T[]) => void;
  clear: () => void;
  load: (fetcher: () => Promise<T[]>, force?: boolean) => Promise<T[]>;
}

/** Module-scoped shared list cache with subscriber notifications and in-flight request coalescing. */
export function createSharedListCache<T>(): SharedListCache<T> {
  let items: T[] | null = null;
  let inFlight: Promise<T[]> | null = null;
  const listeners = new Set<(next: T[]) => void>();

  return {
    get: () => items,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next) => {
      items = next;
      listeners.forEach((listener) => listener(next));
    },
    clear: () => {
      items = null;
      inFlight = null;
    },
    load: async (fetcher, force = false) => {
      if (force || !inFlight) {
        const tracked = fetcher()
          .then((next) => {
            items = next;
            listeners.forEach((listener) => listener(next));
            return next;
          })
          .finally(() => {
            if (inFlight === tracked) inFlight = null;
          });
        inFlight = tracked;
        return tracked;
      }
      return inFlight;
    },
  };
}
