import * as THREE from 'three';

import { Terrain }         from '../terrain/Terrain.js';
import { TreeSystem }      from '../world/TreeSystem.js';
import { RockSystem }      from '../world/RockSystem.js';
import { WaterSystem }     from '../world/WaterSystem.js';
import { PlantSystem }     from '../world/PlantSystem.js';
import { TrailSystem }     from '../world/TrailSystem.js';
import { FrogSystem }      from '../world/FrogSystem.js';
import { Player }          from '../player/Player.js';
import { AudioManager }    from '../audio/AudioManager.js';
import { WeaponManager }   from '../weapons/WeaponManager.js';
import { FootprintSystem } from '../tracking/FootprintSystem.js';
import { ScatSystem }      from '../tracking/ScatSystem.js';
import { AnimalManager }   from '../animals/AnimalManager.js';
import { HUD }             from '../ui/HUD.js';
import { Cabin }           from '../world/Cabin.js';

const DAY_SPEED = 0.002; // 1 real second ≈ 2.88 game minutes
const SPECIES_VALUES = {
  'Moose': 500,
  'Bear': 400,
  'Elk': 300,
  'Deer': 150,
  'Rabbit': 40,
  'Duck': 30,
  'Frog': 10
};

export class Game {
  constructor(mapConfig, startingWeapon, sensitivity = 1.0) {
    this.mapConfig      = mapConfig;
    this.startingWeapon = startingWeapon;
    this.sensitivity    = sensitivity;

    this._running  = false;
    this._paused   = false;
    this._won      = false;
    this._dayTime  = 0.25; // start at dawn
    this._kills    = 0;
    this._money    = 0;
    this._inventory = []; // stores species names

    this._setupRenderer();
    this._setupScene();
    this._setupLights();
    this._buildWorld();
    this._buildSystems();
    this._bindInputs();
  }

  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('canvas-container').appendChild(this.renderer.domElement);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.mapConfig.fogColor);
    this.scene.fog = new THREE.FogExp2(this.mapConfig.fogColor, this.mapConfig.fogDensity);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 20, 0);
  }

  _setupLights() {
    const ambient = new THREE.AmbientLight(this.mapConfig.ambientLight, 1.0);
    this.scene.add(ambient);
    this._ambient = ambient;

    const sun = new THREE.DirectionalLight(this.mapConfig.sunColor, this.mapConfig.sunIntensity);
    sun.position.set(80, 120, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far  = 600;
    sun.shadow.camera.left = sun.shadow.camera.bottom = -250;
    sun.shadow.camera.right = sun.shadow.camera.top   =  250;
    this.scene.add(sun);
    this._sun = sun;
  }

  _buildWorld() {
    const cfg = this.mapConfig;

    this.terrain = new Terrain(cfg);
    this.scene.add(this.terrain.mesh);

    this.trees  = new TreeSystem(this.scene, this.terrain, cfg);
    this.rocks  = new RockSystem(this.scene, this.terrain, cfg);
    this.water  = new WaterSystem(this.scene, this.terrain, cfg);
    this.plants = new PlantSystem(this.scene, this.terrain, cfg);
    this.trails = new TrailSystem(this.scene, this.terrain, cfg);
    this.frogs  = new FrogSystem(this.scene, this.terrain, this.audio, cfg);
  }

  _buildSystems() {
    const cfg = this.mapConfig;

    // Audio
    this.audio = new AudioManager();
    this.audio.setEnvironment(cfg.name, cfg.heightScale);

    // HUD
    this.hud = new HUD(document.getElementById('hud'), this.terrain);
    this.hud.show();

    // Tracking
    this.footprints = new FootprintSystem(this.scene, this.terrain, this.hud);
    this.scat       = new ScatSystem(this.scene, this.terrain, this.hud);

    // Cabin
    this.cabin = new Cabin(this.scene, this.terrain);

    // Player
    this.player = new Player(
      this.camera,
      this.renderer.domElement,
      this.terrain,
      this.trees,
      this.rocks,
      this.water,
      this.audio,
      this.sensitivity,
      this.cabin, // Added cabin for movement collision
    );

    // Spawn player offset from center so the cabin is not "due South"
    const spawnX = 6;
    const spawnZ = 12;
    const startTerrainH = this.terrain.getHeightAt(spawnX, spawnZ);
    const startWaterH = this.water ? this.water.waterLevel : -999;
    const spawnH = Math.max(startTerrainH, startWaterH) + 1.7;
    
    this.camera.position.set(spawnX, spawnH, spawnZ);
    
    // Look at the cabin (0,0) and extract the rotation
    this.camera.lookAt(0, spawnH, 0);
    const baseYaw = this.camera.rotation.y;
    
    // Set rotation with the 30 degree (PI/6) offset
    this.player.setRotation(baseYaw + Math.PI / 6); 

    // Animals
    this.animalMgr = new AnimalManager(
      this.scene, this.terrain, this.trails, this.water, this.plants, this.trees, this.rocks, this.audio,
      this.footprints, this.scat,
    );
    this.animalMgr.spawnFromConfig(
      cfg, 
      this.camera.position,
      this.player.noiseLevel
    );
    this._totalAnimals = this.animalMgr.list.length;
    this.hud.setKills(0, this._totalAnimals);
    this.hud.setMoney(0);

    // Weapons
    this.weaponMgr = new WeaponManager(this.scene, this.camera, this.audio, this.startingWeapon);
    this.weaponMgr.setAnimals(this.animalMgr.list);
    this.weaponMgr.setWorldObjects([this.cabin.hittableMesh, this.terrain.mesh]); // Block shots through cabin and mountains
    this.weaponMgr.setFrogSystem(this.frogs);
    this.weaponMgr.setHitCallback((animal, dmg, weaponName) => {
      if (animal.isDead) return;
      animal.takeDamage(dmg, weaponName);
      if (animal.isDead) {
        // Just log the kill, don't harvest yet
        this.hud.addTrackLog(`${animal.species} down! Go pick it up.`);
        animal.isReadyForPickup = true;
      }
    });
  }

  _bindInputs() {
    this._goingToMenu = false;

    // Store all handlers so dispose() can remove them cleanly
    this._onLock = () => { this.audio.init(); };
    this._onUnlock = () => { if (!this._goingToMenu && !this._won) this._showPause(); };

    this._onKeyDown = e => {
      if (!this.player.isLocked) return;
      switch (e.code) {
        case 'Digit1': this.weaponMgr.switchTo(0); break;
        case 'Digit2': this.weaponMgr.switchTo(1); break;
        case 'Digit3': this.weaponMgr.switchTo(2); break;
        case 'KeyR':   this.weaponMgr.reload();      break;
        case 'KeyM':   this.hud.toggleMap();          break;
        case 'KeyQ':   this._senseActive = true;      break;
        case 'KeyZ':
          if (!e.repeat) {
            this.weaponMgr.startAim();
            this.player.isAiming = true;
          }
          break;
      }
    };

    this._onMouseDown = e => {
      if (!this.player.isLocked) return;
      if (e.button === 0) this.weaponMgr.fire();
      if (e.button === 2) {
        this.weaponMgr.startAim();
        this.player.isAiming = true;
      }
    };

    this._onMouseUp = e => {
      if (e.button === 2 && this.player.isLocked) {
        this.weaponMgr.stopAim();
        this.player.isAiming = false;
      }
    };

    this._onKeyUp = e => {
      if (!this.player.isLocked) return;
      if (e.code === 'KeyQ') this._senseActive = false;
      if (e.code === 'KeyZ') {
        this.weaponMgr.stopAim();
        this.player.isAiming = false;
      }
    };

    this._onContextMenu = e => e.preventDefault();
    this._onResumeClick = () => this._resume();
    this._onMapSelectClick = () => this._returnToMenu();
    this._onSettingsClick = () => {}; // Handled by main.js globally

    this.player.controls.addEventListener('lock',   this._onLock);
    this.player.controls.addEventListener('unlock', this._onUnlock);
    window.addEventListener('keydown',      this._onKeyDown);
    window.addEventListener('keyup',        this._onKeyUp);
    window.addEventListener('mousedown',    this._onMouseDown);
    window.addEventListener('mouseup',      this._onMouseUp);
    window.addEventListener('contextmenu',  this._onContextMenu);
    document.getElementById('resume-btn')?.addEventListener('click',     this._onResumeClick);
    document.getElementById('map-select-btn')?.addEventListener('click', this._onMapSelectClick);
    document.getElementById('pause-settings-btn')?.addEventListener('click', this._onSettingsClick);
  }

  _showWin() {
    this._won = true;
    this._paused = true;
    if (document.pointerLockElement) document.exitPointerLock();

    const overlay = document.getElementById('pause-overlay');
    const h2 = overlay.querySelector('h2');
    h2.textContent = 'Congratulations!';
    h2.style.color = '#c8a96e';

    const resumeBtn = document.getElementById('resume-btn');
    if (resumeBtn) resumeBtn.style.display = 'none';

    const mapBtn = document.getElementById('map-select-btn');
    if (mapBtn) mapBtn.textContent = 'Main Menu';

    overlay.style.display = 'flex';
    this.hud.hide();
  }

  _showPause() {
    this._paused = true;
    const overlay = document.getElementById('pause-overlay');
    const h2 = overlay.querySelector('h2');
    if (h2) { h2.textContent = 'Paused'; h2.style.color = ''; }

    const resumeBtn = document.getElementById('resume-btn');
    if (resumeBtn) resumeBtn.style.display = '';

    const mapBtn = document.getElementById('map-select-btn');
    if (mapBtn) mapBtn.textContent = 'Map Select';

    overlay.style.display = 'flex';
  }
  _resume() {
    this._paused = false;
    document.getElementById('pause-overlay').style.display = 'none';
    this.player.lock();
  }
  _returnToMenu() {
    this._goingToMenu = true;
    // Release pointer lock first so the browser returns cursor control;
    // the _onUnlock handler checks _goingToMenu and won't re-open the pause screen.
    if (document.pointerLockElement) document.exitPointerLock();
    this.dispose();
    document.getElementById('pause-overlay').style.display = 'none';
    document.getElementById('menu').style.display = 'flex';
    this.hud.hide();
  }

  start() {
    this._running = true;
    this._clock = new THREE.Clock();
    this._loop();
  }

  _loop() {
    if (!this._running) return;
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(this._clock.getDelta(), 0.1);

    if (this._paused) return;

    this._dayTime = (this._dayTime + DAY_SPEED * dt) % 1;
    this._updateSunPosition();

    this.player.update(dt);
    this.weaponMgr.update(dt);

    const windDir = this.hud.windDir;
    this.animalMgr.update(
      dt,
      this.camera.position,
      this.player.noiseLevel,
      windDir,
      this._dayTime,
      this.player.yaw,
    );

    this.footprints.update(dt, this.camera.position);
    this.scat.update(dt, this.camera.position);
    this.frogs.update(dt, this.camera.position);

    this.hud.update(
      this.player.yaw,
      this.weaponMgr.current,
      this._dayTime,
      dt,
      this.player.isFocused,
      this.camera.position,
    );

    // ── Pickup and Sell Logic ─────────────────────────────────────────
    const pPos = this.camera.position;

    // 1. Pickup dead animals
    for (const animal of this.animalMgr.list) {
      if (animal.isReadyForPickup) {
        const d2 = pPos.distanceToSquared(animal.position);
        if (d2 < 6.25) { // ~2.5m pickup range
          this._inventory.push(animal.species);
          animal.isReadyForPickup = false;
          // Hide animal from world
          if (animal.mesh) animal.mesh.visible = false;
          this.hud.addTrackLog(`${animal.species} bagged!`);
          this.hud.setInventory(this._inventory.length);
        }
      }
    }

    // 1b. Pickup dead frogs
    if (this.frogs) {
      for (let i = this.frogs.frogs.length - 1; i >= 0; i--) {
        const f = this.frogs.frogs[i];
        if (f.isReadyForPickup) {
          const d2 = pPos.distanceToSquared(f.position);
          if (d2 < 4.0) { // Slightly smaller pickup range for frogs
            this._inventory.push('Frog');
            f.isReadyForPickup = false;
            if (f.group) this.scene.remove(f.group);
            this.frogs.frogs.splice(i, 1);
            this.hud.addTrackLog(`Frog bagged!`);
            this.hud.setInventory(this._inventory.length);
          }
        }
      }
    }

    // 2. Cabin interaction (Sell)
    if (this.cabin.checkCollision(pPos)) {
      if (this._inventory.length > 0) {
        this._harvestInventory();
      }
    }

    if (this._senseActive) {
      this.hud.updateHunterSense(this.animalMgr.list, this.camera);
    } else {
      this.hud.clearHunterSense();
    }

    this.renderer.render(this.scene, this.camera);
  }

  _harvestInventory() {
    let earned = 0;
    const count = this._inventory.length;
    for (const species of this._inventory) {
      earned += SPECIES_VALUES[species] || 20;
      this._kills++;
    }

    this._money += earned;
    this._inventory = [];

    this.hud.setKills(this._kills, this._totalAnimals);
    this.hud.setMoney(this._money);
    this.hud.setInventory(0);
    this.hud.addTrackLog(`Sold ${count} animals for $${earned}!`);

    if (this._kills >= this._totalAnimals) {
      this._showWin();
    }
  }

  _updateSunPosition() {
    // Lock sun at high noon for maximum constant brightness
    this._sun.position.set(0, 150, 60);
    this._sun.intensity = this.mapConfig.sunIntensity * 1.2; // Boosted intensity
    this._ambient.intensity = 0.8; // High ambient light

    // Constant bright sky color
    const skyColor = new THREE.Color(this.mapConfig.fogColor);
    const noonColor = new THREE.Color(0xd0e0ff);
    skyColor.lerp(noonColor, 0.5);
    
    this.scene.background = skyColor;
    if (this.scene.fog) this.scene.fog.color = skyColor;
  }

  dispose() {
    this._running = false;

    // Remove all event listeners to prevent stacking across game instances
    this.player.controls.removeEventListener('lock',   this._onLock);
    this.player.controls.removeEventListener('unlock', this._onUnlock);
    window.removeEventListener('keydown',     this._onKeyDown);
    window.removeEventListener('keyup',       this._onKeyUp);
    window.removeEventListener('mousedown',   this._onMouseDown);
    window.removeEventListener('mouseup',     this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    document.getElementById('resume-btn')?.removeEventListener('click',     this._onResumeClick);
    document.getElementById('map-select-btn')?.removeEventListener('click', this._onMapSelectClick);
    document.getElementById('pause-settings-btn')?.removeEventListener('click', this._onSettingsClick);

    this.player.dispose();
    this.audio.dispose();
    const el = this.renderer.domElement;
    if (el.parentNode) el.parentNode.removeChild(el);
    this.renderer.dispose();
  }
}
