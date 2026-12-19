// Site-wide motion: smooth scroll, the custom cursor, magnetic links and scroll reveals.
// Everything here backs off when the visitor asks for reduced motion, and the cursor only appears on a fine pointer.
import Lenis from 'lenis';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

let lenis: Lenis | null = null;
let pageCleanups: Array<() => void> = [];

export const reducedMotion = () => reduce.matches;

/** Run a cleanup when the visitor leaves the current page (view-transition navigation). */
export function onLeave(fn: () => void) {
  pageCleanups.push(fn);
}

type Gsap = typeof import('gsap').gsap;
type ST = typeof import('gsap/ScrollTrigger').ScrollTrigger;
let gsapReady: Promise<{ gsap: Gsap; ScrollTrigger: ST }> | null = null;

/** GSAP and ScrollTrigger load on demand, after first paint, so they never compete with the hero photo. */
export function loadGsap() {
  gsapReady ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
    gsap.registerPlugin(ScrollTrigger);
    lenis?.on('scroll', ScrollTrigger.update);
    return { gsap, ScrollTrigger };
  });
  return gsapReady;
}

function startLenis() {
  if (lenis || reduce.matches) return;
  lenis = new Lenis({ autoRaf: true, lerp: 0.1 });
  if (gsapReady) gsapReady.then(({ ScrollTrigger }) => lenis?.on('scroll', ScrollTrigger.update));
}

function stopLenis() {
  lenis?.destroy();
  lenis = null;
}

function initCursor() {
  const el = document.querySelector<HTMLElement>('.cursor');
  if (!el || !finePointer.matches || reduce.matches) return;
  document.documentElement.classList.add('has-cursor');
  const label = el.querySelector('span')!;
  let x = innerWidth / 2;
  let y = innerHeight / 2;
  let cx = x;
  let cy = y;
  let raf = 0;
  const tick = () => {
    cx += (x - cx) * 0.22;
    cy += (y - cy) * 0.22;
    el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.1 ? requestAnimationFrame(tick) : 0;
  };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX;
    y = e.clientY;
    el.classList.add('is-on');
    const target = (e.target as Element).closest<HTMLElement>('[data-cursor]');
    const text = target?.dataset.cursor ?? '';
    if (label.textContent !== text) label.textContent = text;
    el.classList.toggle('has-label', !!text);
    if (!raf) raf = requestAnimationFrame(tick);
  });
  document.addEventListener('pointerleave', () => el.classList.remove('is-on'));
}

function initMagnetic() {
  if (!finePointer.matches || reduce.matches) return;
  for (const el of document.querySelectorAll<HTMLElement>('[data-magnetic]')) {
    const strength = Number(el.dataset.magnetic) || 0.3;
    el.style.transition = 'transform .5s var(--ease-out-expo)';
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
    };
    const reset = () => {
      el.style.transform = '';
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', reset);
    onLeave(() => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', reset);
    });
  }
}

/** [data-reveal] wipes up into view as it enters; [data-parallax="0.15"] drifts at that fraction of its height. */
async function initScrollEffects() {
  const reveals = document.querySelectorAll<HTMLElement>('[data-reveal]');
  const parallax = document.querySelectorAll<HTMLElement>('[data-parallax]');
  if (reduce.matches || (!reveals.length && !parallax.length)) return;
  const { gsap, ScrollTrigger } = await loadGsap();
  for (const el of reveals) {
    const img = el.querySelector('img');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    tl.fromTo(
      el,
      { clipPath: 'inset(100% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.out' },
    );
    if (img) tl.fromTo(img, { scale: 1.18 }, { scale: 1, duration: 1.8, ease: 'expo.out' }, 0);
  }
  for (const el of parallax) {
    const amount = Number(el.dataset.parallax) || 0.12;
    gsap.fromTo(
      el,
      { yPercent: -amount * 50 },
      { yPercent: amount * 50, ease: 'none', scrollTrigger: { trigger: el, scrub: true } },
    );
  }
  onLeave(() => {
    for (const t of ScrollTrigger.getAll()) t.kill();
  });
  ScrollTrigger.refresh();
}

let started = false;

export function initMotion() {
  if (started) return;
  started = true;
  initCursor();
  startLenis();
  reduce.addEventListener('change', () => (reduce.matches ? stopLenis() : startLenis()));
  document.addEventListener('astro:before-swap', () => {
    for (const fn of pageCleanups) fn();
    pageCleanups = [];
  });
  document.addEventListener('astro:after-swap', () => {
    lenis?.scrollTo(0, { immediate: true });
    lenis?.resize();
  });
  document.addEventListener('astro:page-load', () => {
    initMagnetic();
    initScrollEffects();
  });
}
