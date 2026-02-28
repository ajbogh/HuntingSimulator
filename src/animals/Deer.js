import * as THREE from 'three';
import { Animal } from './Animal.js';

const STATS = {
  hp: 1, speed: 4, sightAngle: 150, sightRange: 60,
  smellRadius: 120, hearRadius: 80,
};

export class Deer extends Animal {
  constructor(...args) {
    super(...args, 'Deer', STATS);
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

    // Antlers (buck) — thin boxes
    const antlerMat = new THREE.MeshLambertMaterial({ color: 0x6a3a10 });
    if (Math.random() > 0.4) {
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
}
