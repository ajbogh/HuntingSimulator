import * as THREE from 'three';

import { Terrain }         from '../terrain/Terrain.js';
import { TreeSystem }      from '../world/TreeSystem.js';
import { RockSystem }      from '../world/RockSystem.js';
import { WaterSystem }     from '../world/WaterSystem.js';
import { PlantSystem }     from '../world/PlantSystem.js';
import { TrailSystem }     from '../world/TrailSystem.js';
import { Player }          from '../player/Player.js';
import { AudioManager }    from '../audio/AudioManager.js';
import { WeaponManager }   from '../weapons/WeaponManager.js';
import { FootprintSystem } from '../tracking/FootprintSystem.js';
import { ScatSystem }      from '../tracking/ScatSystem.js';
import { AnimalManager }   from '../animals/AnimalManager.js';
import { HUD }             from '../ui/HUD.js';

const DAY_SPEED = 0.002; // 1 real second ≈ 2.88 game minutes

export class Game {
  constructor(mapConfig, startingWeapon) {
    this.mapConfig      = mapConfig;
    this.startingWeapon = startingWeapon;

    this._running  = false;
    this._paused   = false;
    this._dayTime  = 0.25; // start at dawn
    this._kills    = 0;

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
  }

  _buildSystems() {
    const cfg = this.mapConfig;

    // Audio
    this.audio = new AudioManager();

    // HUD
    this.hud = new HUD(document.getElementById('hud'));
    this.hud.show();

    // Tracking
    this.footprints = new FootprintSystem(this.scene, this.terrain, this.hud);
    this.scat       = new ScatSystem(this.scene, this.terrain, this.hud);

    // Player
    this.player = new Player(
      this.camera,
      this.renderer.domElement,
      this.terrain,
      this.trees,
      this.audio,
    );

    // Spawn player on terrain centre
    const startH = this.terrain.getHeightAt(0, 0);
    this.camera.position.set(0, startH + 1.7, 0);

    // Animals
    this.animalMgr = new AnimalManager(
      this.scene, this.terrain, this.trails, this.water, this.plants, this.audio,
      this.footprints, this.scat,
    );
    this.animalMgr.spawnFromConfig(cfg.animalSpawns, cfg.waterLevel, cfg.heightScale);
    this._totalAnimals = this.animalMgr.list.length;
    this.hud.setKills(0, this._totalAnimals);

    // Weapons
    this.weaponMgr = new WeaponManager(this.scene, this.camera, this.audio, this.startingWeapon);
    this.weaponMgr.setAnimals(this.animalMgr.list);
    this.weaponMgr.setHitCallback((animal, dmg) => {
      animal.takeDamage(dmg);
      if (animal.isDead) {
        this._kills++;
        this.hud.setKills(this._kills, this._totalAnimals);
        this.hud.addTrackLog(`${animal.species} harvested!`);
        if (this._kills >= this._totalAnimals) this._showWin();
      }
    });
  }

  _bindInputs() {
    this._goingToMenu = false;

    // Store all handlers so dispose() can remove them cleanly
    this._onLock = () => { this.audio.init(); };
    this._onUnlock = () => { if (!this._goingToMenu) this._showPause(); };

    this._onKeyDown = e => {
      if (!this.player.isLocked) return;
      switch (e.code) {
        case 'Digit1': this.weaponMgr.switchTo(0); break;
        case 'Digit2': this.weaponMgr.switchTo(1); break;
        case 'Digit3': this.weaponMgr.switchTo(2); break;
        case 'KeyR':   this.weaponMgr.reload();      break;
        case 'KeyM':   this._returnToMenu();          break;
        case 'KeyQ':   this._senseActive = true;      break;
      }
    };

    this._onMouseDown = e => {
      if (!this.player.isLocked) return;
      if (e.button === 0) this.weaponMgr.fire();
      if (e.button === 2) this.weaponMgr.startAim();
    };

    this._onMouseUp = e => {
      if (e.button === 2 && this.player.isLocked) this.weaponMgr.stopAim();
    };

    this._onKeyUp = e => {
      if (e.code === 'KeyQ') this._senseActive = false;
    };

    this._onContextMenu = e => e.preventDefault();
    this._onResumeClick = () => this._resume();
    this._onMapSelectClick = () => this._returnToMenu();

    this.player.controls.addEventListener('lock',   this._onLock);
    this.player.controls.addEventListener('unlock', this._onUnlock);
    window.addEventListener('keydown',      this._onKeyDown);
    window.addEventListener('keyup',        this._onKeyUp);
    window.addEventListener('mousedown',    this._onMouseDown);
    window.addEventListener('mouseup',      this._onMouseUp);
    window.addEventListener('contextmenu',  this._onContextMenu);
    document.getElementById('resume-btn')?.addEventListener('click',     this._onResumeClick);
    document.getElementById('map-select-btn')?.addEventListener('click', this._onMapSelectClick);
  }

  _showWin() {
    this._paused = true;
    if (document.pointerLockElement) document.exitPointerLock();
    // Reuse pause overlay with a win message
    const overlay = document.getElementById('pause-overlay');
    overlay.querySelector('h2').textContent = 'Hunt Complete!';
    overlay.querySelector('h2').style.color = '#c8a96e';
    overlay.style.display = 'flex';
  }

  _showPause() {
    this._paused = true;
    const h2 = document.querySelector('#pause-overlay h2');
    if (h2) { h2.textContent = 'Paused'; h2.style.color = ''; }
    document.getElementById('pause-overlay').style.display = 'flex';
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
    );

    this.footprints.update(dt, this.camera.position);
    this.scat.update(dt, this.camera.position);

    this.hud.update(
      this.player.yaw,
      this.weaponMgr.current,
      this._dayTime,
      dt,
      this.player.isFocused,
    );

    if (this._senseActive) {
      this.hud.updateHunterSense(this.animalMgr.list, this.camera);
    } else {
      this.hud.clearHunterSense();
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateSunPosition() {
    // Sun rises E, sets W; dayTime 0.25=dawn, 0.5=noon, 0.75=dusk
    const angle = (this._dayTime - 0.25) * Math.PI * 2;
    const sunRadius = 150;
    this._sun.position.set(
      Math.sin(angle) * sunRadius,
      Math.cos(angle) * sunRadius,
      60,
    );
    // Dim at night
    const brightness = Math.max(0, Math.sin(this._dayTime * Math.PI * 2 - Math.PI * 0.5) * 0.5 + 0.5);
    this._sun.intensity = this.mapConfig.sunIntensity * (0.1 + brightness * 0.9);
    this._ambient.intensity = 0.2 + brightness * 0.8;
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

    this.player.dispose();
    this.audio.dispose();
    const el = this.renderer.domElement;
    if (el.parentNode) el.parentNode.removeChild(el);
    this.renderer.dispose();
  }
}
