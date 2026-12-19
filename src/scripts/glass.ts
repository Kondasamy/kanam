// Real refraction for .glass controls: each size of control gets an SVG filter built from its own displacement
// and highlight maps (src/lib/glass-map.ts), used as its backdrop filter. Only Chromium renders url() backdrop
// filters, and only desktop-class pointers get them, so scrolling on phones never pays for it; everyone else
// keeps the CSS glass in global.css.
import { glassMaps, MAX_SHIFT } from '../lib/glass-map';
import { finePointer, onLeave } from './motion';

const SVG = 'http://www.w3.org/2000/svg';
const enabled =
  finePointer.matches &&
  /Chrome\/|Chromium\//.test(navigator.userAgent) &&
  CSS.supports('backdrop-filter', 'url(#a)') &&
  !matchMedia('(prefers-reduced-transparency: reduce)').matches;

let defs: SVGDefsElement | null = null;
const filters = new Map<string, string>();
let observer: ResizeObserver | null = null;

function png(width: number, height: number, data: Uint8ClampedArray<ArrayBuffer>) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  c.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0);
  return c.toDataURL();
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent.append(node);
  return node;
}

/** The id of a filter for a w × h control with corner radius r, built on first use. */
function filterFor(w: number, h: number, r: number) {
  // a view-transition navigation swaps the body, and the filters with it
  if (!defs?.isConnected) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
    defs = el('defs', {}, svg);
    document.body.append(svg);
    filters.clear();
  }
  const key = `${w}x${h}r${r}`;
  const known = filters.get(key);
  if (known) return known;
  const id = `glass-${filters.size}`;
  const m = glassMaps(w, h, r, Math.min(18, h * 0.34));
  const box = { x: 0, y: 0, width: w, height: h };
  const f = el(
    'filter',
    {
      id,
      ...box,
      filterUnits: 'userSpaceOnUse',
      primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    },
    defs,
  );
  el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 1.2, edgeMode: 'duplicate', result: 'soft' }, f);
  el('feColorMatrix', { in: 'soft', type: 'saturate', values: 1.25, result: 'photo' }, f);
  el('feImage', { href: png(m.width, m.height, m.map), ...box, preserveAspectRatio: 'none', result: 'map' }, f);
  // red, green and blue bend by slightly different amounts: the faint colour fringe of real glass
  const channels = ['1 0 0 0 0', '0 1 0 0 0', '0 0 1 0 0'];
  [0.96, 1, 1.04].forEach((k, i) => {
    el(
      'feDisplacementMap',
      {
        in: 'photo',
        in2: 'map',
        scale: 2 * MAX_SHIFT * k,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: `d${i}`,
      },
      f,
    );
    const rows = ['0 0 0 0 0', '0 0 0 0 0', '0 0 0 0 0', '0 0 0 1 0'];
    rows[i] = channels[i]!;
    el('feColorMatrix', { in: `d${i}`, type: 'matrix', values: rows.join(' '), result: `c${i}` }, f);
  });
  el('feBlend', { in: 'c0', in2: 'c1', mode: 'screen', result: 'rg' }, f);
  el('feBlend', { in: 'rg', in2: 'c2', mode: 'screen', result: 'lens' }, f);
  el('feImage', { href: png(m.width, m.height, m.shine), ...box, preserveAspectRatio: 'none', result: 'shine' }, f);
  el('feBlend', { in: 'lens', in2: 'shine', mode: 'screen' }, f);
  filters.set(key, id);
  return id;
}

function refract(node: Element) {
  const target = node as HTMLElement;
  const w = Math.round(target.offsetWidth);
  const h = Math.round(target.offsetHeight);
  if (!w || !h) return;
  const r = Math.min(Number.parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, w / 2, h / 2);
  target.style.setProperty('--glass-filter', `url(#${filterFor(w, h, Math.round(r))})`);
}

/** Give a glass element real refraction, now and whenever its size changes. Safe to call where it is unsupported. */
export function glass(node: Element) {
  if (!enabled) return;
  observer ??= new ResizeObserver(entries => {
    for (const e of entries) refract(e.target);
  });
  observer.observe(node);
}

export function initGlass() {
  if (!enabled) return;
  document.documentElement.dataset.refraction = '';
  document.addEventListener('astro:page-load', () => {
    for (const node of document.querySelectorAll('.glass')) glass(node);
    onLeave(() => {
      observer?.disconnect();
      observer = null;
    });
  });
}
