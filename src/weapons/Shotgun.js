import * as THREE from 'three';
import { Weapon } from './Weapon.js';

const PELLET_COUNT = 12; 
const SPREAD_RAD   = 0.0167; // radians half-cone (~5ft at 150ft)

export class Shotgun extends Weapon {
  constructor(scene, camera, audio) {
    super(scene, camera, audio);
    this.name        = 'Shotgun';
    this.ammo        = 2;
    this.maxAmmo     = 2;
    this.damage      = 25; 
    this.range       = 45.7; // 150 feet
    this.zoom        = 1.5;
    this.reloadTime  = 1.2;
    this._aimFOV     = 75 / this.zoom;
    this._defaultFOV = 75;
    this._fireCooldown = 0.9;

    this._buildViewModel();
  }

  _buildViewModel() {
    const group = new THREE.Group();

    const bodyGeo = new THREE.BoxGeometry(0.055, 0.07, 0.42);
    const mat = new THREE.MeshLambertMaterial({ color: 0x3a2008 });
    group.add(new THREE.Mesh(bodyGeo, mat));

    const barrelGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.5, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.02, -0.44);
    group.add(barrel);

    group.position.set(0.14, -0.14, -0.38);
    this.viewModel = group;
  }

  fire(camera, animals, onHit) {
    if (!this._canFire || this.isReloading || this.ammo <= 0) return false;
    this.ammo--;
    this._canFire = false;
    this._cooldown = this._fireCooldown;
    if (this.audio) this.audio.playShotgunBlast();

    const vm = this.viewModel;
    if (vm) {
      vm.position.z += 0.07;
      vm.rotation.x -= 0.1;
      setTimeout(() => { vm.position.z -= 0.07; vm.rotation.x += 0.1; }, 100);
    }

    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);

    // Build orthonormal basis for spread
    const right = new THREE.Vector3(1, 0, 0);
    camera.getWorldDirection(camDir);
    right.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, camDir).normalize();

    const ray = new THREE.Raycaster();
    for (let p = 0; p < PELLET_COUNT; p++) {
      const ax = (Math.random() - 0.5) * 2 * SPREAD_RAD;
      const ay = (Math.random() - 0.5) * 2 * SPREAD_RAD;
      const pelletDir = camDir.clone()
        .addScaledVector(right, Math.sin(ax))
        .addScaledVector(up,    Math.sin(ay))
        .normalize();
      ray.set(camera.position.clone(), pelletDir);
      
      // Allow raycast up to 100m (the max extended range for any animal)
      ray.far = 100;
      const hit = this._raycastAnimals(ray, animals, 100);
      
      if (hit && onHit) {
          const rangeLimit = hit.animal.getMaxShotgunRange(this.range);
          if (hit.distance <= rangeLimit) {
              onHit(hit.animal, this.damage);
          }
      }
    }
    return true;
  }

  aimIn(camera) {
    this.isAiming = true;
    camera.fov = this._aimFOV;
    camera.updateProjectionMatrix();
  }
  aimOut(camera) {
    this.isAiming = false;
    camera.fov = this._defaultFOV;
    camera.updateProjectionMatrix();
  }
}
