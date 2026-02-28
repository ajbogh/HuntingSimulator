import * as THREE from 'three';
import { Weapon } from './Weapon.js';

export class Rifle extends Weapon {
  constructor(scene, camera, audio) {
    super(scene, camera, audio);
    this.name       = 'Rifle';
    this.ammo       = 5;
    this.maxAmmo    = 5;
    this.damage     = 100;
    this.range      = 500;
    this.zoom       = 4.0;
    this.reloadTime = 1.5;
    this._aimFOV    = 75 / this.zoom;
    this._defaultFOV = 75;
    this._cooldown  = 0;
    this._fireCooldown = 0.8; // bolt-action

    this._buildViewModel();
  }

  _buildViewModel() {
    const group = new THREE.Group();

    // Stock
    const stockGeo = new THREE.BoxGeometry(0.04, 0.06, 0.38);
    const mat = new THREE.MeshLambertMaterial({ color: 0x5a3310 });
    group.add(new THREE.Mesh(stockGeo, mat));

    // Barrel
    const barrelGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.55, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.01, -0.42);
    group.add(barrel);

    // Scope
    const scopeGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8);
    scopeGeo.rotateX(Math.PI / 2);
    const scopeMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const scope = new THREE.Mesh(scopeGeo, scopeMat);
    scope.position.set(0, 0.065, -0.05);
    group.add(scope);

    group.position.set(0.14, -0.12, -0.4);
    this.viewModel = group;
  }

  fire(camera, animals, onHit) {
    if (!this._canFire || this.isReloading || this.ammo <= 0) return false;
    this.ammo--;
    this._canFire = false;
    this._cooldown = this._fireCooldown;
    if (this.audio) this.audio.playRifleShot();

    // Muzzle flash (brief recoil)
    const vm = this.viewModel;
    if (vm) {
      vm.position.z += 0.04;
      vm.rotation.x -= 0.06;
      setTimeout(() => {
        vm.position.z -= 0.04;
        vm.rotation.x += 0.06;
      }, 80);
    }

    const ray = new THREE.Raycaster();
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    ray.set(camera.position.clone(), dir);
    ray.far = this.range;

    const hit = this._raycastAnimals(ray, animals, this.range);
    if (hit && onHit) onHit(hit.animal, this.damage);
    return true;
  }

  aimIn(camera) {
    this.isAiming = true;
    camera.fov = this._aimFOV;
    camera.updateProjectionMatrix();
    if (this.viewModel) this.viewModel.visible = false;
  }
  aimOut(camera) {
    this.isAiming = false;
    camera.fov = this._defaultFOV;
    camera.updateProjectionMatrix();
    if (this.viewModel) this.viewModel.visible = true;
  }
}
