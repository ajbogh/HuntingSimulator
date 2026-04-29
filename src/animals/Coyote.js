import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 1, speed: 8.5, sightAngle: 140, sightRange: 70,
  smellRadius: 150, hearRadius: 100,
};

export class Coyote extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Coyote', STATS);
    this.boundingSphere.radius = 0.6;
    this._sphereYOffset = 0.5;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xA68064 }); // Sandy brown
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.8), mat);
    body.position.y = 0.5;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat);
    head.position.set(0, 0.75, 0.45);
    group.add(head);

    // Snout (pointed)
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.2), darkMat);
    snout.position.set(0, 0.7, 0.6);
    group.add(snout);

    // Ears (pointed)
    [-0.08, 0.08].forEach(side => {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.02), mat);
        ear.position.set(side, 0.9, 0.4);
        group.add(ear);
    });

    // Tail (bushy)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.4), mat);
    tail.position.set(0, 0.6, -0.5);
    tail.rotation.x = -0.4;
    group.add(tail);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.04, 0.03, 0.5, 6);
    [[-0.1, 0.25, 0.25], [0.1, 0.25, 0.25], [-0.1, 0.25, -0.25], [0.1, 0.25, -0.25]]
    .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(x, y, z);
        group.add(leg);
    });

    this.mesh = group;
  }

  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    // Detect player
    if (this.state !== STATE.FLEEING && this.state !== STATE.HUNTING) {
        if (this._detectsPlayer(playerPos, noiseLevel, windDir)) {
          const dist = dist2D(this.position, playerPos);
          if (dist < this.sightRange * 0.4) {
            this.state = STATE.FLEEING;
            this._fleeTimer = 0;
            this._setFleeTarget(playerPos);
            return;
          }
        }
    }

    // Check for prey if roaming
    if (this.state === STATE.ROAMING) {
        const prey = allAnimals.find(a => 
            (a.species === 'Rabbit' || a.species === 'Roadrunner') && 
            !a.isDead && 
            dist2D(this.position, a.position) < 60
        );
        if (prey) {
            this.state = STATE.HUNTING;
            this._targetAnimal = prey;
            return;
        }
    }

    super._decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals);
  }

  _executeState(dt, playerPos) {
    if (this.state === STATE.HUNTING) {
      if (!this._targetAnimal || this._targetAnimal.isDead) {
        this.state = STATE.ROAMING;
        this._targetAnimal = null;
        return;
      }
      
      const reached = this._moveToTarget(dt, this._targetAnimal.position, 1.2, this.speed * 1.5);
      if (reached) {
        if (this._targetAnimal.species === 'Rabbit') {
            // Kill rabbit
            this._targetAnimal.takeDamage(10, 'Natural');
            this.state = STATE.ROAMING;
            this._targetAnimal = null;
        } else {
            // Failed to catch roadrunner (it's faster), just keep trying or give up if too far
            if (dist2D(this.position, this._targetAnimal.position) > 20) {
                this.state = STATE.ROAMING;
                this._targetAnimal = null;
            }
        }
      }
      return;
    }
    
    super._executeState(dt, playerPos);
  }
}
