import { Deer   } from './Deer.js';
import { Elk    } from './Elk.js';
import { Bear   } from './Bear.js';
import { Rabbit } from './Rabbit.js';
import { randRange } from '../utils/MathUtils.js';

const CONSTRUCTORS = { deer: Deer, elk: Elk, bear: Bear, rabbit: Rabbit };

export class AnimalManager {
  constructor(scene, terrain, trailSystem, waterSystem, plantSystem, audio, footprintSystem, scatSystem) {
    this.scene    = scene;
    this.terrain  = terrain;
    this.trail    = trailSystem;
    this.water    = waterSystem;
    this.plants   = plantSystem;
    this.audio    = audio;
    this.footprints = footprintSystem;
    this.scat       = scatSystem;

    this.animals = []; // All Animal instances
  }

  spawnFromConfig(animalSpawns, waterLevel, heightScale) {
    const half = this.terrain.size * 0.5 - 30;
    for (const [type, count] of Object.entries(animalSpawns)) {
      const Ctor = CONSTRUCTORS[type];
      if (!Ctor) continue;
      for (let i = 0; i < count; i++) {
        const animal = new Ctor(
          this.scene, this.terrain, this.trail, this.water, this.plants, this.audio,
        );
        // Find valid spawn position — store best found so far so we never
        // place an animal at an invalid fallback position.
        let x = 0, z = 0, found = false;
        for (let a = 0; a < 200; a++) {
          const tx = randRange(-half, half);
          const tz = randRange(-half, half);
          if (this.terrain.getHeightAt(tx, tz) >= waterLevel + 1 &&
              this.terrain.getSlopeAt(tx, tz) <= 0.5) {
            x = tx; z = tz; found = true; break;
          }
        }
        if (!found) continue; // skip rather than place in water
        animal.spawnAt(x, z);
        // Provide scat emitter
        animal._emitScat = () => {
          if (this.scat) this.scat.emit(animal.position.x, animal.position.z, animal.species);
        };
        this.animals.push(animal);
      }
    }
  }

  update(dt, playerPos, playerNoise, windDir, dayTime) {
    for (const animal of this.animals) {
      animal.update(dt, playerPos, playerNoise, windDir, dayTime);
      if (!animal.isDead && this.footprints) {
        this.footprints.emitIfMoved(animal);
      }
    }
  }

  /** Remove dead animals after a delay, returns kill count. */
  collectDead() {
    let kills = 0;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      if (a.isDead && (a._deadTimer = (a._deadTimer ?? 0) + 1) > 600) {
        a.dispose();
        this.animals.splice(i, 1);
        kills++;
      }
    }
    return kills;
  }

  get list() { return this.animals; }
}
