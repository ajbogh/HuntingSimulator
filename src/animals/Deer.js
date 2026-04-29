import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 1, speed: 4, sightAngle: 150, sightRange: 60,
  smellRadius: 120, hearRadius: 80,
};

export class Deer extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Deer', STATS);
    this.mapConfig = mapConfig;
    this.isRutting = mapConfig?.isRutting || false;
    this.isBuck = Math.random() < (mapConfig?.buckRatio ?? 0.5);
    this._exhausted = false;        // set when losing a fight; cleared on recovery
    this._fightAnchor = null;       // midpoint locked when bucks enter combat range
    this._orbitAngle  = 0;
    this._orbitRadius = 1.25;
    this._lastFightOpponent = null; // the buck most recently defeated; skipped in searches
    this._fightCooldown = 0;        // seconds remaining before this buck can fight again
    this.boundingSphere.radius = 0.9;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x8B5A2B });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x5a3010 });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 1.1), mat);
    body.position.y = 0.85;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mat);
    head.position.set(0, 1.22, 0.6);
    group.add(head);

    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.18), mat);
    snout.position.set(0, 1.18, 0.76);
    group.add(snout);

    // Legs (4)
    const legGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.7, 6);
    const legPositions = [
      [-0.18, 0.45, 0.32], [0.18, 0.45, 0.32],
      [-0.18, 0.45, -0.32], [0.18, 0.45, -0.32],
    ];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(x, y, z);
      group.add(leg);
    });

    // Antlers (buck only)
    if (this.isBuck) {
      const antlerMat = new THREE.MeshLambertMaterial({ color: 0x6a3a10 });
      [-0.12, 0.12].forEach(side => {
        const main = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.04), antlerMat);
        main.position.set(side, 1.52, 0.58);
        main.rotation.z = side * 0.3;
        group.add(main);
        const tine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.03), antlerMat);
        tine.position.set(side * 1.8, 1.6, 0.56);
        tine.rotation.z = side * 0.9;
        group.add(tine);
      });
    }

    // Tail
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4),
      new THREE.MeshLambertMaterial({ color: 0xeeeecc }));
    tail.position.set(0, 0.95, -0.58);
    group.add(tail);

    this.mesh = group;
  }

  /** True when this buck can be challenged or challenge others. */
  canFight() {
    return this.isBuck
      && !this.isDead
      && this._fightCooldown <= 0
      && this.state !== STATE.RUT_FIGHTING;
  }

  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    if (this.isRutting) {
      this._decidRutState(playerPos, noiseLevel, windDir, allAnimals);
      return;
    }

    super._decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals);
  }

  _decidRutState(playerPos, noiseLevel, windDir, allAnimals) {
    // 1. Player detection (severely diminished for bucks)
    const playerDist = dist2D(this.position, playerPos);
    const detectionRadius = this.isBuck ? 15 : 40; // Bucks are focused on rut

    if (this.state !== STATE.FLEEING && playerDist < detectionRadius) {
      this.state = STATE.FLEEING;
      this._setFleeTarget(playerPos);
      return;
    }

    // 2. Rut behavior
    if (this.isBuck) {
      this._decidBuckRutState(allAnimals);
    } else {
      this._decidDoeRutState(allAnimals);
    }
  }

  _decidBuckRutState(allAnimals) {
    if (this.state === STATE.RUT_FIGHTING) {
      if (this.energy <= 0) {
        // Lost the fight — limp away at reduced speed
        this.state = STATE.ROAMING;
        this._targetAnimal = null;
        this._exhausted = true;
        this._fightCooldown = 30;
        this._fightAnchor = null;
        return;
      }
      if (this._targetAnimal && (this._targetAnimal.energy <= 0 || this._targetAnimal.isDead || this._targetAnimal.state !== STATE.RUT_FIGHTING)) {
        if (this._targetAnimal.energy <= 0 && this.energy > 0) {
          // Won — boost energy and immediately chase the nearest doe
          this.energy = Math.max(this.energy, 55);
          this._lastFightOpponent = this._targetAnimal;
          this._fightAnchor = null;

          let bestDoe = null, bestDist = 150;
          for (const a of allAnimals) {
            if (a.species !== 'Deer' || a.isBuck || a.isDead) continue;
            const d = dist2D(this.position, a.position);
            if (d < bestDist) { bestDist = d; bestDoe = a; }
          }
          if (bestDoe) {
            this.state = STATE.RUT_CHASING;
            this._targetAnimal = bestDoe;
            return;
          }
        }
        this.state = STATE.ROAMING;
        this._targetAnimal = null;
        this._fightAnchor = null;
        return;
      }
      return; // still fighting — nothing to change
    }

    if (this.state !== STATE.RUT_FIGHTING && this.state !== STATE.RUT_CHASING) {
      let nearestDoe = null, nearestBuck = null;
      // After winning, only engage bucks that directly cross the path (40m);
      // otherwise full 150m scan. Does always at full range.
      const buckRange = this._lastFightOpponent ? 40 : 150;
      let minDistDoe = 150, minDistBuck = buckRange;

      allAnimals.forEach(a => {
        if (a === this || a.species !== 'Deer' || a.isDead) return;
        if (a === this._lastFightOpponent) return;
        const d = dist2D(this.position, a.position);
        if (a.isBuck) { if (a.canFight() && d < minDistBuck) { minDistBuck = d; nearestBuck = a; } }
        else          { if (d < minDistDoe)  { minDistDoe  = d; nearestDoe  = a; } }
      });

      // FIGHT PRIORITY: lower energy bar — bucks fight even when tired
      if (nearestBuck && this.canFight() && this.energy > 25) {
        this._lastFightOpponent = null; // reset — new fight, new opponent
        this._targetAnimal = nearestBuck;
        this.state = STATE.RUT_FIGHTING;
        nearestBuck._targetAnimal = this;
        nearestBuck.state = STATE.RUT_FIGHTING;
        return;
      }

      // CHASE PRIORITY: higher energy bar — chasing is exhausting
      if (nearestDoe && this.energy > 50) {
        this._targetAnimal = nearestDoe;
        this.state = STATE.RUT_CHASING;
        return;
      }

      this.state = STATE.ROAMING;

    } else if (this.state === STATE.RUT_CHASING) {
      // Wider window to interrupt a chase for a fight (60m, 50% chance)
      if (this.energy > 25 && Math.random() < 0.5) {
        const nearbyBuck = allAnimals.find(a =>
          a !== this && a !== this._lastFightOpponent &&
          a.canFight?.() &&
          dist2D(this.position, a.position) < 60
        );
        if (nearbyBuck) {
          this._targetAnimal = nearbyBuck;
          this.state = STATE.RUT_FIGHTING;
          nearbyBuck._targetAnimal = this;
          nearbyBuck.state = STATE.RUT_FIGHTING;
          return;
        }
      }
      if (this.energy <= 5) {
        this.state = STATE.ROAMING;
        this._targetAnimal = null;
      }
    }
  }

  _decidDoeRutState(allAnimals) {
    // Does watch fights if nearby, but FLEE if chased
    let nearestFight = null;
    let nearestChaser = null;
    let minFightDist = 30;
    let minChaseDist = 40; // Increased distance

    allAnimals.forEach(a => {
      if (a.species !== 'Deer' || a.isDead) return;
      const d = dist2D(this.position, a.position);
      
      if (a.isBuck) {
        if (a.state === STATE.RUT_FIGHTING && d < minFightDist) {
          minFightDist = d;
          nearestFight = a;
        }
        // Check if ANY buck is chasing her (or just nearby and in rut)
        if (a.state === STATE.RUT_CHASING && d < minChaseDist) {
          minChaseDist = d;
          nearestChaser = a;
        }
      }
    });

    if (nearestChaser) {
      this.state = STATE.FLEEING;
      this._setFleeTarget(nearestChaser.position);
    } else if (nearestFight) {
      this.state = STATE.RUT_WATCHING;
      this._targetAnimal = nearestFight;
    } else if (this.state === STATE.RUT_WATCHING || this.state === STATE.FLEEING) {
      // Slow transition back to roaming if no one is nearby
      if (Math.random() < 0.05) this.state = STATE.ROAMING;
    }
  }

  _executeState(dt, playerPos) {
    if (this.state === STATE.RUT_FIGHTING) {
      this.energy = Math.max(0, this.energy - dt * 2.0);

      if (this._targetAnimal && !this._targetAnimal.isDead) {
        const dx = this._targetAnimal.position.x - this.position.x;
        const dz = this._targetAnimal.position.z - this.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (!this._fightAnchor && dist > 2.5) {
          // Approach phase — close the gap
          this._moveToTarget(dt, this._targetAnimal.position, 2.5, this.speed * 0.8);
        } else {
          // Lock phase — establish anchor and orbit angle on first entry
          if (!this._fightAnchor) {
            this._fightAnchor = new THREE.Vector3(
              (this.position.x + this._targetAnimal.position.x) * 0.5,
              0,
              (this.position.z + this._targetAnimal.position.z) * 0.5,
            );
            const ax = this.position.x - this._fightAnchor.x;
            const az = this.position.z - this._fightAnchor.z;
            this._orbitAngle  = Math.atan2(az, ax);
            this._orbitRadius = Math.max(Math.sqrt(ax*ax + az*az), 0.8);
          }

          // Orbit around anchor at a slow walking pace (~0.4 rad/s)
          this._orbitAngle += 0.4 * dt;
          this.position.x = this._fightAnchor.x + Math.cos(this._orbitAngle) * this._orbitRadius;
          this.position.z = this._fightAnchor.z + Math.sin(this._orbitAngle) * this._orbitRadius;
          this.position.y = this.terrain.getHeightAt(this.position.x, this.position.z);

          // Face opponent, headbutt oscillation on x-axis
          if (this.mesh) {
            this.mesh.rotation.y = Math.atan2(dx, dz);
            this.mesh.rotation.x = Math.sin(Date.now() * 0.008) * 0.2;
          }
        }
      } else {
        this.state = STATE.ROAMING;
      }
      return; // never fall through to super for RUT_FIGHTING
    }

    if (this.state === STATE.RUT_CHASING) {
      this.energy = Math.max(0, this.energy - dt * 1.0);
    }

    // Tick fight cooldown and clear exhausted flag once it expires
    if (this._fightCooldown > 0) {
      this._fightCooldown = Math.max(0, this._fightCooldown - dt);
    }
    if (this._exhausted && this._fightCooldown <= 0) {
      this._exhausted = false;
    }

    if (this.isRutting && this.state === STATE.ROAMING) {
      const speed = this._exhausted ? this.speed * 0.25 : this.speed * 1.5;
      this._moveAlongTrail(dt, speed);
    } else {
      super._executeState(dt, playerPos);
    }
  }

  _moveAlongTrail(dt, spd = null) {
    const wps = this.trailSystem.waypoints;
    if (!wps.length) return;

    if (this._waypointIdx >= this._waypointPath.length) {
      const cur = this.trailSystem.nearestWaypoint(this.position.x, this.position.z);
      this._planTrailPath(cur);
      return;
    }

    const wpIdx = this._waypointPath[this._waypointIdx];
    const wp = wps[wpIdx];
    const target = new THREE.Vector3(wp.x, 0, wp.z);
    const arrived = this._moveToTarget(dt, target, 3.0, spd || this.speed);
    if (arrived) this._waypointIdx++;
  }
}
