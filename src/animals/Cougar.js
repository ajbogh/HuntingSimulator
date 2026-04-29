import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 2, speed: 7, sightAngle: 120, sightRange: 100,
  smellRadius: 180, hearRadius: 120,
};

export class Cougar extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Cougar', STATS);
    this.boundingSphere.radius = 0.8;
    this._sphereYOffset = 0.6;
    this._stalkTimer = 0;
    this._pounceTimer = 0;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xCD853F }); // Tawny/Tan
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 1.2), mat);
    body.position.y = 0.6;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat);
    head.position.set(0, 0.85, 0.65);
    group.add(head);

    // Ears (rounded)
    [-0.1, 0.1].forEach(side => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), mat);
        ear.position.set(side, 1.05, 0.6);
        group.add(ear);
    });

    // Tail (long and heavy)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), mat);
    tail.position.set(0, 0.7, -0.8);
    tail.rotation.x = -0.5;
    group.add(tail);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.6, 6);
    [[-0.15, 0.3, 0.4], [0.15, 0.3, 0.4], [-0.15, 0.3, -0.4], [0.15, 0.3, -0.4]]
    .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(x, y, z);
        group.add(leg);
    });

    this.mesh = group;
  }

  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    // Detect player - cougars are stealthy but will flee if shot or too close
    if (this.state !== STATE.FLEEING) {
        if (this._detectsPlayer(playerPos, noiseLevel, windDir)) {
          const dist = dist2D(this.position, playerPos);
          if (dist < 20) {
            this.state = STATE.FLEEING;
            this._fleeTimer = 0;
            this._setFleeTarget(playerPos);
            return;
          }
        }
    }

    // Check for prey
    if (this.state === STATE.ROAMING) {
        const prey = allAnimals.find(a => 
            (a.species === 'Deer' || a.species === 'Antelope') && 
            !a.isDead && 
            dist2D(this.position, a.position) < 80
        );
        if (prey) {
            this.state = STATE.STALKING;
            this._targetAnimal = prey;
            this._stalkTimer = 10 + Math.random() * 10;
            return;
        }
    }

    super._decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals);
  }

  _executeState(dt, playerPos) {
    if (this.state === STATE.STALKING) {
        if (!this._targetAnimal || this._targetAnimal.isDead) {
            this.state = STATE.ROAMING;
            this._targetAnimal = null;
            return;
        }
        
        const dist = dist2D(this.position, this._targetAnimal.position);
        
        // Move slowly towards prey
        this._moveToTarget(dt, this._targetAnimal.position, 10, this.speed * 0.4);
        
        // Crouch mesh during stalk
        if (this.mesh) this.mesh.position.y = this.terrain.getHeightAt(this.position.x, this.position.z) - 0.2;

        this._stalkTimer -= dt;
        if (dist < 15 || this._stalkTimer <= 0) {
            this.state = STATE.POUNCING;
            this._pounceTimer = 5;
        }
        return;
    }

    if (this.state === STATE.POUNCING) {
        if (!this._targetAnimal || this._targetAnimal.isDead) {
            this.state = STATE.ROAMING;
            this._targetAnimal = null;
            return;
        }

        const reached = this._moveToTarget(dt, this._targetAnimal.position, 1.5, this.speed * 2.5);
        if (reached) {
            // Kill prey
            this._targetAnimal.takeDamage(10, 'Natural');
            // Predator kills are NOT baggable - isReadyForPickup remains false/undefined
            this.state = STATE.ROAMING;
            this._targetAnimal = null;
        }
        
        this._pounceTimer -= dt;
        if (this._pounceTimer <= 0) {
            this.state = STATE.ROAMING;
            this._targetAnimal = null;
        }
        return;
    }

    // Reset mesh height if not stalking
    if (this.mesh && this.state !== STATE.STALKING) {
        this.mesh.position.y = this.terrain.getHeightAt(this.position.x, this.position.z);
    }
    
    super._executeState(dt, playerPos);
  }
}
