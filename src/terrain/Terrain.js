import * as THREE from 'three';
import { Noise } from '../utils/Noise.js';
import { bilinear } from '../utils/MathUtils.js';
import { Desert } from './Desert.js';

const SEGMENTS = 255; // 256×256 vertices
const SIZE = 500;     // world units

export class Terrain {
  constructor(mapConfig) {
    this.mapConfig = mapConfig;
    this.size = SIZE;
    this.segments = SEGMENTS;
    this.verts = SEGMENTS + 1; // 256

    this.heightmap = null; // Float32Array [verts × verts]
    this.mesh = null;

    this._build();
  }

  _build() {
    const { seed, heightScale, noiseFreq, ridgeEffect, octaves, waterLevel } = this.mapConfig;
    const noise = new Noise(seed);
    const N = this.verts;
    const hm = new Float32Array(N * N);

    const riverNoise = new Noise(seed + 100);
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const nx = (ix / (N - 1)) * noiseFreq;
        const nz = (iz / (N - 1)) * noiseFreq;
        let h;
        if (ridgeEffect) {
          // blend ridge + fbm for mountain character
          const ridge = noise.ridge(nx, nz, octaves, 1.0);
          const flat  = noise.fbm(nx, nz, 3, 1.0);
          h = ridge * 0.75 + (flat + 1) * 0.5 * 0.25;
        } else {
          h = (noise.fbm(nx, nz, octaves, 1.0) + 1) * 0.5; // remap to [0,1]
        }
        
        h *= heightScale;

        if (this.mapConfig.isDesert) {
          h = Desert.shape(h, heightScale);
        }

        // River carving
        if (this.mapConfig.riverEffect) {
          const worldX = (ix / (N - 1) - 0.5) * SIZE;
          const worldZ = (iz / (N - 1) - 0.5) * SIZE;
          
          // Use noise to create a winding river path across the map
          let riverPath = riverNoise.perlin2(worldX * 0.003, worldZ * 0.003) * 150;
          
          // Push river away from origin (the cabin) to create a bend.
          // This ensures the cabin at (0,0) and the player spawn at (6,12) are on dry ground.
          const pushDist = 40; 
          const pushZRange = 120;
          const push = pushDist * Math.exp(-(worldZ * worldZ) / (pushZRange * pushZRange));
          riverPath += push;

          const distToRiver = Math.abs(worldX - riverPath);
          
          if (distToRiver < 40) {
            const depth = (1 - (distToRiver / 40)) * 6;
            h = Math.max(waterLevel - 3, h - depth);
          }
        }

        hm[iz * N + ix] = h;
      }
    }

    // Light smoothing pass (mountain needs ridge integrity, boreal is already smooth)
    if (!ridgeEffect) {
      this._smooth(hm, N, 1);
    }

    this.heightmap = hm;

    // ── Build geometry ──────────────────────────────────────────────
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];

    const snowMin = heightScale * 0.82;
    const rockMin = heightScale * 0.50;
    const grassMin = waterLevel + 1.5;

    for (let i = 0; i < pos.count; i++) {
      const h = hm[i];
      const ix = i % N;
      const iz = Math.floor(i / N);
      pos.setY(i, h);
      
      let c;
      if (this.mapConfig.isWinter) {
        c = this._winterVertexColor(h);
      } else if (this.mapConfig.isDesert) {
        // Calculate approximate local slope for cliff coloring
        const h0 = h;
        const hx = ix < N - 1 ? hm[i + 1] : h;
        const hz = iz < N - 1 ? hm[i + N] : h;
        const slope = Math.sqrt(Math.pow(hx - h0, 2) + Math.pow(hz - h0, 2));
        c = Desert.getColor(h, slope, heightScale, noise);
      } else {
        c = this._vertexColor(h, snowMin, rockMin, grassMin, waterLevel);
      }
      colors.push(c.r, c.g, c.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'terrain';
  }

  _winterVertexColor(h) {
    // Pure snow with blueish tint in shadows/valleys
    const t = Math.min(h / this.mapConfig.heightScale, 1.0);
    return {
      r: 0.9 + t * 0.1,
      g: 0.92 + t * 0.08,
      b: 1.0
    };
  }

  _smooth(hm, N, passes) {
    const tmp = new Float32Array(hm.length);
    for (let p = 0; p < passes; p++) {
      for (let iz = 0; iz < N; iz++) {
        for (let ix = 0; ix < N; ix++) {
          let sum = 0, cnt = 0;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = ix+dx, nz = iz+dz;
              if (nx >= 0 && nx < N && nz >= 0 && nz < N) {
                sum += hm[nz*N + nx]; cnt++;
              }
            }
          }
          tmp[iz*N + ix] = sum / cnt;
        }
      }
      hm.set(tmp);
    }
  }

  _vertexColor(h, snowMin, rockMin, grassMin, waterLevel) {
    if (h >= snowMin) {
      // snow cap — white/blue-grey
      const t = Math.min((h - snowMin) / (snowMin * 0.3), 1);
      return { r: 0.85 + t*0.15, g: 0.88 + t*0.12, b: 0.95 };
    }
    if (h >= rockMin) {
      // rock — grey/brown
      const t = (h - rockMin) / (snowMin - rockMin);
      return { r: 0.45 + t*0.1, g: 0.42 + t*0.06, b: 0.38 + t*0.02 };
    }
    if (h >= grassMin) {
      // grass — green (brightened)
      const t = (h - grassMin) / (rockMin - grassMin);
      return {
        r: 0.32 + t*0.18,
        g: 0.52 + t*0.08,
        b: 0.22 + t*0.05,
      };
    }
    // dirt/mud near water — brown (brightened)
    return { r: 0.48, g: 0.40, b: 0.28 };
  }

  /**
   * World coords (x, z) → height.  Bilinear interpolation.
   * Returns the waterLevel if below it (water surface).
   */
  getHeightAt(x, z) {
    const N = this.verts;
    const half = this.size * 0.5;
    // map world → [0, N-1]
    const fx = ((x + half) / this.size) * (N - 1);
    const fz = ((z + half) / this.size) * (N - 1);

    const ix0 = Math.max(0, Math.min(N - 2, Math.floor(fx)));
    const iz0 = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    const ix1 = ix0 + 1;
    const iz1 = iz0 + 1;

    const tfx = fx - ix0;
    const tfz = fz - iz0;

    const h = bilinear(
      tfx, tfz,
      this.heightmap[iz0 * N + ix0],
      this.heightmap[iz0 * N + ix1],
      this.heightmap[iz1 * N + ix0],
      this.heightmap[iz1 * N + ix1],
    );
    return h;
  }

  /**
   * Approximate slope at (x, z) — returns value in [0, 1] where 1 = very steep.
   */
  getSlopeAt(x, z) {
    const delta = 2;
    const h0 = this.getHeightAt(x, z);
    const hx = this.getHeightAt(x + delta, z);
    const hz = this.getHeightAt(x, z + delta);
    const sx = Math.abs(hx - h0) / delta;
    const sz = Math.abs(hz - h0) / delta;
    return Math.min(1, Math.sqrt(sx*sx + sz*sz));
  }

  /** True if (x, z) is inside the terrain boundary. */
  inBounds(x, z) {
    const half = this.size * 0.5 - 5;
    return x > -half && x < half && z > -half && z < half;
  }
}
