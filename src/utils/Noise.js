/**
 * Perlin noise + fractional Brownian Motion (fBm)
 * Self-contained — no external deps.
 */

// Gradient table for 3-D Perlin
const GRAD3 = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],
];

function buildPermutation(seed) {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  // seeded shuffle (LCG)
  let s = (seed >>> 0) || 1;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
  }
  // double table to avoid wrapping
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  return perm;
}

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(a, b, t) { return a + t * (b - a); }
function dot2(g, x, y) { return g[0]*x + g[1]*y; }

export class Noise {
  constructor(seed = 0) {
    this.perm = buildPermutation(seed);
  }

  /** 2-D Perlin noise, returns [-1, 1] */
  perlin2(x, y) {
    const perm = this.perm;
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const a  = perm[X]   + Y;
    const b  = perm[X+1] + Y;
    return lerp(
      lerp(dot2(GRAD3[perm[a]   & 11], x,   y  ),
           dot2(GRAD3[perm[b]   & 11], x-1, y  ), u),
      lerp(dot2(GRAD3[perm[a+1] & 11], x,   y-1),
           dot2(GRAD3[perm[b+1] & 11], x-1, y-1), u),
      v
    );
  }

  /**
   * Fractional Brownian Motion (fBm) — sums octaves of Perlin noise.
   * @param {number} x
   * @param {number} y
   * @param {number} octaves   - number of octaves (4–8 typical)
   * @param {number} frequency - base frequency
   * @param {number} lacunarity - frequency multiplier per octave (2.0)
   * @param {number} gain      - amplitude multiplier per octave (0.5)
   * @returns {number}  roughly in [-1, 1]
   */
  fbm(x, y, octaves = 6, frequency = 1, lacunarity = 2.0, gain = 0.5) {
    let value = 0;
    let amplitude = 1;
    let max = 0;
    let fx = x * frequency;
    let fy = y * frequency;
    for (let i = 0; i < octaves; i++) {
      value += this.perlin2(fx, fy) * amplitude;
      max   += amplitude;
      fx *= lacunarity;
      fy *= lacunarity;
      amplitude *= gain;
    }
    return value / max; // normalize to [-1, 1]
  }

  /**
   * Ridge noise: good for mountain ridgelines.
   * @returns {number} [0, 1]
   */
  ridge(x, y, octaves = 6, frequency = 1) {
    let value = 0;
    let amplitude = 1;
    let max = 0;
    let weight = 1;
    let fx = x * frequency;
    let fy = y * frequency;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.perlin2(fx, fy));
      const s = n * n * weight;
      weight = Math.min(Math.max(s, 0), 1);
      value += s * amplitude;
      max   += amplitude;
      fx *= 2; fy *= 2;
      amplitude *= 0.5;
    }
    return value / max;
  }
}
