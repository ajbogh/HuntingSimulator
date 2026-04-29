import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { randRange, dist2D, clamp } from '../utils/MathUtils.js';

export const DUCK_STATE = {
  ...STATE,
  FLYING_IN:  'FLYING_IN',
  FLYING_OUT: 'FLYING_OUT',
  SWIMMING:   'SWIMMING',
  LANDING:    'LANDING',
  TAKEOFF:    'TAKEOFF',
};

const STATS = {
  hp: 1, speed: 2, sightAngle: 180, sightRange: 40,
  smellRadius: 0, hearRadius: 50,
};

export class Duck extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Duck', STATS);
    this.mapConfig = mapConfig;
    this.state = DUCK_STATE.FLYING_IN;
    this.flySpeed = 12;
    this.swimSpeed = 1.5;
    this._flyHeight = 15 + Math.random() * 10;
    this._target = new THREE.Vector3();
    this._quackTimer = 5 + Math.random() * 10;
    this._sphereYOffset = 0.2;
    this.boundingSphere.radius = 0.5;
    this._buildMesh();
  }

  spawnAt(x, z, isOutside = false, playerPos = null, playerNoise = 0) {
    if (isOutside) {
        // Spawn far away and fly in
        this.position.set(x, this._flyHeight, z);
        const dz = this.waterSystem.nearestDrinkingZone(0, 0, 500);
        
        // If player is still, occasionally land near player
        if (playerPos && playerNoise < 0.1 && Math.random() < 0.3) {
            this._target.set(playerPos.x + randRange(-15, 15), this.waterSystem.waterLevel, playerPos.z + randRange(-15, 15));
        } else if (dz) {
            this._target.set(dz.x + randRange(-5, 5), this.waterSystem.waterLevel, dz.z + randRange(-5, 5));
        } else {
            this._target.set(0, this.waterSystem.waterLevel, 0);
        }
        this.state = DUCK_STATE.FLYING_IN;
    } else {
        const h = this.waterSystem.waterLevel;
        this.position.set(x, h, z);
        this.state = DUCK_STATE.SWIMMING;
        this._target.set(x + randRange(-10, 10), h, z + randRange(-10, 10));
    }
    
    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.scene.add(this.mesh);
    }
  }

  _buildMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4a5d23 }); // Mallard green-ish
    const headMat = new THREE.MeshLambertMaterial({ color: 0x2e8b57 });
    const beakMat = new THREE.MeshLambertMaterial({ color: 0xffd700 });

    // Body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.2, 4, 8), bodyMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), headMat);
    head.position.set(0, 0.15, 0.25);
    group.add(head);

    // Beak
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.12), beakMat);
    beak.position.set(0, 0.12, 0.38);
    group.add(beak);

    // Wings (simple planes for now)
    const wingGeo = new THREE.PlaneGeometry(0.6, 0.3);
    const wingMat = new THREE.MeshLambertMaterial({ color: 0x6b4226, side: THREE.DoubleSide });
    this.leftWing = new THREE.Mesh(wingGeo, wingMat);
    this.leftWing.position.set(-0.25, 0.1, 0);
    this.leftWing.rotation.y = Math.PI / 2;
    group.add(this.leftWing);

    this.rightWing = new THREE.Mesh(wingGeo, wingMat);
    this.rightWing.position.set(0.25, 0.1, 0);
    this.rightWing.rotation.y = -Math.PI / 2;
    group.add(this.rightWing);

    this.mesh = group;
  }

  update(dt, playerPos, playerNoiseLevel, windDir, dayTime, allAnimals) {
    if (this.isDead) return;

    // Quack
    this._quackTimer -= dt;
    if (this._quackTimer <= 0) {
        this._quackTimer = 10 + Math.random() * 20;
        if (this.audio && dist2D(this.position, playerPos) < 100) {
            this.audio.playQuack();
        }
    }

    // AI decisions
    this._aiTimer -= dt;
    if (this._aiTimer <= 0) {
      this._aiTimer = 0.5;
      this._decidDuckState(playerPos, playerNoiseLevel, windDir);
    }

    this._executeDuckState(dt, playerPos);

    // Animate wings if flying
    if (this.mesh && (this.state.includes('FLYING') || this.state === DUCK_STATE.TAKEOFF || this.state === DUCK_STATE.LANDING)) {
        const wingSpeed = 15;
        const wingAngle = Math.sin(Date.now() * 0.001 * wingSpeed) * 0.8;
        this.leftWing.rotation.z = wingAngle;
        this.rightWing.rotation.z = -wingAngle;
    } else if (this.mesh) {
        this.leftWing.rotation.z = 0.2;
        this.rightWing.rotation.z = -0.2;
    }

    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.boundingSphere.center.copy(this.position);
      this.boundingSphere.center.y += this._sphereYOffset;
    }
  }

  _decidDuckState(playerPos, noiseLevel, windDir) {
    const dist = dist2D(this.position, playerPos);
    const isMoving = noiseLevel > 0;

    // Fly away logic based on movement and distance
    if (this.state === DUCK_STATE.SWIMMING || this.state === DUCK_STATE.LANDING) {
        let shouldFly = false;
        
        if (isMoving) {
            if (dist < 5.0) {
                // Any movement within 15 feet (5m) scares them
                shouldFly = true;
            } else if (noiseLevel > 0.3 && dist < 25.0) {
                // Normal walking scares them within 25m
                shouldFly = true;
            } else if (noiseLevel > 0.8 && dist < 50.0) {
                // Sprinting scares them within 50m
                shouldFly = true;
            }
        }

        if (shouldFly) {
            this.state = DUCK_STATE.TAKEOFF;
            // Fly much further away to reach despawn zone
            const angle = Math.atan2(this.position.z - playerPos.z, this.position.x - playerPos.x) + randRange(-0.5, 0.5);
            this._target.set(
                Math.cos(angle) * 800,
                this._flyHeight,
                Math.sin(angle) * 800
            );
            return;
        }
    }

    if (this.state === DUCK_STATE.SWIMMING) {
        if (Math.random() < 0.05) {
            // New swim target
            this._target.set(
                this.position.x + randRange(-15, 15),
                this.waterSystem.waterLevel,
                this.position.z + randRange(-15, 15)
            );
        }
        // Occasionally fly out of map
        if (Math.random() < 0.005) {
            this.state = DUCK_STATE.TAKEOFF;
            // Fly much further out to ensure it hits despawn zone
            const angle = Math.random() * Math.PI * 2;
            this._target.set(Math.cos(angle) * 800, this._flyHeight, Math.sin(angle) * 800);
        }
    }
  }

  _executeDuckState(dt, playerPos) {
    switch (this.state) {
        case DUCK_STATE.FLYING_IN:
            if (this._moveToTarget(dt, this._target, 5, this.flySpeed)) {
                this.state = DUCK_STATE.LANDING;
            }
            break;
        case DUCK_STATE.LANDING:
            const landed = this._moveToTarget(dt, this._target, 0.5, this.flySpeed * 0.5);
            if (landed) this.state = DUCK_STATE.SWIMMING;
            break;
        case DUCK_STATE.SWIMMING:
            // Stay in water
            if (!this.waterSystem.isUnderwater(this.position.x, this.position.z)) {
                // Head back to water
                const dz = this.waterSystem.nearestDrinkingZone(this.position.x, this.position.z, 200);
                if (dz) this._target = new THREE.Vector3(dz.x, this.waterSystem.waterLevel, dz.z);
            }
            this._moveToTarget(dt, this._target, 1.0, this.swimSpeed);
            break;
        case DUCK_STATE.TAKEOFF:
            const offGround = this._moveToTarget(dt, this._target, 2.0, this.flySpeed * 0.7);
            if (offGround) this.state = DUCK_STATE.FLYING_OUT;
            break;
        case DUCK_STATE.FLYING_OUT:
            this._moveToTarget(dt, this._target, 5, this.flySpeed);
            // Re-spawn if far away instead of dying
            if (dist2D(this.position, new THREE.Vector3(0,0,0)) > 550) {
                const side = Math.random() < 0.5 ? 1 : -1;
                const rx = randRange(350, 450) * side;
                const rz = randRange(-450, 450);
                // Reset to "flying in" state
                this.spawnAt(rx, rz, true); 
            }
            break;
    }
  }

  // Override to handle flying (ignore terrain height)
  _moveToTarget(dt, target, arriveRadius = 2, spd = null) {
    if (!target) return false;
    spd = spd ?? this.speed;
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const dz = target.z - this.position.z;
    const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
    if (dist < arriveRadius) return true;
    if (dist < 0.001) return true; // Avoid division by zero

    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;

    this.position.x += nx * spd * dt;
    this.position.y += ny * spd * dt;
    this.position.z += nz * spd * dt;

    if (this.mesh) {
        this.mesh.rotation.y = Math.atan2(nx, nz);
        // Tilt mesh up/down based on ny
        this.mesh.rotation.x = -ny * 0.5;
    }
    return false;
  }

  get isInAir() {
    return this.state.includes('FLYING') || this.state === DUCK_STATE.TAKEOFF || this.state === DUCK_STATE.LANDING;
  }

  getMaxShotgunRange(baseRange) {
    return this.isInAir ? 100 : baseRange;
  }

  takeDamage(dmg, weaponType) {
      // "They only can be killed with a shotgun while flying."
      if (weaponType === 'Shotgun' && this.isInAir) {
          super.takeDamage(dmg);
      } else if (!this.isInAir) {
          if (weaponType === 'Shotgun') super.takeDamage(dmg);
      }
  }
}
