import createClient from 'openapi-fetch';
import type { paths as deliveryApiPaths } from '#lib/umbraco/deliveryApiSchema.d.ts';
import type { paths as defaultApiPaths } from '#lib/umbraco/defaultApiSchema.d.ts';
import { cached } from '#lib/server/cache.ts';
import { getUmbracoBaseUrl } from '#lib/server/config.ts';
import type { UmbracoClientOptions } from './types.ts';

type Api = deliveryApiPaths & defaultApiPaths;
type Client = ReturnType<typeof createClient<Api>>;
type RequestOptions = UmbracoClientOptions['requestOptions'];

function contentCachePolicy({
    status,
    headers,
}: Pick<Response, 'status' | 'headers'>) {
    if (status >= 500 || status === 408 || status === 429) return 'retry';
    if (status !== 200 || headers.has('set-cookie')) return 'discard';

    const control = headers.get('cache-control')?.toLowerCase() ?? '';
    return ['private', 'no-store', 'no-cache'].some((directive) =>
        control.includes(directive),
    )
        ? 'discard'
        : 'store';
}

export function cachedContent<Params, Data>(
    load: (
        client: Client,
        params: Params,
    ) => Promise<{ data?: Data; response: Response }>,
) {
    async function read(
        baseUrl: string,
        params: Params,
        options?: RequestOptions,
    ) {
        const timeout = AbortSignal.timeout(10_000);
        const client = createClient<Api>({
            baseUrl,
            ...options,
            signal: options?.signal
                ? AbortSignal.any([options.signal, timeout])
                : timeout,
            redirect: 'error',
        });
        const { data, response } = await load(client, params);
        return { data, status: response.status, headers: response.headers };
    }

    const cachedRead = cached(
        (baseUrl: string, params: Params) => read(baseUrl, params),
        { policy: contentCachePolicy },
    );

    return async (params: Params, options?: RequestOptions) => {
        const baseUrl = getUmbracoBaseUrl().href;
        const result = options
            ? await read(baseUrl, params, options)
            : await cachedRead(baseUrl, params);
        return structuredClone(result.data);
    };
}
