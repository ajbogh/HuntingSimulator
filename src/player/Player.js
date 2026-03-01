import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { clamp, dist2D } from '../utils/MathUtils.js';

const WALK_SPEED        = 5.0;
const SPRINT_SPEED      = 10.0;
const CROUCH_SPEED      = 2.5;
const EYE_HEIGHT        = 1.7;
const CROUCH_HEIGHT     = 0.9;
const FOOTSTEP_INTERVAL = 0.55; // metres between footstep sounds

// Mouse look tuning
const SENS_NORMAL = 0.0015; // radians per raw pixel
const SENS_AIM    = 0.0007; // reduced sensitivity while aiming
const SMOOTH_NORMAL = 12;   // exponential smoothing speed — normal
const SMOOTH_AIM    = 22;   // snappier when aiming (less lag for precise shots)

// Vertical look clamp (mirrors PointerLockControls math)
const MAX_POLAR = Math.PI * 0.95;
const MIN_POLAR = Math.PI * 0.05;
const V_MAX =  Math.PI / 2 - MIN_POLAR; //  ≈ +81°
const V_MIN =  Math.PI / 2 - MAX_POLAR; //  ≈ −81°

export class Player {
  constructor(camera, domElement, terrain, treeSystem, waterSystem, audioManager) {
    this.camera      = camera;
    this.terrain     = terrain;
    this.treeSystem  = treeSystem;
    this.waterSystem = waterSystem;
    this.audio       = audioManager;

    // State
    this.isSprinting = false;
    this.isCrouching = false;
    this.isFocused   = false;
    this.isAiming    = false;
    this.noiseLevel  = 0;

    // Movement
    this._keys    = {};
    this._lastPos = new THREE.Vector3();
    this._stepDist = 0;

    // Position (shared with camera)
    this.position = camera.position;

    // ── Smooth mouse look ──────────────────────────────────────────
    // We disable PointerLockControls' built-in mouse look (pointerSpeed=0)
    // and handle rotation ourselves with a per-frame exponential filter.
    this._euler   = new THREE.Euler(0, 0, 0, 'YXZ');
    this._rawDX   = 0; // raw pixel delta accumulated since last frame
    this._rawDY   = 0;
    this._smoothDX = 0; // smoothed delta (carries inertia between frames)
    this._smoothDY = 0;

    // ── PointerLockControls (lock/unlock management only) ──────────
    this.controls = new PointerLockControls(camera, domElement);
    this.controls.pointerSpeed = 0; // disable built-in look; we apply it ourselves

    // Collect raw mouse delta (do NOT let PointerLockControls touch rotation)
    this._onMouseMove = e => {
      if (!this.controls.isLocked) return;
      this._rawDX += e.movementX;
      this._rawDY += e.movementY;
    };
    document.addEventListener('mousemove', this._onMouseMove);

    this._bindKeys();
    this._bindPointerLock(domElement);
  }

  _bindKeys() {
    window.addEventListener('keydown', e => { 
      this._keys[e.code] = true;
      
      // Handle toggle for crouch
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        e.preventDefault(); // Block browser shortcuts like Ctrl+W if possible
        this.isCrouching = !this.isCrouching;
      }
      
      // Block common browser shortcuts that might interfere
      if (e.ctrlKey && (e.code === 'KeyW' || e.code === 'KeyR' || e.code === 'KeyS' || e.code === 'KeyD')) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => { 
      this._keys[e.code] = false; 
    });
  }

  _bindPointerLock(el) {
    el.addEventListener('click', () => {
      if (!this.controls.isLocked) this.controls.lock();
    });
  }

  get isLocked() { return this.controls.isLocked; }
  lock()   { this.controls.lock();   }
  unlock() { this.controls.unlock(); }

  update(dt) {
    if (!this.controls.isLocked) return;

    const keys = this._keys;
    this.isSprinting = keys['ShiftLeft']   || keys['ShiftRight'];
    // isCrouching is now a toggle handled in _bindKeys
    this.isFocused   = keys['KeyF'];

    // ── Smooth mouse look ──────────────────────────────────────────
    const smoothSpeed = this.isAiming ? SMOOTH_AIM : SMOOTH_NORMAL;
    const sens        = this.isAiming ? SENS_AIM   : SENS_NORMAL;

    // Exponential low-pass: closes (rawD - smoothD) by smoothSpeed*dt each frame.
    // At 60 fps (dt≈0.016): normal factor≈0.19 (light lag), aim factor≈0.30 (snappy).
    const alpha = Math.min(1.0, smoothSpeed * dt);
    this._smoothDX += (this._rawDX - this._smoothDX) * alpha;
    this._smoothDY += (this._rawDY - this._smoothDY) * alpha;
    this._rawDX = 0;
    this._rawDY = 0;

    this._euler.setFromQuaternion(this.camera.quaternion);
    this._euler.y -= this._smoothDX * sens;
    this._euler.x -= this._smoothDY * sens;
    this._euler.x  = clamp(this._euler.x, V_MIN, V_MAX);
    this.camera.quaternion.setFromEuler(this._euler);

    // ── WASD movement ──────────────────────────────────────────────
    const speed = this.isCrouching ? CROUCH_SPEED
                : this.isSprinting ? SPRINT_SPEED
                : WALK_SPEED;

    const forward = new THREE.Vector3();
    const right   = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0; forward.normalize();
    right.crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();

    const move = new THREE.Vector3();
    if (keys['KeyW'] || keys['ArrowUp'])    move.add(forward);
    if (keys['KeyS'] || keys['ArrowDown'])  move.sub(forward);
    if (keys['KeyA'] || keys['ArrowLeft'])  move.sub(right);
    if (keys['KeyD'] || keys['ArrowRight']) move.add(right);

    const isMoving = move.lengthSq() > 0;
    if (isMoving) {
      move.normalize().multiplyScalar(speed * dt);
      this.position.x += move.x;
      this.position.z += move.z;
    }

    // Boundary + tree collision + terrain follow
    const half = this.terrain.size * 0.5 - 3;
    this.position.x = clamp(this.position.x, -half, half);
    this.position.z = clamp(this.position.z, -half, half);
    this.treeSystem.resolveCollision(this.position);
    const eyeH = this.isCrouching ? CROUCH_HEIGHT : EYE_HEIGHT;
    const terrainH = this.terrain.getHeightAt(this.position.x, this.position.z);
    const waterH = this.waterSystem ? this.waterSystem.waterLevel : -999;
    
    // Walk on top of water if terrain is below it
    const groundH = Math.max(terrainH, waterH);
    this.position.y = groundH + eyeH;

    // ── Noise level ────────────────────────────────────────────────
    this.noiseLevel = !isMoving      ? 0
                    : this.isCrouching ? 0.3
                    : this.isSprinting ? 1.0
                    :                    0.6;

    // ── Footsteps ──────────────────────────────────────────────────
    this._stepDist += dist2D(this.position, this._lastPos);
    this._lastPos.copy(this.position);
    if (this._stepDist >= FOOTSTEP_INTERVAL && isMoving) {
      this._stepDist = 0;
      if (this.audio) this.audio.playFootstep(this.noiseLevel);
    }
  }

  /** Horizontal yaw angle (radians, for compass). */
  get yaw() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return Math.atan2(dir.x, dir.z);
  }

  dispose() {
    document.removeEventListener('mousemove', this._onMouseMove);
  }
}
