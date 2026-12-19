// The Explore grid's rhythm, shared by the server render and the photos the browser appends later.
const LANDSCAPE = [7, 5, 6, 6, 8, 4, 5, 7];
const PORTRAIT = [4, 3, 4, 5];
const OFFSETS = ['0', '6vw', '0', '0', '3vw', '0', '8vw', '0'];

/** Two-digit index numbers: 01, 02 … Safe to import from client scripts. */
export const pad = (n: number) => String(n).padStart(2, '0');

// Portrait tiles sit two to a row on phones and take a third of the row or less on desktop.
export const tileSizes = (orient: 'p' | 'l') =>
  orient === 'p' ? '(max-width: 767px) 50vw, 35vw' : '(max-width: 767px) 100vw, 60vw';

export function tileLayout(index: number, width: number, height: number) {
  const portrait = height > width;
  const spans = portrait ? PORTRAIT : LANDSCAPE;
  return {
    orient: portrait ? ('p' as const) : ('l' as const),
    span: spans[index % spans.length]!,
    offset: OFFSETS[index % OFFSETS.length]!,
  };
}
