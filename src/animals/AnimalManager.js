import { Deer   } from './Deer.js';
import { Elk    } from './Elk.js';
import { Bear   } from './Bear.js';
import { Rabbit } from './Rabbit.js';
import { Moose  } from './Moose.js';
import { Duck   } from './Duck.js';
import { Antelope } from './Antelope.js';
import { Cougar } from './Cougar.js';
import { Coyote } from './Coyote.js';
import { Roadrunner } from './Roadrunner.js';
import { randRange } from '../utils/MathUtils.js';

const CONSTRUCTORS = { 
  deer: Deer, 
  elk: Elk, 
  bear: Bear, 
  rabbit: Rabbit, 
  moose: Moose, 
  duck: Duck,
  antelope: Antelope,
  cougar: Cougar,
  coyote: Coyote,
  roadrunner: Roadrunner
};

export class AnimalManager {
  constructor(scene, terrain, trailSystem, waterSystem, plantSystem, treeSystem, rockSystem, audio, footprintSystem, scatSystem) {
    this.scene    = scene;
    this.terrain  = terrain;
    this.trail    = trailSystem;
    this.water    = waterSystem;
    this.plants   = plantSystem;
    this.trees    = treeSystem;
    this.rocks    = rockSystem;
    this.audio    = audio;
    this.footprints = footprintSystem;
    this.scat       = scatSystem;

    this.animals = []; // All Animal instances
  }

  spawnFromConfig(mapConfig, playerPos = null, playerNoise = 0) {
    const { animalSpawns, waterLevel, heightScale } = mapConfig;
    const half = this.terrain.size * 0.5 - 30;
    for (const [type, count] of Object.entries(animalSpawns)) {
      const Ctor = CONSTRUCTORS[type];
      if (!Ctor) continue;
      
      const isWaterMap = waterLevel > 0;
      if (type === 'duck' && !isWaterMap) continue;

      for (let i = 0; i < count; i++) {
        const animal = new Ctor(
          this.scene, this.terrain, this.trail, this.water, this.plants, this.trees, this.rocks, this.audio,
          mapConfig
        );

        let x = 0, z = 0, found = false;
        
        if (type === 'duck') {
            // Duck specific spawn
            if (Math.random() < 0.5) {
                // Spawn outside map and fly in
                const side = Math.random() < 0.5 ? 1 : -1;
                x = randRange(300, 400) * side;
                z = randRange(-400, 400);
                animal.spawnAt(x, z, true, playerPos, playerNoise); // true = outside
                found = true;
            } else {
                // Spawn on water
                for (let a = 0; a < 200; a++) {
                    const tx = randRange(-half, half);
                    const tz = randRange(-half, half);
                    if (this.water.isUnderwater(tx, tz)) {
                        x = tx; z = tz; found = true; break;
                    }
                }
                if (found) animal.spawnAt(x, z, false);
            }
        } else {
            // Standard spawn
            for (let a = 0; a < 200; a++) {
              const tx = randRange(-half, half);
              const tz = randRange(-half, half);
              if (this.terrain.getHeightAt(tx, tz) >= waterLevel + 1 &&
                  this.terrain.getSlopeAt(tx, tz) <= 0.5) {
                x = tx; z = tz; found = true; break;
              }
            }
            if (found) animal.spawnAt(x, z);
        }

        if (!found) continue;

        // Provide scat emitter
        animal._emitScat = () => {
          if (this.scat) this.scat.emit(animal.position.x, animal.position.z, animal.species);
        };
        this.animals.push(animal);
      }
    }
  }

  update(dt, playerPos, playerNoise, windDir, dayTime, playerYaw = 0) {
    for (const animal of this.animals) {
      animal.update(dt, playerPos, playerNoise, windDir, dayTime, this.animals, playerYaw);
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
