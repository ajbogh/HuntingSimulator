import * as THREE from 'three';
import { Animal } from './Animal.js';

const STATS = {
  hp: 1, speed: 8, sightAngle: 180, sightRange: 25,
  smellRadius: 40, hearRadius: 50,
};

export class Rabbit extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Rabbit', STATS);
    this.mapConfig = mapConfig;
    this._sphereYOffset = 0.3;   // rabbit body is low to the ground
    this.boundingSphere.radius = 0.5;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat    = new THREE.MeshLambertMaterial({ color: 0xb8a080 });
    const earMat = new THREE.MeshLambertMaterial({ color: 0xd4b090 });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.35), mat);
    body.position.y = 0.22;
    group.add(body);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 6), mat);
    head.position.set(0, 0.38, 0.2);
    group.add(head);

    // Tall box ears
    [-0.07, 0.07].forEach(side => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.04), earMat);
      ear.position.set(side, 0.58, 0.18);
      group.add(ear);
    });

    // Short tail
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    tail.position.set(0, 0.25, -0.18);
    group.add(tail);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.22, 5);
    [[-0.07, 0.13, 0.1], [0.07, 0.13, 0.1], [-0.07, 0.13, -0.1], [0.07, 0.13, -0.1]]
      .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(x, y, z);
        group.add(leg);
      });

    // Scale down
    group.scale.set(0.85, 0.85, 0.85);
    this.mesh = group;
  }
}
