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
    this._onHit   = null;
    this._aiming  = false;
  }

  setAnimals(animals)  { this._animals = animals; }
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
    w.fire(this.camera, this._animals, (animal, dmg) => {
      if (this._onHit) this._onHit(animal, dmg, w.name);
    });
  }

  reload() { this.current.reload(); }

  update(dt) {
    for (const w of this.weapons) w.update(dt);
    // Arrow-animal collision
    const bow = this.weapons[2];
    if (bow.testArrowCollisions) {
      bow.testArrowCollisions(this._animals, (animal, dmg, weaponName) => {
        if (this._onHit) this._onHit(animal, dmg, weaponName);
      });
    }
  }

  get isAiming() { return this._aiming; }
}
