import { describe, expect, it } from 'vitest';
import { glassMaps } from '../src/lib/glass-map.ts';

const px = (m, x, y) => {
  const k = (y * m.width + x) * 4;
  return [m.map[k], m.map[k + 1], m.shine[k + 3]];
};

describe('glassMaps', () => {
  const m = glassMaps(48, 48, 24, 10, 1);
  it('leaves the centre of the glass clear', () => {
    expect(px(m, 24, 24)).toEqual([128, 128, 0]);
  });
  it('bends the rim inwards, hardest at the edge', () => {
    const [, edge] = px(m, 24, 0); // top edge: sample further down
    const [, inner] = px(m, 24, 6);
    expect(edge).toBeGreaterThan(inner);
    expect(inner).toBeGreaterThan(128);
    const [left] = px(m, 0, 24); // left edge: sample further right
    expect(left).toBeGreaterThan(128);
  });
  it('lights the top rim more than the bottom', () => {
    expect(px(m, 24, 0)[2]).toBeGreaterThan(px(m, 24, 47)[2]);
  });
});
