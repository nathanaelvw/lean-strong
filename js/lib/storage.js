/**
 * localStorage wrapper that never throws (private mode, quota, disabled storage).
 * Used for per-device conveniences and the runner's unsent-set queue.
 */
export function createStorage(backend = globalThis.localStorage) {
    return {
        get(key, fallback = null) {
            try {
                const raw = backend?.getItem(key);
                return raw === null || raw === undefined ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        },
        set(key, value) {
            try {
                backend?.setItem(key, JSON.stringify(value));
                return true;
            } catch {
                return false;
            }
        },
        remove(key) {
            try {
                backend?.removeItem(key);
            } catch {
                /* ignore */
            }
        },
    };
}

export const storage = createStorage();
