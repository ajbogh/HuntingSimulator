import * as THREE from 'three';
import { randRange } from '../utils/MathUtils.js';

export class RockSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this._build(mapConfig);
  }

  _build({ rockCount, seed, waterLevel, heightScale }) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshLambertMaterial({ color: 0x7a7570 });
    const mesh = new THREE.InstancedMesh(geo, mat, rockCount);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const half = this.terrain.size * 0.5 - 5;
    let placed = 0;

    for (let attempts = 0; attempts < rockCount * 10 && placed < rockCount; attempts++) {
      const x = randRange(-half, half);
      const z = randRange(-half, half);
      const h = this.terrain.getHeightAt(x, z);
      if (h < waterLevel) continue;

      const sx = randRange(0.3, 1.8);
      const sy = randRange(0.2, 1.2);
      const sz = randRange(0.3, 1.8);
      dummy.position.set(x, h + sy * 0.5, z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(
        Math.random() * 0.4,
        Math.random() * Math.PI * 2,
        Math.random() * 0.4,
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }
}
