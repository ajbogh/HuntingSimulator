import * as THREE from 'three';
import { Animal } from './Animal.js';

const STATS = {
  hp: 2, speed: 5, sightAngle: 140, sightRange: 70,
  smellRadius: 100, hearRadius: 90,
};

export class Elk extends Animal {
  constructor(scene, terrain, trail, water, plants, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, audio, 'Elk', STATS);
    this.mapConfig = mapConfig;
    this.boundingSphere.radius = 1.3;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x7a4a1a });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x4a2a08 });
    const maneMat = new THREE.MeshLambertMaterial({ color: 0x2a1a08 });

    // Body (larger than deer)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.8, 1.7), mat);
    body.position.y = 1.1;
    group.add(body);

    // Neck
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.28), maneMat);
    neck.position.set(0, 1.6, 0.7);
    neck.rotation.x = -0.3;
    group.add(neck);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), mat);
    head.position.set(0, 1.95, 0.95);
    group.add(head);

    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), mat);
    snout.position.set(0, 1.88, 1.12);
    group.add(snout);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.09, 0.07, 1.0, 6);
    [[-0.25, 0.6, 0.5], [0.25, 0.6, 0.5], [-0.25, 0.6, -0.5], [0.25, 0.6, -0.5]]
      .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(x, y, z);
        group.add(leg);
      });

    // Large rack antlers (bull)
    const antlerMat = new THREE.MeshLambertMaterial({ color: 0x7a5020 });
    if (Math.random() > 0.3) {
      [-0.2, 0.2].forEach(side => {
        // Main beam
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.55, 6), antlerMat);
        beam.position.set(side, 2.42, 0.9);
        beam.rotation.z = side * 0.5;
        beam.rotation.x = -0.2;
        group.add(beam);
        // Tines (3)
        for (let t = 0; t < 3; t++) {
          const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.25, 5), antlerMat);
          tine.position.set(side * (1.2 + t*0.3), 2.5 + t*0.05, 0.88 - t*0.04);
          tine.rotation.set(0.3, 0, side * (0.6 + t*0.2));
          group.add(tine);
        }
      });
    }

    this.mesh = group;
  }
}
