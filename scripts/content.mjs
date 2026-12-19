#!/usr/bin/env node
// pnpm content push | pull
// Your photo entries and collections live in R2 (under content/), not in git.
// push: uploads src/content/{photos,collections} and removes files you deleted locally.
// pull: downloads them, e.g. on a new machine before `pnpm build`.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { r2FromEnv } from './lib/r2.mjs';

const root = resolve(process.env.KANAM_ROOT ?? join(import.meta.dirname, '..'));
const DIRS = ['photos', 'collections'];
const PREFIX = 'content/';
const TYPES = { yaml: 'application/yaml', md: 'text/markdown' };

const [command] = process.argv.slice(2);
if (command !== 'push' && command !== 'pull') {
  console.error('Usage: pnpm content push | pull');
  process.exit(1);
}

let r2;
try {
  r2 = r2FromEnv(process.env);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
if (!r2) {
  console.error(
    'pnpm content needs the R2_* values in .env. In local mode your content is just the files in src/content.',
  );
  process.exit(1);
}

async function localFiles() {
  const files = [];
  for (const d of DIRS) {
    const names = await readdir(join(root, 'src/content', d)).catch(() => []);
    for (const n of names) if (/\.(ya?ml|md)$/.test(n)) files.push(`${d}/${n}`);
  }
  return files;
}

// a few requests at a time: plenty fast for hundreds of small files, gentle on the API
async function each(items, fn, width = 8) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let it = queue.shift(); it !== undefined; it = queue.shift()) await fn(it);
    }),
  );
}

if (command === 'push') {
  const files = await localFiles();
  // an empty or missing src/content would otherwise wipe the copy in R2
  if (!files.some(f => f.startsWith('photos/'))) {
    console.error('src/content/photos is empty, so nothing was pushed. Run `pnpm content pull` first?');
    process.exit(1);
  }
  await each(files, async f => {
    const ext = f.split('.').pop();
    await r2.request(PREFIX + f, {
      method: 'PUT',
      body: await readFile(join(root, 'src/content', f)),
      headers: { 'Content-Type': `${TYPES[ext] ?? 'text/plain'}; charset=utf-8`, 'Cache-Control': 'no-store' },
    });
  });
  const keep = new Set(files.map(f => PREFIX + f));
  const stale = (await r2.list(PREFIX)).filter(k => !keep.has(k));
  await each(stale, k => r2.request(k, { method: 'DELETE' }));
  console.log(
    `Pushed ${files.length} files to R2 bucket ${r2.bucket}${stale.length ? `, removed ${stale.length} you deleted` : ''}.`,
  );
} else {
  const keys = (await r2.list(PREFIX)).filter(k => DIRS.some(d => k.startsWith(`${PREFIX}${d}/`)));
  if (!keys.length) {
    console.error(`No content in R2 bucket ${r2.bucket} yet. Add photos, then run \`pnpm content push\`.`);
    process.exit(1);
  }
  await each(keys, async k => {
    const file = join(root, 'src/content', k.slice(PREFIX.length));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await (await r2.request(k)).arrayBuffer()));
  });
  const remote = new Set(keys.map(k => k.slice(PREFIX.length)));
  const extra = (await localFiles()).filter(f => !remote.has(f));
  console.log(`Pulled ${keys.length} files from R2 bucket ${r2.bucket}.`);
  if (extra.length) console.log(`Not in R2 (kept, push to upload): ${extra.join(', ')}`);
}
