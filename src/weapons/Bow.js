import * as THREE from 'three';
import { Weapon } from './Weapon.js';

const GRAVITY = 9.8;
const MAX_CHARGE = 1.5; // seconds to full draw

/** Live arrow projectile. */
class Arrow {
  constructor(pos, vel) {
    this.position = pos.clone();
    this.lastPosition = pos.clone();
    this.velocity = vel.clone();
    this.alive    = true;
    this.age      = 0;

    const geo = new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8B6914 });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.copy(pos);
  }

  update(dt) {
    this.age += dt;
    if (this.age > 8) { this.alive = false; return; }
    this.lastPosition.copy(this.position);
    this.velocity.y -= GRAVITY * dt;
    this.position.addScaledVector(this.velocity, dt);
    this.mesh.position.copy(this.position);
    // Orient mesh along velocity
    const len = this.velocity.length();
    if (len > 0.01) {
      const dir = this.velocity.clone().normalize();
      this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    }
  }
}

export class Bow extends Weapon {
  constructor(scene, camera, audio) {
    super(scene, camera, audio);
    this.name        = 'Bow';
    this.ammo        = 8;
    this.maxAmmo     = 8;
    this.damage      = 80;
    this.range       = 150;
    this.zoom        = 1.0;
    this.reloadTime  = 2.5;
    this._defaultFOV = 75;
    this._aimFOV     = 75;
    this._fireCooldown = 0.4;

    this._charging  = false;
    this._chargeT   = 0;
    this._arrows    = [];

    this._buildViewModel();
  }

  _buildViewModel() {
    const group = new THREE.Group();

    // Bow limbs (two arcs approximated as thin boxes)
    const limbMat = new THREE.MeshLambertMaterial({ color: 0x6a3d0a });
    [-1, 1].forEach(side => {
      const limb = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.28, 0.02),
        limbMat,
      );
      limb.position.set(0, side * 0.16, 0);
      limb.rotation.z = side * 0.18;
      group.add(limb);
    });

    // Handle
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.06, 0.03),
      new THREE.MeshLambertMaterial({ color: 0x4a2508 }),
    );
    group.add(handle);

    group.position.set(-0.12, -0.10, -0.35);
    this.viewModel = group;
  }

  /** Call when RMB is held. */
  startDraw() {
    if (this.ammo <= 0 || this.isReloading) return;
    this._charging = true;
    this._chargeT  = 0;
  }

  update(dt) {
    super.update(dt);
    if (this._charging) {
      this._chargeT = Math.min(this._chargeT + dt, MAX_CHARGE);
      if (this.audio && this._chargeT < 0.05) this.audio.playBowDraw();
      // Pull string visual
      if (this.viewModel) {
        this.viewModel.position.z = -0.35 + this._chargeT * 0.02;
      }
    }

    // Update arrow projectiles
    for (let i = this._arrows.length - 1; i >= 0; i--) {
      const arrow = this._arrows[i];
      arrow.update(dt);
      if (!arrow.alive) {
        this.scene.remove(arrow.mesh);
        this._arrows.splice(i, 1);
      }
    }
  }

  /** Call when RMB is released. */
  fire(camera, animals, onHit) {
    if (!this._charging || this.ammo <= 0 || this.isReloading) return false;
    const charge = this._chargeT / MAX_CHARGE; // 0–1
    this._charging = false;
    if (this.viewModel) this.viewModel.position.z = -0.35;

    if (charge < 0.1) return false; // not drawn enough

    this.ammo--;
    this._canFire = false;
    this._cooldown = this._fireCooldown;
    if (this.audio) this.audio.playBowRelease();

    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const speed = 40 * charge;
    const vel = dir.clone().multiplyScalar(speed);

    const startPos = camera.position.clone().addScaledVector(dir, 0.5);
    startPos.y -= 0.1;

    const arrow = new Arrow(startPos, vel);
    this.scene.add(arrow.mesh);
    this._arrows.push(arrow);

    // Store animals ref for collision test in update — handled in WeaponManager
    this._pendingArrows = this._arrows;
    this._onHit = onHit;
    this._damage = this.damage * charge;
    return true;
  }

  /** Called each frame by WeaponManager to test arrow-target collisions. */
  testArrowCollisions(targets, onHit, worldObjects = []) {
    for (const arrow of this._arrows) {
      if (!arrow.alive) continue;

      const dir = arrow.position.clone().sub(arrow.lastPosition).normalize();
      const dist = arrow.position.distanceTo(arrow.lastPosition);
      if (dist < 0.001) continue;

      const ray = new THREE.Raycaster();
      ray.set(arrow.lastPosition, dir);
      ray.far = dist;

      // 1. Check world objects (Cabin, etc)
      if (worldObjects.length > 0) {
        const intersects = ray.intersectObjects(worldObjects, true);
        if (intersects.length > 0) {
          arrow.alive = false;
          continue;
        }
      }

      // 2. Check targets (Animals, Frogs, etc)
      for (const target of targets) {
        if (target.isDead || target.isReadyForPickup) continue;
        const sphere = target.boundingSphere;
        if (arrow.position.distanceTo(sphere.center) < sphere.radius + 0.3) {
          if (onHit) onHit(target, this._damage, 'Bow');
          arrow.alive = false;
          break;
        }
      }
    }
  }

  aimIn(camera) {
    this.isAiming = true;
    this.startDraw();
  }
  aimOut(camera) {
    this.isAiming = false;
    // Release if drawn
    if (this._charging) {
      this._charging = false;
      if (this.viewModel) this.viewModel.position.z = -0.35;
    }
  }

  get chargeRatio() { return Math.min(this._chargeT / MAX_CHARGE, 1); }
}
