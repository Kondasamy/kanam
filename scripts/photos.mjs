#!/usr/bin/env node
// pnpm photos [folder] [--force]
// Turns a folder of JPEGs into responsive AVIF/WebP variants plus one YAML entry per photo in src/content/photos/.
// With R2_* set in .env the variants go to your R2 bucket; without them they go to public/photos/ and ship with the site.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import exifr from 'exifr';
import sharp from 'sharp';
import YAML from 'yaml';
import {
  DUPLICATE_DISTANCE,
  dhashFromPixels,
  formatExif,
  hamming,
  LUMA_GRID,
  lumaFromPixels,
  MIN_LONG_EDGE,
  mergeEntry,
  variantKey,
  variantWidths,
} from './lib/photo-utils.mjs';
import { r2FromEnv } from './lib/r2.mjs';

// KANAM_ROOT lets the tests run the script against a scratch copy of the site.
const root = resolve(process.env.KANAM_ROOT ?? join(import.meta.dirname, '..'));
const contentDir = join(root, 'src/content/photos');
const publicDir = join(root, 'public');
const args = process.argv.slice(2);
const force = args.includes('--force');
const inputDir = resolve(args.find(a => !a.startsWith('--')) ?? 'photos-inbox');

const env = process.env;
let r2;
try {
  r2 = r2FromEnv(env);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

async function put(key, body, type) {
  if (!r2) {
    const file = join(publicDir, key);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, body);
    return;
  }
  await r2.request(key, {
    method: 'PUT',
    body,
    headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

async function dhash(buf) {
  const px = await sharp(buf).rotate().grayscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  return dhashFromPixels(px);
}

async function loadEntries() {
  await mkdir(contentDir, { recursive: true });
  const entries = new Map();
  for (const f of await readdir(contentDir)) {
    if (!f.endsWith('.yaml')) continue;
    const data = YAML.parse(await readFile(join(contentDir, f), 'utf8'));
    if (data?.id) entries.set(data.id, data);
  }
  return entries;
}

async function processPhoto(file, entries, seen, claimed) {
  const buf = await readFile(file);
  const id = createHash('sha1').update(buf).digest('hex').slice(0, 12);
  // byte-identical files share an id; claim it before any await so two workers never write the same photo
  if (claimed.has(id)) return { file, status: `skipped: same file as ${id}` };
  claimed.add(id);
  const base = r2 ? `${r2.publicUrl}/photos/${id}` : `/photos/${id}`;
  const existing = entries.get(id);
  // a photo whose variants live somewhere else (local → R2, or a new R2 domain) is uploaded again
  if (existing && !force && existing.base === base) return { file, status: 'unchanged' };

  const img = sharp(buf).rotate();
  const meta = await img.metadata();
  // .rotate() applies EXIF orientation, so swap the stored dimensions for rotated photos
  const turned = (meta.orientation ?? 1) >= 5;
  const width = turned ? meta.height : meta.width;
  const height = turned ? meta.width : meta.height;
  if (Math.max(width, height) < MIN_LONG_EDGE) return { file, status: `skipped: ${width}x${height} is too small` };

  const hash = await dhash(buf);
  for (const [otherId, h] of seen) {
    if (otherId !== id && hamming(h, hash) <= DUPLICATE_DISTANCE)
      return { file, status: `skipped: duplicate of ${otherId}` };
  }
  seen.set(id, hash);

  const widths = variantWidths(width);
  for (const w of widths) {
    const resized = img.clone().resize({ width: w });
    await put(
      variantKey(id, w, 'avif'),
      await resized.clone().avif({ quality: 52, effort: 4 }).toBuffer(),
      'image/avif',
    );
    await put(variantKey(id, w, 'webp'), await resized.clone().webp({ quality: 80 }).toBuffer(), 'image/webp');
  }
  const blur = await img.clone().resize({ width: 24 }).webp({ quality: 40 }).toBuffer();

  const lumaPx = await img.clone().grayscale().resize(LUMA_GRID, LUMA_GRID, { fit: 'fill' }).raw().toBuffer();

  const raw = await exifr.parse(buf).catch(() => ({}));
  const generated = {
    id,
    source: basename(file),
    title: '',
    alt: '',
    tags: [],
    location: '',
    featured: false,
    base,
    width,
    height,
    widths,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
    dhash: hash,
    luma: lumaFromPixels(lumaPx),
    exif: formatExif(raw ?? {}),
  };
  const entry = mergeEntry(existing, generated);
  await writeFile(join(contentDir, `${id}.yaml`), YAML.stringify(entry, { lineWidth: 0 }));
  return { file, status: existing ? 'regenerated' : 'added', id };
}

async function main() {
  let names;
  try {
    names = await readdir(inputDir);
  } catch (err) {
    console.error(
      `Cannot read ${inputDir} (${err.code}). Put JPEGs there, or pass a folder: pnpm photos ~/Pictures/portfolio`,
    );
    process.exitCode = 1;
    return;
  }
  const files = names
    .filter(f => ['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.webp'].includes(extname(f).toLowerCase()))
    // social-media exports are cropped, recompressed copies of photos you should add from the original
    .filter(f => !/_instagram$/i.test(basename(f, extname(f))))
    .sort()
    .map(f => join(inputDir, f));
  if (!files.length) {
    console.log(`No photos found in ${inputDir}. Put JPEGs there, or pass a folder: pnpm photos ~/Pictures/portfolio`);
    return;
  }
  console.log(`${files.length} photos → ${r2 ? `R2 bucket ${r2.bucket}` : 'public/photos (local mode)'}`);

  const entries = await loadEntries();
  const seen = new Map([...entries.values()].filter(e => e.dhash).map(e => [e.id, e.dhash]));
  const claimed = new Set();
  // shortcut: duplicates are checked in file order, so with parallel workers two near-identical new photos can both slip in; run again to catch them.
  const queue = [...files];
  const results = [];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      try {
        const r = await processPhoto(f, entries, seen, claimed);
        results.push(r);
        console.log(`  ${r.status.padEnd(12)} ${basename(f)}${r.id ? ` → ${r.id}` : ''}`);
      } catch (err) {
        results.push({ file: f, status: 'failed' });
        console.error(`  failed       ${basename(f)}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), 6) }, worker));

  const count = s => results.filter(r => r.status.startsWith(s)).length;
  console.log(
    `\nadded ${count('added')}, regenerated ${count('regenerated')}, unchanged ${count('unchanged')}, skipped ${count('skipped')}, failed ${count('failed')}`,
  );
  if (count('added')) console.log('Next: give each new photo a title, alt text and tags in src/content/photos/*.yaml');
  if (count('failed')) process.exitCode = 1;
}

await main();
