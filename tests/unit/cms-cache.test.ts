import { afterEach, describe, expect, it, vi } from 'vitest';
import { cached } from '#lib/server/cache.ts';
import { setImmediate } from 'node:timers/promises';

describe('cached functions', () => {
    afterEach(() => vi.restoreAllMocks());

    it('shares pending work but isolates functions and refresh intervals', async () => {
        let now = 100;
        vi.spyOn(performance, 'now').mockImplementation(() => now);
        const load = vi.fn(async (path: string) => path.toUpperCase());
        const measure = vi.fn(async (path: string) => path.length);
        const read = cached(load);
        const length = cached(measure, { revalidate: 1 });
        expect(await Promise.all([read('a'), read('a'), length('a')])).toEqual([
            'A',
            'A',
            1,
        ]);
        now += 2000;
        await read('a');
        await length('a');
        expect(load).toHaveBeenCalledTimes(1);
        expect(measure).toHaveBeenCalledTimes(2);
    });

    it('evicts the least recently used entry across functions', async () => {
        const load = vi.fn(async (key: number) => key);
        const read = cached(load);
        const other = cached(async (key: number) => key);
        await read(1);
        await read(2);
        await read(1);
        for (let i = 0; i < 199; i++) await other(i);
        await read(1);
        await read(2);
        expect(load.mock.calls.flat()).toEqual([1, 2, 2]);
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
