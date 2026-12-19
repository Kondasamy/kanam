// Runs `pnpm photos` end to end against a scratch site, to pin the promises a fork relies on.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import YAML from 'yaml';

const script = join(import.meta.dirname, '../scripts/photos.mjs');
const root = mkdtempSync(join(tmpdir(), 'kanam-photos-'));
const inbox = join(root, 'inbox');
const content = join(root, 'src/content/photos');
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('R2_')));
const run = (...args) =>
  execFileSync('node', [script, inbox, ...args], { env: { ...cleanEnv, KANAM_ROOT: root }, encoding: 'utf8' });

// A smooth gradient with a bright disc: real enough for dHash, quick to encode.
const picture = (w, h, cx) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g"><stop offset="0" stop-color="#123"/><stop offset="1" stop-color="#eda"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${cx}" cy="${h / 2}" r="${h / 4}" fill="#fff"/></svg>`,
    ),
  )
    .jpeg()
    .toBuffer();

beforeAll(async () => {
  mkdirSync(inbox, { recursive: true });
  mkdirSync(content, { recursive: true });
  writeFileSync(join(inbox, 'a.jpg'), await picture(1200, 800, 300));
  writeFileSync(join(inbox, 'a-same.jpg'), readFileSync(join(inbox, 'a.jpg')));
  writeFileSync(join(inbox, 'b.jpg'), await picture(1200, 800, 900));
  writeFileSync(
    join(inbox, 'a-copy.jpg'),
    await sharp(await picture(1200, 800, 300))
      .jpeg({ quality: 60 })
      .toBuffer(),
  );
  writeFileSync(join(inbox, 'tiny.jpg'), await picture(600, 400, 150));
  writeFileSync(join(inbox, 'b_instagram.jpg'), await picture(1080, 720, 800));
}, 60_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('pnpm photos', () => {
  it('adds new photos once, skipping duplicates, small images and Instagram exports', () => {
    const out = run();
    expect(out).toContain('added 2,');
    expect(out).toMatch(/skipped: duplicate of/);
    expect(out).toMatch(/skipped: same file as/);
    expect(out).toMatch(/skipped: 600x400 is too small/);
    expect(out).not.toContain('b_instagram');
    expect(readdirSync(content)).toHaveLength(2);
  }, 60_000);

  it('leaves everything alone on a second run', () => {
    const before = readdirSync(content).map(f => readFileSync(join(content, f), 'utf8'));
    expect(run()).toContain('added 0, regenerated 0, unchanged 2');
    expect(readdirSync(content).map(f => readFileSync(join(content, f), 'utf8'))).toEqual(before);
  }, 60_000);

  it('keeps hand-written titles when variants are rebuilt', () => {
    const [file] = readdirSync(content);
    const path = join(content, file);
    writeFileSync(path, YAML.stringify({ ...YAML.parse(readFileSync(path, 'utf8')), title: 'Kept' }));
    run('--force');
    expect(YAML.parse(readFileSync(path, 'utf8')).title).toBe('Kept');
  }, 60_000);

  it('uploads again a photo whose variants live somewhere else', () => {
    const [file] = readdirSync(content);
    const path = join(content, file);
    const entry = YAML.parse(readFileSync(path, 'utf8'));
    writeFileSync(path, YAML.stringify({ ...entry, base: 'https://old.example.com/photos/x' }));
    expect(run()).toContain('regenerated 1, unchanged 1');
    expect(YAML.parse(readFileSync(path, 'utf8')).base).toBe(`/photos/${entry.id}`);
  }, 60_000);

  it('fails loudly on a folder it cannot read', () => {
    const r = spawnSync('node', [script, join(root, 'nope')], {
      env: { ...cleanEnv, KANAM_ROOT: root },
      encoding: 'utf8',
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Cannot read');
  });

  it('refuses a half-configured R2 setup', () => {
    const r = spawnSync('node', [script, inbox], {
      env: { ...cleanEnv, KANAM_ROOT: root, R2_BUCKET: 'photos' },
      encoding: 'utf8',
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('R2 is half configured');
  });
});
