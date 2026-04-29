import * as THREE from 'three';
import { Rifle }   from './Rifle.js';
import { Shotgun } from './Shotgun.js';
import { Bow }     from './Bow.js';

export class WeaponManager {
  constructor(scene, camera, audio, startingWeapon = 'rifle') {
    this.scene  = scene;
    this.camera = camera;

    this.weapons = [
      new Rifle(scene, camera, audio),
      new Shotgun(scene, camera, audio),
      new Bow(scene, camera, audio),
    ];

    this._index = { rifle: 0, shotgun: 1, bow: 2 }[startingWeapon] ?? 0;
    this.current.equip(camera);

    this._animals = [];
    this._worldObjects = []; // Meshes like the cabin
    this._frogSystem = null;
    this._onHit   = null;
    this._aiming  = false;
  }

  setAnimals(animals)  { this._animals = animals; }
  setWorldObjects(objs) { this._worldObjects = objs; }
  setFrogSystem(fs)    { this._frogSystem = fs; }
  setHitCallback(fn)   { this._onHit   = fn; }

  get current() { return this.weapons[this._index]; }

  switchTo(index) {
    if (index === this._index || index < 0 || index >= this.weapons.length) return;
    this.current.unequip(this.camera);
    if (this._aiming) this.current.aimOut(this.camera);
    this._index = index;
    this.current.equip(this.camera);
  }

  startAim() {
    this._aiming = true;
    this.current.aimIn(this.camera);
  }
  stopAim() {
    this._aiming = false;
    this.current.aimOut(this.camera);
  }

  fire() {
    const w = this.current;
    
    // Combine all potential targets (Animals and Frogs) into one list
    const targets = [...this._animals];
    if (this._frogSystem) {
      targets.push(...this._frogSystem.frogs.filter(f => !f.isReadyForPickup));
    }

    const fired = w.fire(this.camera, targets, (target, dmg) => {
      // This callback is for hitscan weapons (Rifle, Shotgun)
      const ray = new THREE.Raycaster();
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      ray.set(this.camera.position, dir);
      ray.far = w.range;

      let worldHitDist = Infinity;
      if (this._worldObjects.length > 0) {
        const intersects = ray.intersectObjects(this._worldObjects, true);
        if (intersects.length > 0) worldHitDist = intersects[0].distance;
      }

      // target could be an Animal or a Frog - both now have takeDamage()
      const dist = target.position.distanceTo(this.camera.position);
      if (dist < worldHitDist) {
        if (target.species) {
          // It's a main animal
          if (this._onHit) this._onHit(target, dmg, w.name);
        } else {
          // It's a frog (or other ambient life)
          target.takeDamage(dmg);
        }
      }
    });
  }

  reload() { this.current.reload(); }

  update(dt) {
    for (const w of this.weapons) w.update(dt);
    
    // Arrow collision
    const bow = this.weapons[2];
    if (bow.testArrowCollisions) {
      const targets = [...this._animals];
      if (this._frogSystem) {
        targets.push(...this._frogSystem.frogs.filter(f => !f.isReadyForPickup));
      }

      bow.testArrowCollisions(targets, (target, dmg, weaponName) => {
        if (target.species) {
          if (this._onHit) this._onHit(target, dmg, weaponName);
        } else {
          target.takeDamage(dmg);
        }
      }, this._worldObjects);
    }
  }

  get isAiming() { return this._aiming; }
}
