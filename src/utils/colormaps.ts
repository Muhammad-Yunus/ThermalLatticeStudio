import type { ColormapName } from '../types/simulation';

type RGB = [number, number, number];

const INFERNO_STOPS: RGB[] = [
  [0, 0, 4],
  [27, 12, 65],
  [74, 12, 107],
  [120, 28, 109],
  [165, 44, 96],
  [207, 68, 70],
  [237, 105, 37],
  [251, 155, 6],
  [247, 209, 61],
  [252, 255, 164],
];

const VIRIDIS_STOPS: RGB[] = [
  [68, 1, 84],
  [72, 40, 120],
  [62, 74, 137],
  [49, 104, 142],
  [38, 130, 142],
  [31, 158, 137],
  [53, 183, 121],
  [109, 205, 89],
  [180, 222, 44],
  [253, 231, 37],
];

const JET_STOPS: RGB[] = [
  [0, 0, 131],
  [0, 32, 255],
  [0, 128, 255],
  [0, 224, 255],
  [64, 255, 191],
  [160, 255, 95],
  [255, 224, 0],
  [255, 112, 0],
  [224, 0, 0],
  [128, 0, 0],
];

function buildLut(stops: RGB[]): Uint8Array {
  const lut = new Uint8Array(256 * 3);
  const n = stops.length - 1;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const scaled = t * n;
    const idx = Math.min(n - 1, Math.floor(scaled));
    const frac = scaled - idx;
    const c0 = stops[idx];
    const c1 = stops[idx + 1];
    lut[i * 3] = Math.round(c0[0] + (c1[0] - c0[0]) * frac);
    lut[i * 3 + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * frac);
    lut[i * 3 + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * frac);
  }
  return lut;
}

export const COLORMAP_LUTS: Record<ColormapName, Uint8Array> = {
  inferno: buildLut(INFERNO_STOPS),
  viridis: buildLut(VIRIDIS_STOPS),
  jet: buildLut(JET_STOPS),
};

export function sampleColormapCss(name: ColormapName, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const idx = Math.round(clamped * 255) * 3;
  const lut = COLORMAP_LUTS[name];
  return `rgb(${lut[idx]}, ${lut[idx + 1]}, ${lut[idx + 2]})`;
}

export function getColormapCssGradient(name: ColormapName): string {
  const stops: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    stops.push(`${sampleColormapCss(name, t)} ${i * 10}%`);
  }
  return `linear-gradient(to top, ${stops.join(', ')})`;
}
