import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 1, speed: 4, sightAngle: 150, sightRange: 60,
  smellRadius: 120, hearRadius: 80,
};

export class Deer extends Animal {
  constructor(scene, terrain, trail, water, plants, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, audio, 'Deer', STATS);
    this.mapConfig = mapConfig;
    this.isRutting = mapConfig?.isRutting || false;
    this.isBuck = Math.random() > 0.5;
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
    // If fighting, check energy
    if (this.state === STATE.RUT_FIGHTING) {
      if (this.energy <= 0) {
        this.state = STATE.ROAMING;
        this._targetAnimal = null;
        return;
      }
      if (this._targetAnimal && (this._targetAnimal.energy <= 0 || this._targetAnimal.isDead || this._targetAnimal.state !== STATE.RUT_FIGHTING)) {
        this.state = STATE.ROAMING; 
        this._targetAnimal = null;
        return;
      }
    }

    if (this.state !== STATE.RUT_FIGHTING && this.state !== STATE.RUT_CHASING) {
      // Roaming/Looking
      let nearestDoe = null;
      let nearestBuck = null;
      let minDistDoe = 150;
      let minDistBuck = 120;

      allAnimals.forEach(a => {
        if (a === this || a.species !== 'Deer' || a.isDead) return;
        const d = dist2D(this.position, a.position);
        if (a.isBuck) {
          if (d < minDistBuck) {
            minDistBuck = d;
            nearestBuck = a;
          }
        } else {
          if (d < minDistDoe) {
            minDistDoe = d;
            nearestDoe = a;
          }
        }
      });

      // FIGHT PRIORITY: Try to fight if energy > 50
      if (nearestBuck && this.energy > 50) {
        // Find if he is already fighting.
        const isHeFighting = nearestBuck.state === STATE.RUT_FIGHTING;
        const isHisTargetSomeoneElse = isHeFighting && nearestBuck._targetAnimal && nearestBuck._targetAnimal !== this;
        
        // If he is available (not fighting someone else)
        if (!isHisTargetSomeoneElse) {
          this._targetAnimal = nearestBuck;
          this.state = STATE.RUT_FIGHTING;
          // Mutual fight initiation
          if (nearestBuck.state !== STATE.RUT_FIGHTING) {
            nearestBuck._targetAnimal = this;
            nearestBuck.state = STATE.RUT_FIGHTING;
          }
          return;
        }
      }

      // CHASE PRIORITY: Only if we didn't find a buck or he was busy
      if (nearestDoe && this.energy > 30) {
        this._targetAnimal = nearestDoe;
        this.state = STATE.RUT_CHASING;
        return;
      }
      
      this.state = STATE.ROAMING;
    } else if (this.state === STATE.RUT_CHASING) {
      // If a buck is nearby while chasing, maybe drop the chase and fight?
      if (this.energy > 60 && Math.random() < 0.2) {
         let nearbyBuck = allAnimals.find(a => a !== this && a.species === 'Deer' && a.isBuck && !a.isDead && dist2D(this.position, a.position) < 30);
         if (nearbyBuck && nearbyBuck.state !== STATE.RUT_FIGHTING) {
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
    // Energy consumption
    if (this.state === STATE.RUT_FIGHTING) {
      this.energy = Math.max(0, this.energy - dt * 2.0); // 1 pt per 0.5s
    } else if (this.state === STATE.RUT_CHASING) {
      this.energy = Math.max(0, this.energy - dt * 1.0); // 1 pt per sec
    }

    if (this.isRutting && this.state === STATE.ROAMING) {
      // Roam faster during rut
      this._moveAlongTrail(dt, this.speed * 1.5);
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
