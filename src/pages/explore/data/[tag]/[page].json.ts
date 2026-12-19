import type { APIRoute, GetStaticPaths } from 'astro';
import { allPhotos, allTags, PAGE_SIZE, toItem } from '../../../../lib/photos';

// Static JSON pages of photos past the first PAGE_SIZE, which Explore appends as the visitor scrolls.
export const getStaticPaths = (async () => {
  const photos = await allPhotos();
  const groups = [{ slug: 'all', list: photos }];
  for (const t of await allTags()) groups.push({ slug: t.slug, list: photos.filter(p => p.tags.includes(t.name)) });
  return groups.flatMap(({ slug, list }) => {
    const pages = Math.ceil(list.length / PAGE_SIZE);
    return Array.from({ length: Math.max(0, pages - 1) }, (_, k) => {
      const page = k + 2;
      return {
        params: { tag: slug, page: String(page) },
        props: {
          start: (page - 1) * PAGE_SIZE,
          items: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toItem),
          next: page < pages ? `/explore/data/${slug}/${page + 1}.json` : null,
        },
      };
    });
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => Response.json(props);
