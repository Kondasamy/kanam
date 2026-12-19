import { type CollectionEntry, getCollection } from 'astro:content';

export type Photo = CollectionEntry<'photos'>['data'];

export const srcset = (p: Photo, format: 'avif' | 'webp') =>
  p.widths.map(w => `${p.base}/${w}.${format} ${w}w`).join(', ');

/** A mid-size WebP for the plain `src`: what non-srcset clients, crawlers and social previews get. */
export const fallbackSrc = (p: Photo) => `${p.base}/${p.widths.find(w => w >= 1024) ?? p.widths.at(-1)}.webp`;

export const largestSrc = (p: Photo) => `${p.base}/${p.widths.at(-1)}.webp`;

export const largestWidth = (p: Photo) => p.widths.at(-1)!;

export const largestHeight = (p: Photo) => Math.round((p.height * largestWidth(p)) / p.width);

export const label = (p: Photo) => p.title || 'Untitled';

export const altText = (p: Photo) => p.alt || p.title || 'Photograph';

export const isPortrait = (p: Photo) => p.height > p.width;

export function exifLine(p: Photo) {
  const e = p.exif;
  return [e.lens, e.aperture ? `f/${e.aperture}` : null, e.shutter, e.iso ? `ISO ${e.iso}` : null]
    .filter(Boolean)
    .join(' · ');
}

export const exifCaption = (p: Photo) =>
  [p.exif.camera, exifLine(p), formatDate(p.exif.takenAt)].filter(Boolean).join(' · ');

export function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// Letters and marks of any script survive, so a Tamil tag gets a Tamil URL.
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

/** Best first by `rank`; unranked photos follow, newest first, and photos with no known date go last. */
export async function allPhotos() {
  const photos = (await getCollection('photos')).map(e => e.data);
  if (!photos.length) throw new Error('No photographs yet. Add some with `pnpm photos <folder>` (see README).');
  return photos.sort(
    (a, b) =>
      (a.rank ?? Number.POSITIVE_INFINITY) - (b.rank ?? Number.POSITIVE_INFINITY) ||
      (b.exif.takenAt ?? '').localeCompare(a.exif.takenAt ?? ''),
  );
}

export async function allAlbums() {
  return (await getCollection('collections')).sort((a, b) => a.data.order - b.data.order);
}

export async function featuredPhotos() {
  const photos = await allPhotos();
  const featured = photos.filter(p => p.featured).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  return featured.length ? featured : photos.slice(0, 6);
}

export async function allTags() {
  const counts = new Map<string, number>();
  for (const p of await allPhotos()) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  const tags = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count, slug: slug(name) }));
  // Tags become URLs, so stop the build on one that would collide with another or with the "All" page.
  const bySlug = new Map<string, string>();
  for (const t of tags) {
    if (!t.slug)
      throw new Error(`Tag "${t.name}" has no letters or numbers to make a URL from. Rename it in src/content/photos.`);
    const clash = t.slug === 'all' ? 'the All page' : bySlug.get(t.slug);
    if (clash) throw new Error(`Tag "${t.name}" has the same URL as ${clash}. Rename it in src/content/photos.`);
    bySlug.set(t.slug, `tag "${t.name}"`);
  }
  return tags;
}

/** The serialisable shape the Explore page renders and its JSON pages carry. */
/** CSS custom properties that crop a photo around its subject (see .ph-img[data-focus] in global.css). */
export const focusStyle = (focus: Photo['focus'] | null) => (focus ? `;--fx:${focus.x * 100}%;--fy:${focus.y * 100}%` : '');

export function toItem(p: Photo) {
  return {
    id: p.id,
    title: label(p),
    alt: altText(p),
    tags: p.tags,
    width: p.width,
    height: p.height,
    avif: srcset(p, 'avif'),
    webp: srcset(p, 'webp'),
    src: fallbackSrc(p),
    full: largestSrc(p),
    fullWidth: largestWidth(p),
    fullHeight: largestHeight(p),
    blur: p.blur,
    exif: exifLine(p),
    camera: p.exif.camera ?? '',
    date: formatDate(p.exif.takenAt) ?? '',
    location: p.location,
    focus: p.focus ?? null,
  };
}

export type Item = ReturnType<typeof toItem>;

export const PAGE_SIZE = 30;
