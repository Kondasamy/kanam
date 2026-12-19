// Pure helpers for scripts/photos.mjs, kept free of sharp and the filesystem so they are easy to test.

export const WIDTHS = [640, 1024, 1600, 2400, 3200];
export const MIN_LONG_EDGE = 1000;

/** Widths to export for a source `width` px wide: every standard width it covers, plus its own width when smaller than the largest. */
export function variantWidths(width) {
  const ws = WIDTHS.filter(w => w <= width);
  const top = WIDTHS[WIDTHS.length - 1];
  if (width < top && !ws.includes(width)) ws.push(width);
  return ws;
}

// A lens that does not talk to the body reports only its focal length ("12.0 mm") and a bogus f/1.
const MANUAL_LENS = /^\s*\d+(\.\d+)?\s*mm\s*$/i;

// Manual lenses are known only by the focal length the body was told. Name yours here; others read "<focal>mm manual lens".
export const MANUAL_LENSES = { 12: 'Samyang 12mm', 21: 'TTArtisan 21mm', 50: 'Auto Rikenon 55mm f/1.4' };

// Fujifilm writes lens names like "XF56mmF1.2 R"; show them as "Fujinon XF 56mm f/1.2".
const FUJI_LENS = /^(X[CF])(\d+(?:-\d+)?)mmF([\d.]+(?:-[\d.]+)?)\b.*$/;
export const lensName = lens => lens.replace(FUJI_LENS, 'Fujinon $1 $2mm f/$3');

export function isManualLens(lens) {
  return !lens || MANUAL_LENS.test(String(lens));
}

export function formatShutter(seconds) {
  if (!seconds || seconds <= 0) return null;
  const inverse = 1 / seconds;
  // Cameras pick stops like 1/125 or 0.8s; only a clean reciprocal reads as a fraction.
  if (seconds < 1 && Math.abs(inverse - Math.round(inverse)) < 0.05) return `1/${Math.round(inverse)}s`;
  return `${round(seconds)}s`;
}

// A capture date before the body was on sale means its clock was never set. Add your camera here.
export const CAMERA_RELEASED = { 'X-T3': '2018-09-06' };
const releasedOn = camera => Object.entries(CAMERA_RELEASED).find(([model]) => camera?.includes(model))?.[1];

function round(n) {
  return Number(Number(n).toFixed(1));
}

/** Turn raw exifr output into the display fields a photo entry stores. Unknown values stay null. */
export function formatExif(raw = {}) {
  const make = raw.Make ? String(raw.Make).trim() : '';
  const model = raw.Model ? String(raw.Model).trim() : '';
  const camera = model
    ? make && !model.toUpperCase().startsWith(make.toUpperCase())
      ? `${make} ${model}`
      : model
    : null;
  const manual = isManualLens(raw.LensModel);
  const focal = raw.FocalLength ? round(raw.FocalLength) : null;
  const lens = manual
    ? focal
      ? (MANUAL_LENSES[focal] ?? `${focal}mm manual lens`)
      : null
    : lensName(String(raw.LensModel).trim());
  const date = raw.DateTimeOriginal ?? raw.CreateDate ?? null;
  const iso = date instanceof Date && !Number.isNaN(date.valueOf()) ? date.toISOString().slice(0, 10) : null;
  const takenAt = iso && iso >= (releasedOn(camera) ?? '') ? iso : null;
  return {
    camera,
    lens,
    focalLength: focal,
    aperture: manual || !raw.FNumber ? null : round(raw.FNumber),
    shutter: formatShutter(raw.ExposureTime),
    iso: raw.ISO ? Number(raw.ISO) : null,
    takenAt,
  };
}

export const LUMA_GRID = 16;

/**
 * Brightness (0–1) of the bands where the home page sets type over a photo, from a LUMA_GRID² grayscale buffer:
 * `top` under the nav, `bottom` the brighter half of the lower third under the wordmark and captions.
 */
export function lumaFromPixels(px, n = LUMA_GRID) {
  const mean = (y0, y1, x0, x1) => {
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += px[y * n + x];
    return sum / ((y1 - y0) * (x1 - x0) * 255);
  };
  const band = Math.ceil(n / 4);
  const half = n / 2;
  const top = mean(0, band, 0, n);
  const bottom = Math.max(mean(n - Math.ceil(n / 3), n, 0, half), mean(n - Math.ceil(n / 3), n, half, n));
  return { top: round2(top), bottom: round2(bottom) };
}

const round2 = n => Math.round(n * 100) / 100;

/** Hamming distance between two hex hashes of equal length. */
export function hamming(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = Number.parseInt(a[i], 16) ^ Number.parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

/** dHash from a 9x8 grayscale pixel buffer (row-major): 64 bits as 16 hex chars. */
export function dhashFromPixels(px) {
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export const DUPLICATE_DISTANCE = 6;

export const EDITABLE_FIELDS = ['title', 'alt', 'tags', 'location', 'featured', 'order', 'rank', 'focus'];

/** A regenerated entry keeps whatever the person wrote by hand. `exif.takenAt` is editable too, for wrong camera clocks. */
export function mergeEntry(existing, generated) {
  if (!existing) return generated;
  const out = { ...generated };
  for (const k of EDITABLE_FIELDS) if (existing[k] !== undefined) out[k] = existing[k];
  if (existing.exif?.takenAt !== undefined) out.exif = { ...generated.exif, takenAt: existing.exif.takenAt };
  return out;
}

export function variantKey(id, width, format) {
  return `photos/${id}/${width}.${format}`;
}
