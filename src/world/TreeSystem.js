import * as THREE from 'three';
import { Noise } from '../utils/Noise.js';
import { randRange } from '../utils/MathUtils.js';

const COLLISION_RADIUS = 1.0; // metres — player push-out

export class TreeSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.mapConfig = mapConfig;
    this.treeData = []; // { x, z, radius }
    this._meshes = [];
    this._build();
  }

  _build() {
    const { treeCount, treeTypes, seed, waterLevel, heightScale } = this.mapConfig;
    const rng = new Noise(seed + 1);
    const coniferCount = treeTypes.includes('deciduous')
      ? Math.floor(treeCount * 0.6)
      : treeCount;
    const deciduousCount = treeCount - coniferCount;

    const placed = [];
    const attempts = treeCount * 20;
    const half = this.terrain.size * 0.5 - 10;

    for (let i = 0; i < attempts && placed.length < treeCount; i++) {
      const x = randRange(-half, half);
      const z = randRange(-half, half);
      const h = this.terrain.getHeightAt(x, z);
      const slope = this.terrain.getSlopeAt(x, z);
      if (h < waterLevel + 0.5 || slope > 0.65) continue;
      // use noise density map to cluster trees
      const density = (rng.perlin2(x * 0.01, z * 0.01) + 1) * 0.5;
      if (Math.random() > density * 0.85 + 0.15) continue;
      placed.push({ x, z, h });
    }

    // Build InstancedMesh for conifers
    if (coniferCount > 0 && placed.length > 0) {
      const cnt = Math.min(coniferCount, placed.length);
      this._buildConifers(placed.slice(0, cnt));
    }
    // Build deciduous with remaining positions
    if (deciduousCount > 0 && placed.length > coniferCount) {
      const rest = placed.slice(coniferCount, coniferCount + deciduousCount);
      if (rest.length > 0) this._buildDeciduous(rest);
    }
  }

  _buildConifers(positions) {
    // Trunk: cylinder, Canopy: cone
    const trunkGeo  = new THREE.CylinderGeometry(0.2, 0.35, 2.5, 7);
    const canopyGeo = new THREE.ConeGeometry(1.6, 5.0, 8);
    const trunkMat  = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0x2a5a2a });

    const trunkMesh  = new THREE.InstancedMesh(trunkGeo,  trunkMat,  positions.length);
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, positions.length);
    trunkMesh.castShadow  = true;
    canopyMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach(({ x, z, h }, i) => {
      const scale = 0.7 + Math.random() * 0.8;
      dummy.position.set(x, h + 1.25 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, h + 2.5 * scale + 2.5 * scale * 0.5, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      canopyMesh.setMatrixAt(i, dummy.matrix);

      this.treeData.push({ x, z, radius: COLLISION_RADIUS * scale });
    });

    trunkMesh.instanceMatrix.needsUpdate  = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkMesh, canopyMesh);
    this._meshes.push(trunkMesh, canopyMesh);
  }

  _buildDeciduous(positions) {
    // Trunk: cylinder, Canopy: sphere
    const trunkGeo  = new THREE.CylinderGeometry(0.18, 0.28, 3.0, 7);
    const canopyGeo = new THREE.SphereGeometry(2.0, 8, 6);
    const trunkMat  = new THREE.MeshLambertMaterial({ color: 0x4a2e0e });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0x3a6a1a });

    const trunkMesh  = new THREE.InstancedMesh(trunkGeo,  trunkMat,  positions.length);
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, positions.length);
    trunkMesh.castShadow  = true;
    canopyMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach(({ x, z, h }, i) => {
      const scale = 0.8 + Math.random() * 0.7;
      dummy.position.set(x, h + 1.5 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, h + 3.0 * scale + 2.0 * scale * 0.5, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      canopyMesh.setMatrixAt(i, dummy.matrix);

      this.treeData.push({ x, z, radius: COLLISION_RADIUS * 1.2 * scale });
    });

    trunkMesh.instanceMatrix.needsUpdate  = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkMesh, canopyMesh);
    this._meshes.push(trunkMesh, canopyMesh);
  }

  /**
   * Push player out of trees.  Call each frame with player world position.
   * Mutates pos.x and pos.z in place.
   */
  resolveCollision(pos) {
    for (const tree of this.treeData) {
      const dx = pos.x - tree.x;
      const dz = pos.z - tree.z;
      const dist = Math.sqrt(dx*dx + dz*dz);
      if (dist < tree.radius && dist > 0.001) {
        const push = tree.radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }

  /** Return tree data within `radius` of (x, z). */
  getNearby(x, z, radius) {
    const r2 = radius * radius;
    return this.treeData.filter(t => {
      const dx = t.x - x, dz = t.z - z;
      return dx*dx + dz*dz < r2;
    });
  }
}
