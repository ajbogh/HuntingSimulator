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
const BASE_SENS      = 0.002;  // radians per raw pixel at 1.0 sensitivity
const AIM_MULTIPLIER = 0.4;    // reduced sensitivity while aiming

// Vertical look clamp (mirrors PointerLockControls math)
const MAX_POLAR = Math.PI * 0.95;
const MIN_POLAR = Math.PI * 0.05;
const V_MAX =  Math.PI / 2 - MIN_POLAR; //  ≈ +81°
const V_MIN =  Math.PI / 2 - MAX_POLAR; //  ≈ −81°

export class Player {
  constructor(camera, domElement, terrain, treeSystem, rockSystem, waterSystem, audioManager, sensitivity = 1.0, cabin = null) {
    this.camera      = camera;
    this.terrain     = terrain;
    this.treeSystem  = treeSystem;
    this.rockSystem  = rockSystem;
    this.waterSystem = waterSystem;
    this.audio       = audioManager;
    this.sensitivity = sensitivity;
    this.cabin       = cabin;

    // State
    this.isSprinting = false;
    this.isCrouching = false;
    this.isFocused   = false;
    this.isAiming    = false;
    this.isPrecisionMode = false;
    this.noiseLevel  = 0;

    // Movement
    this._keys    = {};
    this._lastPos = new THREE.Vector3();
    this._stepDist = 0;

    // Rotation targets (for elasticity/smoothing)
    this._targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._targetEuler.setFromQuaternion(this.camera.quaternion);

    // Position (shared with camera)
    this.position = camera.position;

    // ── Mouse Look State ──────────────────────────────────────────
    // We maintain rotation in our Euler object and apply it to the camera.
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._euler.setFromQuaternion(this.camera.quaternion);

    // ── PointerLockControls (lock/unlock management only) ──────────
    // We disable PointerLockControls' built-in mouse look (pointerSpeed=0)
    // and handle rotation ourselves for better control and raw input support.
    this.controls = new PointerLockControls(camera, domElement);
    this.controls.pointerSpeed = 0; 

    // Directly apply raw mouse deltas as they arrive
    this._onMouseMove = e => {
      if (!this.controls.isLocked) return;

      const isPrecise = this.isAiming && (this._keys['ControlLeft'] || this._keys['ControlRight']);
      const sensMultiplier = this.isAiming ? (this.sensitivity * AIM_MULTIPLIER) : this.sensitivity;
      
      // Precision multiplier only applies if zoomed AND holding Ctrl
      const precisionMult = isPrecise ? 0.2 : 1.0;
      const finalSens = BASE_SENS * sensMultiplier * precisionMult;

      // Update the target rotation
      this._targetEuler.y -= e.movementX * finalSens;
      this._targetEuler.x -= e.movementY * finalSens;
      this._targetEuler.x = clamp(this._targetEuler.x, V_MIN, V_MAX);
      
      // If NOT in precision mode, snap the actual euler immediately for raw 1:1 feel
      if (!isPrecise) {
        this._euler.copy(this._targetEuler);
        this.camera.quaternion.setFromEuler(this._euler);
      }
    };
    document.addEventListener('mousemove', this._onMouseMove);

    this._bindKeys();
    this._bindPointerLock(domElement);
  }

  _bindKeys() {
    window.addEventListener('keydown', e => { 
      this._keys[e.code] = true;
      
      // Handle toggle for crouch (Back on Ctrl)
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        e.preventDefault(); 
        this.isCrouching = !this.isCrouching;
      }
      
      // Block common browser shortcuts that might interfere with WASD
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
      if (!this.controls.isLocked) this.lock();
    });
  }

  get isLocked() { return this.controls.isLocked; }
  
  lock() {
    // Attempt to use unadjustedMovement (raw input) if supported.
    // This is crucial for high-polling mice to avoid screen-edge 'sticking'.
    const el = this.controls.domElement;
    if (el.requestPointerLock) {
      el.requestPointerLock({
        unadjustedMovement: true,
      }).catch(() => {
        // Fallback for older browsers or if the flag is rejected
        el.requestPointerLock();
      });
    } else {
      this.controls.lock();
    }
  }

  lock() { this.controls.lock(); }

  /** Force a specific rotation (useful for spawning). */
  setRotation(yaw, pitch = 0) {
    this._euler.y = yaw;
    this._euler.x = pitch;
    this._euler.x = clamp(this._euler.x, V_MIN, V_MAX);
    this._targetEuler.copy(this._euler);
    this.camera.quaternion.setFromEuler(this._euler);
  }

  update(dt) {
    if (!this.controls.isLocked) return;

    // ── Mouse Look Elasticity (Precision Mode Only) ────────────────
    const isPrecise = this.isAiming && (this._keys['ControlLeft'] || this._keys['ControlRight']);
    
    if (isPrecise) {
      // Smoothly interpolate current euler toward target
      const lerpSpeed = 12;
      this._euler.x += (this._targetEuler.x - this._euler.x) * (1 - Math.exp(-lerpSpeed * dt));
      this._euler.y += (this._targetEuler.y - this._euler.y) * (1 - Math.exp(-lerpSpeed * dt));
      this.camera.quaternion.setFromEuler(this._euler);
    }
    // Note: Non-precise state is handled directly in _onMouseMove for zero latency.

    const keys = this._keys;
    this.isSprinting = keys['ShiftLeft']   || keys['ShiftRight'];
    this.isFocused   = keys['KeyF'];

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
    
    if (this.treeSystem) this.treeSystem.resolveCollision(this.position);
    if (this.rockSystem) this.rockSystem.resolveCollision(this.position);
    
    let cabinH = -999;
    if (this.cabin) {
      const h = this.cabin.resolveCollision(this.position);
      if (h !== null) cabinH = h;
    }

    const eyeH = this.isCrouching ? CROUCH_HEIGHT : EYE_HEIGHT;
    const terrainH = this.terrain.getHeightAt(this.position.x, this.position.z);
    const waterH = this.waterSystem ? this.waterSystem.waterLevel : -999;
    
    // Walk on top of water or cabin steps if higher than terrain
    const groundH = Math.max(terrainH, waterH, cabinH);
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
    // Use -dir.z so that looking North (-Z) results in 0 radians,
    // which aligns with the MapUI and HUD compass conventions.
    return Math.atan2(dir.x, -dir.z);
  }

  dispose() {
    document.removeEventListener('mousemove', this._onMouseMove);
  }
}
