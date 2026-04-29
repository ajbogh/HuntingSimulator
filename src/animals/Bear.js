import * as THREE from 'three';
import { Animal } from './Animal.js';

const STATS = {
  hp: 3, speed: 6, sightAngle: 90, sightRange: 40,
  smellRadius: 150, hearRadius: 60,
};

export class Bear extends Animal {
  constructor(scene, terrain, trail, water, plants, trees, rocks, audio, mapConfig) {
    super(scene, terrain, trail, water, plants, trees, rocks, audio, 'Bear', STATS);
    this.mapConfig = mapConfig;
    this.boundingSphere.radius = 1.4;
    this._buildMesh();
  }

  _buildMesh() {
    const group = new THREE.Group();
    const mat  = new THREE.MeshLambertMaterial({ color: 0x2a1a0a });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a0a00 });

    // Body — large rounded box
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 1.5), mat);
    body.position.y = 0.85;
    body.scale.set(1, 1, 1);
    group.add(body);

    // Shoulder hump
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), mat);
    hump.position.set(0, 1.3, 0.35);
    hump.scale.set(1, 0.7, 0.9);
    group.add(hump);

    // Head — large sphere
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 7), mat);
    head.position.set(0, 1.18, 0.95);
    group.add(head);

    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.32), darkMat);
    snout.position.set(0, 1.1, 1.18);
    group.add(snout);

    // Ears
    [-0.22, 0.22].forEach(side => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), darkMat);
      ear.position.set(side, 1.5, 0.9);
      group.add(ear);
    });

    // Stubby legs
    const legGeo = new THREE.CylinderGeometry(0.14, 0.12, 0.65, 7);
    [[-0.3, 0.42, 0.45], [0.3, 0.42, 0.45], [-0.3, 0.42, -0.45], [0.3, 0.42, -0.45]]
      .forEach(([x, y, z]) => {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(x, y, z);
        group.add(leg);
      });

    this.mesh = group;
  }
}
