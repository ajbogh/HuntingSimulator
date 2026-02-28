import * as THREE from 'three';
import { randRange } from '../utils/MathUtils.js';

export class WaterSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.waterLevel = mapConfig.waterLevel;
    this.drinkingZones = []; // { x, z, radius } — animals drink here
    this._build(mapConfig);
  }

  _build({ waterLevel, seed }) {
    const half = this.terrain.size * 0.5;

    // Large water plane at waterLevel (pond / stream areas)
    const geo = new THREE.PlaneGeometry(this.terrain.size + 20, this.terrain.size + 20);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({
      color: 0x2255aa,
      transparent: true,
      opacity: 0.72,
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.position.y = waterLevel;
    plane.renderOrder = 1;
    this.scene.add(plane);

    // Find water-edge positions to mark as drinking zones
    const N = 30;
    const step = this.terrain.size / N;
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const x = -half + ix * step + randRange(0, step);
        const z = -half + iz * step + randRange(0, step);
        const h = this.terrain.getHeightAt(x, z);
        // near water edge
        if (h >= waterLevel - 0.5 && h <= waterLevel + 2.5) {
          if (Math.random() < 0.25) {
            this.drinkingZones.push({ x, z, radius: 8 });
          }
        }
      }
    }
  }

  /** Returns true if (x, z) is at or below water level. */
  isUnderwater(x, z) {
    return this.terrain.getHeightAt(x, z) <= this.waterLevel;
  }

  /** Nearest drinking zone within radius, or null. */
  nearestDrinkingZone(x, z, radius = 200) {
    let best = null, bestD2 = radius * radius;
    for (const dz of this.drinkingZones) {
      const dx2 = (dz.x-x)*(dz.x-x) + (dz.z-z)*(dz.z-z);
      if (dx2 < bestD2) { bestD2 = dx2; best = dz; }
    }
    return best;
  }
}
