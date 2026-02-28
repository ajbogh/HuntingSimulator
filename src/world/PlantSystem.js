import * as THREE from 'three';
import { randRange } from '../utils/MathUtils.js';

const PATCH_RADIUS = 6; // grazing patch radius

export class PlantSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.feedingPatches = []; // { x, z, radius }
    this._build(mapConfig);
  }

  _build({ seed, waterLevel, heightScale }) {
    const half = this.terrain.size * 0.5 - 15;
    const patchCount = 40;
    const grassGeo = new THREE.PlaneGeometry(0.15, 0.5);
    const grassMat = new THREE.MeshLambertMaterial({
      color: 0x3a7a20,
      side: THREE.DoubleSide,
    });

    for (let p = 0; p < patchCount; p++) {
      const cx = randRange(-half, half);
      const cz = randRange(-half, half);
      const h = this.terrain.getHeightAt(cx, cz);
      if (h < waterLevel + 1 || h > heightScale * 0.70) continue;

      this.feedingPatches.push({ x: cx, z: cz, radius: PATCH_RADIUS });

      // Visual: cluster of grass blades
      const bladeCount = 30 + Math.floor(Math.random() * 40);
      const inst = new THREE.InstancedMesh(grassGeo, grassMat, bladeCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < bladeCount; i++) {
        const bx = cx + randRange(-PATCH_RADIUS, PATCH_RADIUS);
        const bz = cz + randRange(-PATCH_RADIUS, PATCH_RADIUS);
        const bh = this.terrain.getHeightAt(bx, bz);
        dummy.position.set(bx, bh + 0.25, bz);
        dummy.rotation.y = Math.random() * Math.PI;
        dummy.scale.set(1, 0.6 + Math.random() * 0.8, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    }
  }

  /** Nearest feeding patch within radius, or null. */
  nearestPatch(x, z, radius = 200) {
    let best = null, bestD2 = radius * radius;
    for (const p of this.feedingPatches) {
      const d2 = (p.x-x)*(p.x-x) + (p.z-z)*(p.z-z);
      if (d2 < bestD2) { bestD2 = d2; best = p; }
    }
    return best;
  }
}
