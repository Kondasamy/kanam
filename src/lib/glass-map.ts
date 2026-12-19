// The optics of a liquid-glass control, as two RGBA textures an SVG filter can use.
// The glass is a rounded rectangle whose edge is a convex squircle bezel: light passing through the bezel
// refracts (Snell's law, n = 1.5) and samples the backdrop further in, while the flat centre stays clear.
// See https://kube.io/blog/liquid-glass-css-svg for the derivation.

export const MAX_SHIFT = 14; // px; the displacement map's scale is twice this

export interface GlassMaps {
  /** Width and height in texture pixels (CSS size × res). */
  width: number;
  height: number;
  /** R = horizontal, G = vertical displacement, 128 = none, for feDisplacementMap with scale 2 × MAX_SHIFT. */
  map: Uint8ClampedArray<ArrayBuffer>;
  /** Specular highlight along the bezel, lit from the upper left; screen-blend it over the bent backdrop. */
  shine: Uint8ClampedArray<ArrayBuffer>;
}

export function glassMaps(w: number, h: number, r: number, bezel = 10, res = 2): GlassMaps {
  const W = Math.round(w * res);
  const H = Math.round(h * res);
  const map = new Uint8ClampedArray(W * H * 4);
  const shine = new Uint8ClampedArray(W * H * 4);
  const thickness = 6;
  const n = 1.5;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4;
      map[k] = 128;
      map[k + 1] = 128;
      map[k + 3] = 255;
      shine[k] = 255;
      shine[k + 1] = 252;
      shine[k + 2] = 246;
      const x = (i + 0.5) / res;
      const y = (j + 0.5) / res;
      // inward normal from the nearest point of the rounded rectangle's edge
      const vx = Math.min(Math.max(x, r), w - r) - x;
      const vy = Math.min(Math.max(y, r), h - r) - y;
      const len = Math.hypot(vx, vy);
      const d = r - len; // distance in from the outer edge
      if (d < 0 || d >= bezel || len === 0) continue;
      const nx = vx / len;
      const ny = vy / len;
      const u = 1 - d / bezel;
      const f = (1 - u ** 4) ** 0.25; // squircle height profile
      const incidence = Math.atan2(u ** 3, f ** 3); // its slope, as an angle
      const refracted = Math.asin(Math.sin(incidence) / n);
      const shift = Math.min(MAX_SHIFT, (thickness + bezel * f) * Math.tan(incidence - refracted));
      map[k] = 255 * (0.5 + (nx * shift) / (2 * MAX_SHIFT));
      map[k + 1] = 255 * (0.5 + (ny * shift) / (2 * MAX_SHIFT));
      // the inward normal points down and right on the top-left rim: that side catches the light, the opposite the bounce
      const light = nx * 0.6 + ny * 0.8;
      const key = Math.max(0, light) ** 3;
      const bounce = Math.max(0, -light) ** 4;
      shine[k + 3] = 255 * Math.exp(-d / 1.15) * (0.09 + 0.78 * key + 0.34 * bounce);
    }
  }
  return { width: W, height: H, map, shine };
}
