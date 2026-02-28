import * as THREE from 'three';
import { dist2D } from '../utils/MathUtils.js';

const POOL_SIZE    = 200;
const FADE_TIME    = 300; // seconds (5 min)
const STEP_DIST    = 2.0; // metres between footprints
const NOTIFY_DIST  = 3.0; // metres — trigger HUD notification

export class FootprintSystem {
  constructor(scene, terrain, hud) {
    this.scene   = scene;
    this.terrain = terrain;
    this.hud     = hud;

    // Pool
    this._pool   = [];
    this._active = [];
    this._notified = new WeakSet();
    this._buildPool();
  }

  _buildPool() {
    const geo = new THREE.PlaneGeometry(0.2, 0.3);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({
      color: 0x3a2a10,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    for (let i = 0; i < POOL_SIZE; i++) {
      const m = new THREE.Mesh(geo.clone(), mat.clone());
      m.visible = false;
      m.renderOrder = 2;
      this.scene.add(m);
      this._pool.push(m);
    }
  }

  /**
   * Place a footprint at (x, z) if animal has moved far enough.
   * @param {Animal} animal
   */
  emitIfMoved(animal) {
    const prev = animal._lastFootprintPos;
    const pos  = animal.position;
    if (!prev || dist2D(pos, prev) >= STEP_DIST) {
      this._place(pos.x, pos.z, animal.species);
      animal._lastFootprintPos = pos.clone();
    }
  }

  _place(x, z, species) {
    const mesh = this._pool.shift();
    if (!mesh) return;
    const h = this.terrain.getHeightAt(x, z) + 0.02;
    mesh.position.set(x, h, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.material.opacity = 0.7;
    mesh.visible = true;
    const record = { mesh, age: 0, x, z, species };
    this._active.push(record);
  }

  update(dt, playerPos) {
    for (let i = this._active.length - 1; i >= 0; i--) {
      const fp = this._active[i];
      fp.age += dt;
      // Fade
      const alpha = Math.max(0, 0.7 * (1 - fp.age / FADE_TIME));
      fp.mesh.material.opacity = alpha;
      if (fp.age >= FADE_TIME) {
        fp.mesh.visible = false;
        this._pool.push(fp.mesh);
        this._active.splice(i, 1);
        continue;
      }
      // Proximity notification
      if (playerPos && dist2D(playerPos, fp) < NOTIFY_DIST && !this._notified.has(fp)) {
        this._notified.add(fp);
        const freshness = fp.age < 60 ? 'Fresh' : fp.age < 300 ? 'Recent' : 'Old';
        if (this.hud) this.hud.addTrackLog(`${freshness} ${fp.species} tracks!`);
      }
    }
  }
}
