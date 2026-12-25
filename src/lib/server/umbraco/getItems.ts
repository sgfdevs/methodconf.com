import { publicCmsRead } from '#lib/server/umbraco/client.ts';
import { rewriteContentMedia } from '#lib/server/umbraco/publicMedia.ts';
import type { paths } from '#lib/umbraco/deliveryApiSchema.d.ts';
import type {
    UmbracoClientOptions,
    UmbracoContentCollection,
} from '#lib/server/umbraco/types.ts';
import { normalizeUmbracoContentCollection } from '#lib/server/umbraco/types.ts';

type Query = NonNullable<
    paths['/umbraco/delivery/api/v2/content']['get']['parameters']['query']
>;

const getItems = publicCmsRead((client, query: Query) =>
    client.GET('/umbraco/delivery/api/v2/content', { params: { query } }),
);

export async function getItemsOrDefault({
    requestOptions,
    ...query
}: Query & UmbracoClientOptions): Promise<UmbracoContentCollection> {
    const data = await getItems(query, requestOptions);
    if (!data) return { total: 0, items: [] };

    return normalizeUmbracoContentCollection(rewriteContentMedia(data));
}
