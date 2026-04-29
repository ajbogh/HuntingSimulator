import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { clamp, dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 2, speed: 5, sightAngle: 140, sightRange: 70,
  smellRadius: 100, hearRadius: 90,
};

// Must match Animal.js's AI_TICK so alert/flee timers stay consistent
const AI_TICK = 0.25;

export class Elk extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Elk', STATS);
    this.mapConfig = mapConfig;
    this.isBull    = Math.random() < 0.45; // ~45% bulls; only bulls bugle
    this.boundingSphere.radius = 1.3;
    this._sphereYOffset = 1.3;
    // Stagger initial bugle so bulls don't all call simultaneously
    this._bugleTimer = 20 + Math.random() * 60;
    this._eatTimer   = 0; // seconds remaining in current browse session
    this._buildMesh();
  }

  // ── Bugle timer ────────────────────────────────────────────────────
  update(dt, playerPos, noiseLevel, windDir, dayTime, allAnimals, playerYaw = 0) {
    super.update(dt, playerPos, noiseLevel, windDir, dayTime, allAnimals, playerYaw);
    if (this.isDead) return;

    this._bugleTimer -= dt;
    if (this._bugleTimer <= 0) {
      this._bugleTimer = 60 + Math.random() * 120;
      if (this.isBull && this.state !== STATE.FLEEING && this.state !== STATE.ALERT) {
        const dist = this.position.distanceTo(playerPos);
        if (dist > 80) {
          // Stereo pan: dot(elk_direction, player_right)
          // player right = (cos(yaw), 0, -sin(yaw)) when forward = (sin(yaw), 0, cos(yaw))
          const dx = this.position.x - playerPos.x;
          const dz = this.position.z - playerPos.z;
          const len = Math.sqrt(dx * dx + dz * dz) || 1;
          const pan = clamp(
            (dx / len) * Math.cos(playerYaw) - (dz / len) * Math.sin(playerYaw),
            -1, 1,
          );
          this.audio.playElkBugle(dist, pan);
        }
      }
    }
  }

  // Elk don't bugle on alert — only the random timer triggers bugles
  _playAlertSound() {}

  // ── Valley-biased wander target ────────────────────────────────────
  // Sample 8 directions at travel distance; prefer lower elevation (valleys).
  // Random noise prevents all elk from converging on the same spot.
  _pickValleyTarget() {
    const half        = (this.terrain.size * 0.5) - 15;
    const travelDist  = 80 + Math.random() * 120; // 80–200 m per leg

    let bestScore = Infinity;
    let bestX = this.position.x;
    let bestZ = this.position.z;

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.8;
      const tx    = clamp(this.position.x + Math.sin(angle) * travelDist, -half, half);
      const tz    = clamp(this.position.z + Math.cos(angle) * travelDist, -half, half);
      const score = this.terrain.getHeightAt(tx, tz) + Math.random() * 20;
      if (score < bestScore) { bestScore = score; bestX = tx; bestZ = tz; }
    }

    this._target = new THREE.Vector3(bestX, 0, bestZ);
  }

  // ── State decisions (elk-specific, no trail dependency) ───────────
  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    // Threat detection — same logic as base class
    if (this.state !== STATE.FLEEING) {
      if (this._detectsPlayer(playerPos, noiseLevel, windDir)) {
        const d = dist2D(this.position, playerPos);
        if (this.state !== STATE.ALERT) {
          this.state = STATE.ALERT;
          this._alertTimer = 0;
          this._playAlertSound();
        }
        if (d < this.sightRange * 0.5) {
          this.state = STATE.FLEEING;
          this._fleeTimer = 0;
          this._setFleeTarget(playerPos);
        }
        return;
      }
    }

    switch (this.state) {
      case STATE.ALERT:
        this._alertTimer += AI_TICK;
        if (this._alertTimer > 20) { this.state = STATE.ROAMING; this._target = null; }
        break;

      case STATE.FLEEING:
        this._fleeTimer += AI_TICK;
        if (this._fleeTimer > 8 && !this._detectsPlayer(playerPos, noiseLevel, windDir)) {
          this.state = STATE.ALERT;
          this._alertTimer = 0;
        }
        break;

      case STATE.ROAMING:
        // Elk rarely bed — only deep night, 3% chance per AI tick
        if (dayTime > 0.8 && dayTime < 0.92 && Math.random() < 0.03) {
          this.state = STATE.BEDDED;
          break;
        }
        // Drink if very thirsty and water is reachable
        if (this._thirst > 0.7) {
          const dz = this.waterSystem.nearestDrinkingZone(this.position.x, this.position.z, 200);
          if (dz) { this.state = STATE.DRINKING; this._target = new THREE.Vector3(dz.x, 0, dz.z); }
        }
        // Target management is handled in _executeState so roaming stays continuous
        break;

      case STATE.EATING:
        this._hunger  -= 0.012;
        this._eatTimer -= AI_TICK;
        if (this._hunger <= 0.15 || this._eatTimer <= 0) {
          this.state   = STATE.ROAMING;
          this._target = null;
        }
        break;

      case STATE.BEDDED:
        if (dayTime < 0.18 || dayTime > 0.92) this.state = STATE.ROAMING;
        if (this._hunger > 0.85)              this.state = STATE.ROAMING;
        break;

      case STATE.DRINKING:
        this._thirst -= 0.015;
        if (this._thirst <= 0.1) { this.state = STATE.ROAMING; this._target = null; }
        break;
    }
  }

  // ── State execution (cross-country movement, no trail) ────────────
  _executeState(dt, playerPos) {
    switch (this.state) {

      case STATE.ROAMING: {
        // Always moving — pick a new valley target if we don't have one
        if (!this._target) this._pickValleyTarget();

        // Elk walk slowly but persistently (~55% speed ≈ 2.75 m/s)
        const arrived = this._moveToTarget(dt, this._target, 5.0, this.speed * 0.55);
        if (arrived) {
          const h    = this.terrain.getHeightAt(this.position.x, this.position.z);
          const maxH = this.terrain.heightScale || 80;

          // Start a feeding session if hungry and we've reached lower ground
          if (this._hunger > 0.4 && h < maxH * 0.3) {
            this.state     = STATE.EATING;
            this._eatTimer = 15 + Math.random() * 20; // 15–35 s browse
          }
          this._target = null; // triggers new valley pick next frame
        }
        break;
      }

      case STATE.EATING: {
        // Slow browse wander — pick a small local target when needed
        if (!this._target || dist2D(this.position, this._target) < 3) {
          const angle = Math.random() * Math.PI * 2;
          const r     = 6 + Math.random() * 10;
          const half  = (this.terrain.size * 0.5) - 15;
          this._target = new THREE.Vector3(
            clamp(this.position.x + Math.sin(angle) * r, -half, half),
            0,
            clamp(this.position.z + Math.cos(angle) * r, -half, half),
          );
        }
        this._moveToTarget(dt, this._target, 2.0, this.speed * 0.3); // ~1.5 m/s browse
        break;
      }

      case STATE.ALERT:    this._facePlayer(playerPos); break;
      case STATE.FLEEING:  this._moveToTarget(dt, this._target, 0, this.speed * 1.5); break;
      case STATE.DRINKING: this._moveToTarget(dt, this._target, 2.0); break;
      case STATE.BEDDED:   break;
      case STATE.DEAD:     break;
    }
  }

  // ── Mesh ──────────────────────────────────────────────────────────
  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x7a4a1a });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x4a2a08 });
    const maneMat = new THREE.MeshLambertMaterial({ color: 0x2a1a08 });

    // Body (larger than deer)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.8, 1.7), mat);
    body.position.y = 1.1;
    group.add(body);

    // Neck
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.28), maneMat);
    neck.position.set(0, 1.6, 0.7);
    neck.rotation.x = -0.3;
    group.add(neck);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), mat);
    head.position.set(0, 1.95, 0.95);
    group.add(head);

    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), mat);
    snout.position.set(0, 1.88, 1.12);
    group.add(snout);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.09, 0.07, 1.0, 6);
    [[-0.25, 0.6, 0.5], [0.25, 0.6, 0.5], [-0.25, 0.6, -0.5], [0.25, 0.6, -0.5]]
      .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(x, y, z);
        group.add(leg);
      });

    // Large rack antlers (bulls only)
    const antlerMat = new THREE.MeshLambertMaterial({ color: 0x7a5020 });
    if (this.isBull) {
      [-0.2, 0.2].forEach(side => {
        // Main beam
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.55, 6), antlerMat);
        beam.position.set(side, 2.42, 0.9);
        beam.rotation.z = side * 0.5;
        beam.rotation.x = -0.2;
        group.add(beam);
        // Tines (3)
        for (let t = 0; t < 3; t++) {
          const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.25, 5), antlerMat);
          tine.position.set(side * (1.2 + t*0.3), 2.5 + t*0.05, 0.88 - t*0.04);
          tine.rotation.set(0.3, 0, side * (0.6 + t*0.2));
          group.add(tine);
        }
      });
    }

    this.mesh = group;
  }
}
