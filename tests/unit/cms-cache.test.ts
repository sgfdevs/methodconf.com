import { afterEach, describe, expect, it, vi } from 'vitest';
import { cached } from '#lib/server/cache.ts';
import { setImmediate } from 'node:timers/promises';

describe('cached functions', () => {
    afterEach(() => vi.restoreAllMocks());

    it('shares pending work and evicts the least recently used result', async () => {
        const load = vi.fn(async (path: string) => path.toUpperCase());
        const read = cached(load, { maxEntries: 2 });
        expect(await Promise.all([read('a'), read('a')])).toEqual(['A', 'A']);
        await read('b');
        await read('a');
        await read('c');
        await read('b');
        expect(load.mock.calls.flat()).toEqual(['a', 'b', 'c', 'b']);
    });

    it('retries a failed cold request and keeps stale values through an outage', async () => {
        let now = 100;
        vi.spyOn(performance, 'now').mockImplementation(() => now);
        const load = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce('first')
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue('updated');
        const read = cached(load);
        await expect(read()).rejects.toThrow('offline');
        expect(await read()).toBe('first');
        now += 3_600_000;
        expect(await read()).toBe('first');
        await setImmediate();
        now += 3_600_000;
        expect(await read()).toBe('first');
        await setImmediate();
        expect(await read()).toBe('updated');
    });

    it('does not share reads in development', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        try {
            const load = vi.fn(async () => 1);
            const read = cached(load);
            await read();
            await read();
            expect(load).toHaveBeenCalledTimes(2);
        } finally {
            vi.unstubAllEnvs();
        }
    });
});
