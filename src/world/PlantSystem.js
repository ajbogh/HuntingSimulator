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

  _build({ seed, waterLevel, heightScale, riverEffect }) {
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

    // ── Cattails (at river edges, in water) ────────────────────────
    if (riverEffect) {
      const cattailCount = 500;
      const stalkGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5);
      const stalkMat = new THREE.MeshLambertMaterial({ color: 0x2d5a27 });
      const headGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.3, 5);
      const headMat = new THREE.MeshLambertMaterial({ color: 0xa0785a }); // Lighter brown

      const stalkInst = new THREE.InstancedMesh(stalkGeo, stalkMat, cattailCount);
      const headInst = new THREE.InstancedMesh(headGeo, headMat, cattailCount);
      const dummy = new THREE.Object3D();

      let placed = 0;
      let clusterAttempts = 0;
      
      // Spawn in clusters to look more natural
      while (placed < cattailCount && clusterAttempts < 10000) {
        clusterAttempts++;
        const cx = randRange(-half, half);
        const cz = randRange(-half, half);
        const ch = this.terrain.getHeightAt(cx, cz);

        // Find a spot just below water level (shallow water)
        if (ch < waterLevel && ch > waterLevel - 1.0) {
          const clusterSize = 5 + Math.floor(Math.random() * 15);
          
          for (let i = 0; i < clusterSize && placed < cattailCount; i++) {
            const rx = cx + (Math.random() - 0.5) * 4;
            const rz = cz + (Math.random() - 0.5) * 4;
            const h = this.terrain.getHeightAt(rx, rz);

            // Ensure individual stalk is also in shallow water
            if (h < waterLevel && h > waterLevel - 1.5) {
              const s = 1.0 + Math.random() * 0.5;
              // Stalk: Mesh is 1.2m tall, centered at 0.
              // We want the top to be well above waterLevel even if submerged 1m.
              // So we offset it up.
              const stalkY = h + 0.6 + 0.2; // Lifted slightly
              dummy.position.set(rx, stalkY, rz);
              dummy.rotation.y = Math.random() * Math.PI;
              dummy.rotation.z = (Math.random() - 0.5) * 0.15;
              dummy.scale.set(1, s, 1);
              dummy.updateMatrix();
              stalkInst.setMatrixAt(placed, dummy.matrix);

              // Head (top of stalk)
              dummy.position.y = stalkY + (0.5 * s);
              dummy.scale.set(1.2, 1.2, 1.2);
              dummy.updateMatrix();
              headInst.setMatrixAt(placed, dummy.matrix);

              placed++;
            }
          }
        }
      }
      
      if (placed > 0) {
        stalkInst.count = placed;
        headInst.count = placed;
        stalkInst.instanceMatrix.needsUpdate = true;
        headInst.instanceMatrix.needsUpdate = true;
        this.scene.add(stalkInst);
        this.scene.add(headInst);
      }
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
