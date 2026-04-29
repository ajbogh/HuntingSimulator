import * as THREE from 'three';
import { Animal } from './Animal.js';

const STATS = {
  hp: 4, speed: 4, sightAngle: 120, sightRange: 60,
  smellRadius: 120, hearRadius: 100,
};

export class Moose extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Moose', STATS);
    this.mapConfig = mapConfig;
    this.boundingSphere.radius = 1.6;
    this._sphereYOffset = 1.4;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f }); // Darker brown
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const antlerMat = new THREE.MeshLambertMaterial({ color: 0xe0d7c0 });

    // Large robust body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 2.2), mat);
    body.position.y = 1.5;
    group.add(body);

    // Hump (Shoulders)
    const hump = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.8), mat);
    hump.position.set(0, 2.1, 0.5);
    group.add(hump);

    // Neck
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.5), mat);
    neck.position.set(0, 2.2, 1.2);
    neck.rotation.x = -0.4;
    group.add(neck);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.8), mat);
    head.position.set(0, 2.6, 1.6);
    head.rotation.x = 0.2;
    group.add(head);

    // Bell (Dewlap)
    const bell = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.15), mat);
    bell.position.set(0, 2.0, 1.4);
    group.add(bell);

    // Long Legs
    const legGeo = new THREE.CylinderGeometry(0.1, 0.08, 1.6, 6);
    [[-0.3, 0.8, 0.7], [0.3, 0.8, 0.7], [-0.3, 0.8, -0.7], [0.3, 0.8, -0.7]]
      .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(x, y, z);
        group.add(leg);
      });

    // Palmated Antlers (for bulls)
    if (Math.random() > 0.2) {
      [-0.4, 0.4].forEach(side => {
        const palm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.6), antlerMat);
        palm.position.set(side * 1.0, 3.1, 1.6);
        palm.rotation.set(0.2, side * 0.5, side * 0.8);
        group.add(palm);
        
        // Small points on palms
        for (let p = 0; p < 3; p++) {
          const pt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.3), antlerMat);
          pt.position.set(side * (1.2 + p * 0.2), 3.2, 1.5 + p * 0.1);
          pt.rotation.y = side * 0.5;
          group.add(pt);
        }
      });
    }

    this.mesh = group;
  }
}
