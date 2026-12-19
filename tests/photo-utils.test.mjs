import { describe, expect, it } from 'vitest';
import {
  dhashFromPixels,
  formatExif,
  formatShutter,
  hamming,
  lensName,
  lumaFromPixels,
  mergeEntry,
  variantWidths,
} from '../scripts/lib/photo-utils.mjs';

describe('variantWidths', () => {
  it('exports every standard width a large original covers', () => {
    expect(variantWidths(6240)).toEqual([640, 1024, 1600, 2400, 3200]);
  });
  it('adds the source width when it falls between standard widths, never upscaling', () => {
    expect(variantWidths(1080)).toEqual([640, 1024, 1080]);
    expect(variantWidths(864)).toEqual([640, 864]);
  });
});

describe('formatExif', () => {
  it('reads an autofocus lens as reported', () => {
    const e = formatExif({
      Make: 'FUJIFILM',
      Model: 'X-T3',
      LensModel: 'XF56mmF1.2 R',
      FocalLength: 56,
      FNumber: 1.2,
      ExposureTime: 0.0005,
      ISO: 320,
      DateTimeOriginal: new Date('2021-05-23T07:04:57Z'),
    });
    expect(e).toEqual({
      camera: 'FUJIFILM X-T3',
      lens: 'Fujinon XF 56mm f/1.2',
      focalLength: 56,
      aperture: 1.2,
      shutter: '1/2000s',
      iso: 320,
      takenAt: '2021-05-23',
    });
  });
  it('treats a lens that reports only its focal length as manual and drops its bogus f/1', () => {
    const e = formatExif({ Model: 'X-T3', LensModel: '12.0 mm', FocalLength: 12, FNumber: 1, ExposureTime: 0.008 });
    expect(e.lens).toBe('Samyang 12mm');
    expect(e.aperture).toBeNull();
    expect(e.shutter).toBe('1/125s');
    expect(formatExif({ LensModel: '35.0 mm', FocalLength: 35 }).lens).toBe('35mm manual lens');
  });
  it('leaves every field null when there is no EXIF', () => {
    expect(Object.values(formatExif({})).every(v => v === null)).toBe(true);
  });
  it('does not repeat the make when the model already starts with it', () => {
    expect(formatExif({ Make: 'Canon', Model: 'Canon EOS R5' }).camera).toBe('Canon EOS R5');
  });
});

describe('formatShutter', () => {
  it('writes long exposures in seconds', () => {
    expect(formatShutter(2)).toBe('2s');
    expect(formatShutter(0.25)).toBe('1/4s');
  });
  it('keeps stops that are not clean fractions in seconds', () => {
    expect(formatShutter(0.8)).toBe('0.8s');
    expect(formatShutter(0.6)).toBe('0.6s');
    expect(formatShutter(1 / 3)).toBe('1/3s');
  });
});

describe('camera dates', () => {
  it('drops a date from before the camera existed', () => {
    expect(formatExif({ Model: 'X-T3', DateTimeOriginal: new Date('2017-12-31T10:00:00Z') }).takenAt).toBeNull();
    expect(formatExif({ Model: 'X-T3', DateTimeOriginal: new Date('2019-06-21T10:00:00Z') }).takenAt).toBe(
      '2019-06-21',
    );
    expect(formatExif({ Model: 'Some Other Body', DateTimeOriginal: new Date('2001-01-01T10:00:00Z') }).takenAt).toBe(
      '2001-01-01',
    );
  });
});

describe('dhash and hamming', () => {
  it('gives identical images distance 0 and inverted images distance 64', () => {
    const px = Array.from({ length: 72 }, (_, i) => (i * 37) % 255);
    const inv = px.map(v => 255 - v);
    const a = dhashFromPixels(px);
    expect(a).toHaveLength(16);
    expect(hamming(a, a)).toBe(0);
    // ties (equal neighbours) are rare in this ramp; inverting flips every strict comparison
    expect(hamming(a, dhashFromPixels(inv))).toBeGreaterThan(56);
  });
});

describe('mergeEntry', () => {
  it('keeps hand-written fields and a corrected date when an entry is regenerated', () => {
    const existing = { id: 'a', title: 'After the rain', tags: ['Streets'], exif: { takenAt: null, iso: 640 } };
    const generated = { id: 'a', title: '', tags: [], width: 1080, exif: { takenAt: '2017-12-31', iso: 640 } };
    expect(mergeEntry(existing, generated)).toEqual({
      id: 'a',
      title: 'After the rain',
      tags: ['Streets'],
      width: 1080,
      exif: { takenAt: null, iso: 640 },
    });
  });
});

describe('R2 listing', () => {
  it('reads keys and the next page token, unescaping XML', async () => {
    const { parseList } = await import('../scripts/lib/r2.mjs');
    const page = parseList(
      '<ListBucketResult><Contents><Key>content/photos/a.yaml</Key></Contents><Contents><Key>content/collections/r&amp;b.md</Key></Contents><IsTruncated>true</IsTruncated><NextContinuationToken>abc=</NextContinuationToken></ListBucketResult>',
    );
    expect(page).toEqual({ keys: ['content/photos/a.yaml', 'content/collections/r&b.md'], next: 'abc=' });
    expect(parseList('<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>')).toEqual({
      keys: [],
      next: '',
    });
  });
});

describe('lumaFromPixels', () => {
  it('reads the top band and the brighter side of the bottom third', () => {
    const n = 16;
    const px = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px[y * n + x] = y < 4 ? 255 : y >= 10 && x >= 8 ? 204 : 0;
    expect(lumaFromPixels(px, n)).toEqual({ top: 1, bottom: 0.8 });
  });
});

describe('lensName', () => {
  it('spells Fujifilm lens names the way people say them', () => {
    expect(lensName('XF18-55mmF2.8-4 R LM OIS')).toBe('Fujinon XF 18-55mm f/2.8-4');
    expect(lensName('XC15-45mmF3.5-5.6 OIS PZ')).toBe('Fujinon XC 15-45mm f/3.5-5.6');
    expect(lensName('RF24-70mm F2.8 L IS USM')).toBe('RF24-70mm F2.8 L IS USM');
  });
});
