import * as THREE from 'three';
import { dist2D } from '../utils/MathUtils.js';

const POOL_SIZE   = 50;
const NOTIFY_DIST = 5.0;

export class ScatSystem {
  constructor(scene, terrain, hud) {
    this.scene   = scene;
    this.terrain = terrain;
    this.hud     = hud;

    this._pool   = [];
    this._active = [];
    this._notified = new WeakSet();
    this._buildPool();
  }

  _buildPool() {
    const geo = new THREE.CylinderGeometry(0.1, 0.15, 0.2, 8);
    const mat = new THREE.MeshLambertMaterial({ color: 0x3a2808 });
    for (let i = 0; i < POOL_SIZE; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this._pool.push(m);
    }
  }

  emit(x, z, species) {
    const mesh = this._pool.shift();
    if (!mesh) return;
    const h = this.terrain.getHeightAt(x, z) + 0.1;
    mesh.position.set(x, h, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.visible = true;
    this._active.push({ mesh, x, z, species, age: 0 });
  }

  update(dt, playerPos) {
    for (const scat of this._active) {
      scat.age += dt;
      if (playerPos && dist2D(playerPos, scat) < NOTIFY_DIST && !this._notified.has(scat)) {
        this._notified.add(scat);
        const freshness = scat.age < 120 ? 'Fresh' : 'Old';
        if (this.hud) this.hud.addTrackLog(`${freshness} ${scat.species} droppings nearby!`);
      }
    }
  }
}
