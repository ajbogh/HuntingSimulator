import * as THREE from 'three';
import { Animal, STATE } from './Animal.js';
import { dist2D } from '../utils/MathUtils.js';

const STATS = {
  hp: 1, speed: 6, sightAngle: 160, sightRange: 80,
  smellRadius: 130, hearRadius: 90,
};

export class Antelope extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Antelope', STATS);
    this.mapConfig = mapConfig;
    this.boundingSphere.radius = 0.8;
    this._leapTimer = 0;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    // Tan/Light brown body for antelope
    const mat = new THREE.MeshLambertMaterial({ color: 0xD2B48C });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x5a3010 });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 1.0), mat);
    body.position.y = 0.8;
    group.add(body);

    // White belly/rump
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.2, 0.6), whiteMat);
    belly.position.y = 0.65;
    group.add(belly);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat);
    head.position.set(0, 1.15, 0.55);
    group.add(head);

    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.15), darkMat);
    snout.position.set(0, 1.1, 0.7);
    group.add(snout);

    // Legs (4) - thinner than deer
    const legGeo = new THREE.CylinderGeometry(0.04, 0.03, 0.7, 6);
    const legPositions = [
      [-0.15, 0.4, 0.3], [0.15, 0.4, 0.3],
      [-0.15, 0.4, -0.3], [0.15, 0.4, -0.3],
    ];
    legPositions.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(x, y, z);
      group.add(leg);
    });

    // Horns (Pronghorn style)
    const hornMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    [-0.08, 0.08].forEach(side => {
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.3, 4), hornMat);
      horn.position.set(side, 1.4, 0.5);
      horn.rotation.x = -0.2;
      group.add(horn);
    });

    this.mesh = group;
  }

  _executeState(dt, playerPos) {
    super._executeState(dt, playerPos);
    
    // Add leaping effect when fleeing
    if (this.state === STATE.FLEEING && !this.isDead) {
      this._leapTimer += dt * 8;
      // High arching leaps
      const leapY = Math.max(0, Math.sin(this._leapTimer) * 1.5);
      if (this.mesh) {
        this.mesh.position.y += leapY;
        // Tilt forward/backward during leap
        this.mesh.rotation.x = -Math.cos(this._leapTimer) * 0.3;
      }
    } else {
      this._leapTimer = 0;
      if (this.mesh) this.mesh.rotation.x = 0;
    }
  }
}
