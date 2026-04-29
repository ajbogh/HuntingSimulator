import * as THREE from 'three';
import { randRange, dist2D, clamp, angleDiff, lerpAngle } from '../utils/MathUtils.js';

// State enum
export const STATE = {
  ROAMING:      'ROAMING',
  EATING:       'EATING',
  DRINKING:     'DRINKING',
  BEDDED:       'BEDDED',
  ALERT:        'ALERT',
  FLEEING:      'FLEEING',
  DEAD:         'DEAD',
  RUT_FIGHTING: 'RUT_FIGHTING',
  RUT_CHASING:  'RUT_CHASING',
  RUT_WATCHING: 'RUT_WATCHING',
  HUNTING:      'HUNTING',
  STALKING:     'STALKING',
  POUNCING:     'POUNCING',
};

const AI_TICK = 0.25; // seconds between AI decisions

export class Animal {
  constructor(scene, terrain, trailSystem, waterSystem, plantSystem, treeSystem, rockSystem, audio, species, stats) {
    this.scene       = scene;
    this.terrain     = terrain;
    this.trailSystem = trailSystem;
    this.waterSystem = waterSystem;
    this.plantSystem = plantSystem;
    this.treeSystem  = treeSystem;
    this.rockSystem  = rockSystem;
    this.audio       = audio;
    this.species     = species;

    // Stats (set by subclass)
    this.maxHP       = stats.hp;
    this.hp          = stats.hp;
    this.speed       = stats.speed;
    this.sightAngle  = stats.sightAngle * (Math.PI / 180); // half-angle rad
    this.sightRange  = stats.sightRange;
    this.smellRadius = stats.smellRadius;
    this.hearRadius  = stats.hearRadius;

    // AI
    this.state       = STATE.ROAMING;
    this._aiTimer    = Math.random() * AI_TICK;
    this._stateTimer = 0;
    this._hunger     = 0.3 + Math.random() * 0.4;
    this._thirst     = 0.2 + Math.random() * 0.4;
    this.energy      = 80 + Math.random() * 20; // 0..100
    this._target     = null; // THREE.Vector3 move target
    this._targetAnimal = null; // For RUT states
    this._alertTimer = 0;
    this._fleeTimer  = 0;
    this._waypointPath = [];
    this._waypointIdx  = 0;
    this._wpOffset     = new THREE.Vector2(); // stable offset for trail waypoints

    // Footprint / scat tracking
    this._lastFootprintPos = null;
    this._scatTimer = 30 + Math.random() * 120;

    // Mesh (built by subclass via _buildMesh)
    this.mesh  = null;  // THREE.Group
    this.position = new THREE.Vector3();
    this._velocity = new THREE.Vector3();
    this._targetRotY = 0;
    this._currentRotY = 0;

    // Bounding sphere (used for weapon hits)
    // _sphereYOffset: how far above ground the sphere centre sits — override per species
    this._sphereYOffset = 1.0;
    this.boundingSphere = { center: new THREE.Vector3(), radius: 1.2 };
  }

  get isDead() { return this.state === STATE.DEAD; }

  /** Spawn at world position (x, z). */
  spawnAt(x, z) {
    const h = this.terrain.getHeightAt(x, z);
    this.position.set(x, h, z);
    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.scene.add(this.mesh);
    }
    // Start on a trail
    const wp = this.trailSystem.nearestWaypoint(x, z);
    this._planTrailPath(wp);
  }

  _planTrailPath(fromIdx) {
    const count = this.trailSystem.waypoints.length;
    if (count === 0) return;
    const toIdx = Math.floor(Math.random() * count);
    this._waypointPath = this.trailSystem.findPath(fromIdx, toIdx);
    this._waypointIdx  = 0;
  }

  /** Called every frame. */
  update(dt, playerPos, playerNoiseLevel, windDir, dayTime, allAnimals, playerYaw = 0) {
    if (this.isDead) return;

    // Needs
    this._hunger  = clamp(this._hunger  + dt * 0.002, 0, 1);
    this._thirst  = clamp(this._thirst  + dt * 0.003, 0, 1);
    
    // Energy recovery: 1 point per second
    if (this.state !== STATE.RUT_FIGHTING && this.state !== STATE.RUT_CHASING && this.state !== STATE.FLEEING) {
      this.energy = clamp(this.energy + dt * 1.0, 0, 100);
    }

    // AI tick
    this._aiTimer -= dt;
    if (this._aiTimer <= 0) {
      this._aiTimer = AI_TICK + (Math.random() - 0.5) * 0.05;
      this._decidState(playerPos, playerNoiseLevel, windDir, dayTime, allAnimals);
    }

    // Pre-sync mesh to current position before movement logic
    if (this.mesh) {
      this.mesh.position.copy(this.position);
    }

    this._executeState(dt, playerPos);

    // Apply smooth rotation lerp
    if (this.mesh) {
      // Rotation lerp speed (10) is decoupled from movement steering for extra stability
      this._currentRotY = lerpAngle(this._currentRotY, this._targetRotY, 1 - Math.exp(-10 * dt));
      this.mesh.rotation.y = this._currentRotY;
      
      // Update collision volume based on mesh (for visual consistency)
      this.boundingSphere.center.copy(this.mesh.position);
      this.boundingSphere.center.y += this._sphereYOffset;
    }
  }

  // ── Sense checks ─────────────────────────────────────────────────
  _canSeePlayer(playerPos) {
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.position);
    const dist = toPlayer.length();
    if (dist > this.sightRange) return false;
    toPlayer.normalize();
    const forward = new THREE.Vector3(
      Math.sin(this._currentRotY), 0,
      Math.cos(this._currentRotY),
    );
    const dot = forward.dot(toPlayer);
    return dot >= Math.cos(this.sightAngle);
  }

  _canSmellPlayer(playerPos, windDir) {
    const dist = dist2D(this.position, playerPos);
    if (dist > this.smellRadius) return false;
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.position).normalize();
    const dot = toPlayer.x * windDir.x + toPlayer.z * windDir.z;
    return dot > Math.cos(Math.PI / 4); // within 45° of wind direction
  }

  _canHearPlayer(playerPos, noiseLevel) {
    const dist = dist2D(this.position, playerPos);
    const effective = noiseLevel * this.hearRadius;
    return dist < effective;
  }

  _detectsPlayer(playerPos, noiseLevel, windDir) {
    return this._canSeePlayer(playerPos)
        || this._canSmellPlayer(playerPos, windDir)
        || this._canHearPlayer(playerPos, noiseLevel);
  }

  // ── State machine ─────────────────────────────────────────────────
  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    // Detect player
    if (this.state !== STATE.FLEEING && this.state !== STATE.RUT_FIGHTING && this.state !== STATE.RUT_CHASING) {
      if (this._detectsPlayer(playerPos, noiseLevel, windDir)) {
        const dist = dist2D(this.position, playerPos);
        if (this.state !== STATE.ALERT && this.state !== STATE.FLEEING) {
          this.state = STATE.ALERT;
          this._alertTimer = 0;
          this._playAlertSound();
        }
        if (dist < this.sightRange * 0.5) {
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
        if (this._alertTimer > 20) this.state = STATE.ROAMING;
        break;

      case STATE.FLEEING:
        this._fleeTimer += AI_TICK;
        if (this._fleeTimer > 8 && !this._detectsPlayer(playerPos, noiseLevel, windDir)) {
          this.state = STATE.ALERT;
          this._alertTimer = 0;
        }
        break;

      case STATE.ROAMING:
        // Check needs
        if (this._hunger > 0.6) {
          const patch = this.plantSystem.nearestPatch(this.position.x, this.position.z, 150);
          if (patch) { this.state = STATE.EATING; this._target = new THREE.Vector3(patch.x, 0, patch.z); return; }
        }
        if (this._thirst > 0.7) {
          const dz = this.waterSystem.nearestDrinkingZone(this.position.x, this.position.z, 200);
          if (dz) { this.state = STATE.DRINKING; this._target = new THREE.Vector3(dz.x, 0, dz.z); return; }
        }
        // Dusk bedding (dayTime 0.75 = dusk)
        if (dayTime > 0.7 && dayTime < 0.9 && Math.random() < 0.15) {
          this.state = STATE.BEDDED;
        }
        break;

      case STATE.EATING:
        this._hunger -= 0.01;
        if (this._hunger <= 0.2 || Math.random() < 0.02) this.state = STATE.ROAMING;
        // Emit scat occasionally
        this._scatTimer -= AI_TICK;
        if (this._scatTimer <= 0) {
          this._scatTimer = 60 + Math.random() * 180;
          this._emitScat();
        }
        break;

      case STATE.DRINKING:
        this._thirst -= 0.015;
        if (this._thirst <= 0.1 || Math.random() < 0.03) this.state = STATE.ROAMING;
        break;

      case STATE.BEDDED:
        // Wake at dawn (dayTime < 0.2 or > 0.9)
        if (dayTime < 0.2 || dayTime > 0.9) this.state = STATE.ROAMING;
        if (this._hunger > 0.8 || this._thirst > 0.85) this.state = STATE.ROAMING;
        break;
      
      case STATE.RUT_FIGHTING:
      case STATE.RUT_CHASING:
        if (this._targetAnimal && this._targetAnimal.isDead) {
          this.state = STATE.ROAMING;
          this._targetAnimal = null;
        }
        break;
    }
  }

  _executeState(dt, playerPos) {
    switch (this.state) {
      case STATE.ROAMING:     this._moveAlongTrail(dt); break;
      case STATE.EATING:      this._moveToTarget(dt, this._target, 1.5); break;
      case STATE.DRINKING:    this._moveToTarget(dt, this._target, 2.0); break;
      case STATE.ALERT:       this._facePlayer(playerPos); break;
      case STATE.FLEEING:     this._moveToTarget(dt, this._target, 5.0, this.speed * 1.5); break;
      case STATE.BEDDED:      break;
      case STATE.DEAD:        break;
      case STATE.RUT_CHASING: 
        if (this._targetAnimal && !this._targetAnimal.isDead) {
          this._moveToTarget(dt, this._targetAnimal.position, 1.5, this.speed * 1.4);
        } else {
          this.state = STATE.ROAMING;
        }
        break;
      case STATE.RUT_FIGHTING:
        if (this._targetAnimal && !this._targetAnimal.isDead) {
          const reached = this._moveToTarget(dt, this._targetAnimal.position, 2.0, this.speed * 0.8);
          if (reached) {
            // "Fighting" animation - just oscillate slightly or headbutt
            if (this.mesh) {
              this.mesh.rotation.x = Math.sin(Date.now() * 0.01) * 0.2;
            }
          }
        } else {
          this.state = STATE.ROAMING;
        }
        break;
    }
  }

  _moveAlongTrail(dt) {
    const wps = this.trailSystem.waypoints;
    if (!wps.length) return;

    if (this._waypointIdx >= this._waypointPath.length) {
      // Reached destination — pick a new trail
      const cur = this.trailSystem.nearestWaypoint(this.position.x, this.position.z);
      this._planTrailPath(cur);
      return;
    }

    const wpIdx = this._waypointPath[this._waypointIdx];
    const wp = wps[wpIdx];
    
    // Calculate stable target once per waypoint
    const target = new THREE.Vector3(
      wp.x + this._wpOffset.x,
      0,
      wp.z + this._wpOffset.y
    );
    
    const arrived = this._moveToTarget(dt, target, 3.0, this.speed);
    if (arrived) {
      this._waypointIdx++;
      // Randomize offset for next waypoint
      this._wpOffset.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
    }
  }

  _moveToTarget(dt, target, arriveRadius = 2, spd = null) {
    if (!target) {
        this._velocity.set(0, 0, 0);
        return false;
    }
    
    spd = spd ?? this.speed;
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.sqrt(dx*dx + dz*dz);
    
    // Arrival check
    if (dist < Math.max(arriveRadius, spd * dt * 0.5)) {
        this._velocity.multiplyScalar(0.5); // Brake
        return true;
    }

    // Desired velocity
    const nx = dx / dist;
    const nz = dz / dist;
    const desiredX = nx * spd;
    const desiredZ = nz * spd;

    // Smoothly steer velocity towards desired
    const steerStrength = 1 - Math.exp(-8 * dt);
    this._velocity.x += (desiredX - this._velocity.x) * steerStrength;
    this._velocity.z += (desiredZ - this._velocity.z) * steerStrength;

    const oldX = this.position.x;
    const oldZ = this.position.z;

    this.position.x += this._velocity.x * dt;
    this.position.z += this._velocity.z * dt;

    // Check water/boundaries
    const isWater = this.waterSystem.isUnderwater(this.position.x, this.position.z);
    const half = (this.terrain.size * 0.5) - 10;
    const outOfBounds = this.position.x < -half || this.position.x > half || this.position.z < -half || this.position.z > half;

    if ((isWater && this.species !== 'Moose') || outOfBounds) {
      this.position.x = oldX;
      this.position.z = oldZ;
      this._velocity.set(0, 0, 0);
      return true;
    }

    // Resolve static collisions
    if (this.treeSystem) this.treeSystem.resolveCollision(this.position);
    if (this.rockSystem) this.rockSystem.rockData && this.rockSystem.resolveCollision(this.position);

    // Update target rotation from velocity if moving
    if (this._velocity.lengthSq() > 0.01) {
        this._targetRotY = Math.atan2(this._velocity.x, this._velocity.z);
    }

    // Terrain follow
    const h = this.terrain.getHeightAt(this.position.x, this.position.z);
    this.position.y = h;

    if (this.species === 'Moose' && isWater) {
      const depth = this.waterSystem.waterLevel - h;
      this.position.y = this.waterSystem.waterLevel - depth * 0.5;
    }

    if (this.mesh) {
        this.mesh.position.copy(this.position);
    }
    return false;
  }

  _facePlayer(playerPos) {
    if (!this.mesh) return;
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    this._targetRotY = Math.atan2(dx, dz);
  }

  _setFleeTarget(playerPos) {
    // Move directly away from player/source
    const dx = this.position.x - playerPos.x;
    const dz = this.position.z - playerPos.z;
    const len = Math.sqrt(dx*dx + dz*dz) || 1;
    const dist = 60 + Math.random() * 40;
    
    const half = (this.terrain.size * 0.5) - 20;
    let tx = this.position.x + (dx/len) * dist;
    let tz = this.position.z + (dz/len) * dist;

    // Bounce target back into map bounds
    if (tx < -half || tx > half) tx = -tx * 0.5;
    if (tz < -half || tz > half) tz = -tz * 0.5;

    this._target = new THREE.Vector3(
      clamp(tx, -half, half),
      0,
      clamp(tz, -half, half),
    );
  }

  takeDamage(dmg, weaponType) {
    this.hp -= dmg;
    if (this.hp <= 0) this._die();
    else {
      this.state = STATE.FLEEING;
      this._fleeTimer = 0;
    }
  }

  getMaxShotgunRange(baseRange) {
    return baseRange;
  }

  _die() {
    this.state = STATE.DEAD;
    if (this.mesh) {
      // Tip over
      this.mesh.rotation.z = Math.PI / 2;
      this.mesh.position.y = this.terrain.getHeightAt(this.position.x, this.position.z);
    }
  }

  _emitScat() { /* called by AnimalManager */ }

  _playAlertSound() {
    if (!this.audio) return;
    switch (this.species) {
      case 'Deer':   this.audio.playDeerSnort();  break;
      case 'Elk':    this.audio.playElkBugle();   break;
      case 'Bear':   this.audio.playBearGrowl();  break;
      case 'Moose':  this.audio.playMooseCall();  break;
      case 'Coyote': this.audio.playCoyoteHowl(); break;
      case 'Roadrunner': this.audio.playRoadrunnerBeep(); break;
    }
  }

  dispose() {
    if (this.mesh) this.scene.remove(this.mesh);
  }
}
