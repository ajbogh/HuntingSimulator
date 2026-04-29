import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 1, speed: 10, sightAngle: 120, sightRange: 50,
  smellRadius: 20, hearRadius: 60,
};

export class Roadrunner extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Roadrunner', STATS);
    this.boundingSphere.radius = 0.4;
    this._sphereYOffset = 0.3;
    this._peckTimer = 0;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x5a4d41 });
    const featherMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
    const beakMat = new THREE.MeshLambertMaterial({ color: 0x8b7d6b });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.4), bodyMat);
    body.position.y = 0.3;
    group.add(body);

    // Tail (long and horizontal)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.5), featherMat);
    tail.position.set(0, 0.35, -0.4);
    tail.rotation.x = 0.1;
    group.add(tail);

    // Neck
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.08), bodyMat);
    neck.position.set(0, 0.45, 0.15);
    neck.rotation.x = -0.3;
    group.add(neck);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), bodyMat);
    head.position.set(0, 0.6, 0.25);
    group.add(head);

    // Beak
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.2), beakMat);
    beak.position.set(0, 0.6, 0.38);
    group.add(beak);

    // Legs (2)
    const legGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4);
    const legPositions = [[-0.05, 0.15, 0.05], [0.05, 0.15, 0.05]];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, beakMat);
      leg.position.set(x, y, z);
      group.add(leg);
    });

    this.mesh = group;
  }

  _decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals) {
    if (this.state === STATE.DEAD) return;

    // Run from coyotes
    const coyote = allAnimals.find(a => a.species === 'Coyote' && !a.isDead && dist2D(this.position, a.position) < 30);
    if (coyote) {
        this.state = STATE.FLEEING;
        this._target = new THREE.Vector3().subVectors(this.position, coyote.position).normalize().multiplyScalar(40).add(this.position);
        return;
    }

    super._decidState(playerPos, noiseLevel, windDir, dayTime, allAnimals);
    
    // Custom eating behavior (pecking)
    if (this.state === STATE.ROAMING && Math.random() < 0.05) {
        this.state = STATE.EATING;
        this._peckTimer = 2 + Math.random() * 3;
    }
  }

  _executeState(dt, playerPos) {
    if (this.state === STATE.EATING) {
        this._peckTimer -= dt;
        if (this.mesh) {
            this.mesh.rotation.x = Math.sin(Date.now() * 0.01) * 0.5;
        }
        if (this._peckTimer <= 0) {
            this.state = STATE.ROAMING;
            if (this.mesh) this.mesh.rotation.x = 0;
        }
        return;
    }
    
    super._executeState(dt, playerPos);
  }
}
