import { publicCmsRead } from '#lib/server/umbraco/client.ts';
import { rewriteContentMedia } from '#lib/server/umbraco/publicMedia.ts';
import type { paths } from '#lib/umbraco/deliveryApiSchema.d.ts';
import type {
    UmbracoClientOptions,
    UmbracoContent,
} from '#lib/server/umbraco/types.ts';
import { normalizeUmbracoContent } from '#lib/server/umbraco/types.ts';

type Params =
    paths['/umbraco/delivery/api/v2/content/item/{path}']['get']['parameters'];

const getItemByPath = publicCmsRead((client, params: Params) =>
    client.GET('/umbraco/delivery/api/v2/content/item/{path}', { params }),
);

export async function getItemByPathOrDefault(
    path: string,
    { requestOptions, ...query }: Params['query'] & UmbracoClientOptions = {},
): Promise<UmbracoContent | undefined> {
    const data = await getItemByPath({ path: { path }, query }, requestOptions);
    if (!data) return;

    return normalizeUmbracoContent(rewriteContentMedia(data));
}
