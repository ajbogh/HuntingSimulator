import * as THREE from 'three';
import { randRange, dist2D, clamp } from '../utils/MathUtils.js';

class Frog {
  constructor(scene, terrain, audio, waterLevel, x, z) {
    this.scene = scene;
    this.terrain = terrain;
    this.audio = audio;
    this.waterLevel = waterLevel;
    this.alive = true;
    this.jumping = false;
    this._jumpCooldown = 0;
    
    this.position = new THREE.Vector3(x, terrain.getHeightAt(x, z), z);
    this.velocity = new THREE.Vector3();
    this.gravity = -16;
    
    this._buildMesh();
  }

  _buildMesh() {
    this.group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x66cc33 });
    
    // Body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bodyMat);
    body.scale.set(1.2, 0.8, 1.4);
    this.group.add(body);

    // Eyes
    const eyeMat = new THREE.MeshLambertMaterial({ color: 0x000000 });
    const eyeGeo = new THREE.SphereGeometry(0.05, 6, 6);
    [-1, 1].forEach(side => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(side * 0.1, 0.1, 0.15);
        this.group.add(eye);
    });

    // Legs
    this.legs = [];
    const legGeo = new THREE.CapsuleGeometry(0.035, 0.22, 4, 8);
    [-1, 1].forEach(side => {
        const leg = new THREE.Mesh(legGeo, bodyMat);
        leg.position.set(side * 0.15, -0.05, -0.08);
        leg.rotation.x = Math.PI / 3;
        this.group.add(leg);
        this.legs.push(leg);
    });

    this.group.position.copy(this.position);
    this.group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(this.group);

    // Bounding sphere for shooting
    this.boundingSphere = { center: this.position, radius: 0.25 };
  }

  update(dt, playerPos) {
    if (!this.alive) return;

    if (!this.jumping) {
      if (this._jumpCooldown > 0) {
        this._jumpCooldown -= dt;
      } else {
        const d = dist2D(this.position, playerPos);
        if (d < 8) {
          this.jump();
        }
      }
    } else {
      this.velocity.y += this.gravity * dt;
      this.position.x += this.velocity.x * dt;
      this.position.y += this.velocity.y * dt;
      this.position.z += this.velocity.z * dt;
      
      this.group.position.copy(this.position);

      const jumpProgress = clamp((this.velocity.y + 10) / 16, 0, 1);
      this.legs.forEach(leg => {
          leg.scale.y = 1 + jumpProgress * 2.0; 
          leg.rotation.x = (Math.PI / 3) * (1 - jumpProgress); 
      });

      const terrainH = this.terrain.getHeightAt(this.position.x, this.position.z);
      if (this.position.y <= Math.max(terrainH, this.waterLevel)) {
          if (terrainH < this.waterLevel) {
              this.die(true);
          } else {
              this.position.y = terrainH;
              this.group.position.y = terrainH;
              this.jumping = false;
              this.velocity.set(0,0,0);
              this._jumpCooldown = 2.0; // Wait before jumping again
              this.legs.forEach(leg => {
                  leg.scale.y = 1;
                  leg.rotation.x = Math.PI / 3;
              });
          }
      }
    }
  }

  jump() {
    this.jumping = true;
    
    // Always jump towards the nearest water
    let bestDir = new THREE.Vector3(1, 0, 0);
    let lowestH = Infinity;
    
    // Sample terrain in a circle to find the direction to the water
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const tx = this.position.x + Math.cos(angle) * 10;
        const tz = this.position.z + Math.sin(angle) * 10;
        const h = this.terrain.getHeightAt(tx, tz);
        if (h < lowestH) {
            lowestH = h;
            bestDir.set(Math.cos(angle), 0, Math.sin(angle));
        }
    }

    this.velocity.set(
      bestDir.x * 5.5 + (Math.random() - 0.5),
      6 + Math.random() * 2,
      bestDir.z * 5.5 + (Math.random() - 0.5)
    );

    this.group.rotation.y = Math.atan2(bestDir.x, bestDir.z);
  }

  takeDamage(dmg) {
    if (this.alive && !this.isReadyForPickup) {
      this.die(false); // Die without splash (shot)
    }
  }

  die(splash = false) {
    if (splash) {
      this.alive = false;
      if (this.audio) this.audio.playSplash();
      if (this.group) this.scene.remove(this.group);
    } else {
      // Shot death: flip and wait for pickup
      this.isReadyForPickup = true;
      this.jumping = false;
      this.velocity.set(0,0,0);
      
      if (this.group) {
        this.group.rotation.z = Math.PI; // Flip over
        this.group.position.y = this.terrain.getHeightAt(this.position.x, this.position.z) + 0.1;
        
        // Extend legs
        this.legs.forEach(leg => {
          leg.scale.y = 2.5;
          leg.rotation.x = 0;
        });
      }
    }
  }
}

export class FrogSystem {
  constructor(scene, terrain, audio, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.audio = audio;
    this.mapConfig = mapConfig;
    this.frogs = [];
    this._spawnTimer = 0;
    
    if (mapConfig.riverEffect) {
        this._initFrogs();
    }
  }

  _initFrogs() {
    const half = this.terrain.size * 0.5;
    // Moderate number of initial frogs
    for (let i = 0; i < 400; i++) {
        const x = randRange(-half, half);
        const z = randRange(-half, half);
        const h = this.terrain.getHeightAt(x, z);
        // Strict height range: right at the water's edge
        if (h >= this.mapConfig.waterLevel && h < this.mapConfig.waterLevel + 0.3) {
            this.frogs.push(new Frog(this.scene, this.terrain, this.audio, this.mapConfig.waterLevel, x, z));
        }
    }
  }

  update(dt, playerPos) {
    if (!this.mapConfig.riverEffect) return;

    for (let i = this.frogs.length - 1; i >= 0; i--) {
      const f = this.frogs[i];
      if (f.isReadyForPickup) continue;
      
      f.update(dt, playerPos);
      if (!f.alive) {
        this.frogs.splice(i, 1);
      }
    }

    this._spawnTimer += dt;
    // Lower capacity and frequency to prevent overcrowding
    if (this._spawnTimer > 4 && this.frogs.length < 50) {
      this._spawnTimer = 0;
      this._spawnNearPlayer(playerPos);
    }
  }

  _spawnNearPlayer(playerPos) {
    const range = 50;
    for (let i = 0; i < 15; i++) {
        const x = playerPos.x + randRange(-range, range);
        const z = playerPos.z + randRange(-range, range);
        if (!this.terrain.inBounds(x, z)) continue;
        
        const h = this.terrain.getHeightAt(x, z);
        // Only spawn in the very narrow shoreline band
        if (h >= this.mapConfig.waterLevel && h < this.mapConfig.waterLevel + 0.3) {
            if (dist2D({x, z}, playerPos) > 20) {
                this.frogs.push(new Frog(this.scene, this.terrain, this.audio, this.mapConfig.waterLevel, x, z));
                break;
            }
        }
    }
  }

  /** Generic interface for WeaponManager to get all current shootable frogs. */
  getShootables() {
    return this.frogs.filter(f => !f.isReadyForPickup);
  }
}
