import * as THREE from 'three';

/**
 * Base weapon class.
 * Subclasses override: fire(), createViewModel(), zoom, damage, range, reloadTime.
 */
export class Weapon {
  constructor(scene, camera, audio) {
    this.scene  = scene;
    this.camera = camera;
    this.audio  = audio;

    this.name       = 'Weapon';
    this.ammo       = 5;
    this.maxAmmo    = 5;
    this.damage     = 50;
    this.range      = 200;
    this.zoom       = 1.0;
    this.reloadTime = 1.5; // seconds

    this.isAiming   = false;
    this.isReloading = false;
    this._reloadTimer = 0;
    this._canFire   = true;
    this._cooldown  = 0;

    this.viewModel  = null; // THREE.Object3D shown in camera space
    this._defaultFOV = 75;
    this._aimFOV     = 75;

    this._buildViewModel();
  }

  _buildViewModel() {
    // Default: small box. Subclasses replace.
    const geo = new THREE.BoxGeometry(0.05, 0.05, 0.3);
    const mat = new THREE.MeshLambertMaterial({ color: 0x444444 });
    this.viewModel = new THREE.Mesh(geo, mat);
    this._positionViewModel();
  }

  _positionViewModel() {
    if (!this.viewModel) return;
    this.viewModel.position.set(0.18, -0.15, -0.45);
  }

  /** Attach/detach the viewModel to the camera. */
  equip(camera) {
    if (this.viewModel) camera.add(this.viewModel);
  }
  unequip(camera) {
    if (this.viewModel) camera.remove(this.viewModel);
  }

  aimIn(renderer) {
    this.isAiming = true;
    if (renderer && renderer.camera) {
      renderer.camera.fov = this._aimFOV;
      renderer.camera.updateProjectionMatrix();
    }
  }
  aimOut(renderer) {
    this.isAiming = false;
    if (renderer && renderer.camera) {
      renderer.camera.fov = this._defaultFOV;
      renderer.camera.updateProjectionMatrix();
    }
  }

  /**
   * @param {THREE.Camera} camera
   * @param {Animal[]} animals
   * @param {Function} onHit - callback(animal, damage)
   */
  fire(camera, animals, onHit) { /* override */ }

  reload() {
    if (this.isReloading || this.ammo >= this.maxAmmo) return;
    this.isReloading = true;
    this._reloadTimer = this.reloadTime;
    if (this.audio) this.audio.playReload();
  }

  update(dt) {
    if (this.isReloading) {
      this._reloadTimer -= dt;
      if (this._reloadTimer <= 0) {
        this.ammo = this.maxAmmo;
        this.isReloading = false;
        this._reloadTimer = 0;
      }
    }
    if (this._cooldown > 0) {
      this._cooldown -= dt;
      if (this._cooldown <= 0) this._canFire = true;
    }
  }

  get reloadProgress() {
    if (!this.isReloading) return 1;
    return 1 - (this._reloadTimer / this.reloadTime);
  }

  // Utility: raycast against animal bounding spheres
  _raycastAnimals(ray, animals, maxDist) {
    let hit = null, hitDist = maxDist;
    for (const animal of animals) {
      if (animal.isDead) continue;
      const sphere = animal.boundingSphere;
      const d = ray.ray.distanceToPoint(sphere.center);
      if (d <= sphere.radius) {
        const toCentre = sphere.center.distanceTo(ray.ray.origin);
        if (toCentre < hitDist) {
          hitDist = toCentre;
          hit = { animal, distance: toCentre };
        }
      }
    }
    return hit;
  }
}
