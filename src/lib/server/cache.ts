import { LRUCache } from 'lru-cache';

type CacheOptions<T> = {
    revalidate?: number;
    maxEntries?: number;
    policy?: (value: T) => 'store' | 'discard' | 'retry';
};

export function cached<Args extends unknown[], T>(
    load: (...args: Args) => Promise<T>,
    { revalidate = 60, maxEntries = 200, policy }: CacheOptions<T> = {},
) {
    if (
        process.env['NODE_ENV'] === 'development' ||
        maxEntries === 0 ||
        revalidate === 0
    ) {
        return load;
    }

    // Rejecting a refresh tells lru-cache to evict it. Cold callers still need the value.
    class Discard {
        value: T;
        constructor(value: T) {
            this.value = value;
        }
    }

    const cache = new LRUCache<string, { value: T }, () => Promise<T>>({
        max: maxEntries,
        ttl: revalidate * 1000,
        ttlResolution: 0,
        allowStale: true,
        ignoreFetchAbort: true,
        async fetchMethod(_key, stale, { context: refresh, options }) {
            try {
                const value = await refresh();
                const action = policy?.(value) ?? 'store';
                if (action === 'store') return { value };
                if (action === 'discard' || !stale) throw new Discard(value);
            } catch (error) {
                if (!stale || error instanceof Discard) throw error;
            }

            options.ttl = 5_000;
            return stale;
        },
    });

    return async (...args: Args): Promise<T> => {
        try {
            const entry = await cache.forceFetch(JSON.stringify(args), {
                context: () => load(...args),
            });
            return entry.value;
        } catch (error) {
            if (error instanceof Discard) return error.value;
            throw error;
        }
    };
}
