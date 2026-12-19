import { glob } from 'astro/loaders';
import { defineCollection, reference } from 'astro:content';
import { z } from 'astro/zod';

// One YAML file per photo, written by `pnpm photos`. Edit title, alt, tags, location, featured and rank by hand.
const photos = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/photos' }),
  schema: z.object({
    id: z.string(),
    source: z.string().optional(),
    title: z.string().default(''),
    alt: z.string().default(''),
    tags: z.array(z.string()).default([]),
    location: z.string().default(''),
    featured: z.boolean().default(false),
    order: z.number().optional(),
    /** 1 is your best photograph; Explore lists ranked photos first. */
    rank: z.number().optional(),
    /**
     * Where the subject is (0–1 from the left and top). On portrait screens a photo that fills a tall frame is cropped
     * around this point instead of its centre, so the subject stays in view on phones.
     */
    focus: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
    base: z.string(),
    width: z.number(),
    height: z.number(),
    widths: z.array(z.number()).min(1),
    blur: z.string(),
    dhash: z.string().optional(),
    /** Brightness 0–1 under the home page's nav (top) and captions (bottom), written by `pnpm photos`. */
    luma: z.object({ top: z.number(), bottom: z.number() }).optional(),
    exif: z
      .object({
        camera: z.string().nullable().default(null),
        lens: z.string().nullable().default(null),
        focalLength: z.number().nullable().default(null),
        aperture: z.number().nullable().default(null),
        shutter: z.string().nullable().default(null),
        iso: z.number().nullable().default(null),
        // YAML reads a bare 2020-07-31 as a date, so accept both and store the day as text
        takenAt: z
          .union([z.string(), z.date()])
          .nullable()
          .default(null)
          .transform(v => (v instanceof Date ? v.toISOString().slice(0, 10) : v)),
      })
      .prefault({}),
  }),
});

// One Markdown file per collection; the body is its prologue.
const albums = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/collections' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    order: z.number().default(99),
    cover: reference('photos'),
    photos: z.array(reference('photos')).min(1),
  }),
});

export const collections = { photos, collections: albums };
