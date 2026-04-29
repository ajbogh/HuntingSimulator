import * as THREE from 'three';

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const randRange = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(randRange(min, max + 1));

/**
 * Shortest angular difference between two angles (radians), range [-PI, PI].
 */
export function angleDiff(a, b) {
  let d = b - a;
  while (d >  Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Return a Vector3 snapped to the terrain surface at (x, z).
 * @param {number} x
 * @param {number} z
 * @param {import('../terrain/Terrain.js').Terrain} terrain
 * @param {number} yOffset  - additional height above ground
 */
export function vecOnTerrain(x, z, terrain, yOffset = 0) {
  const y = terrain.getHeightAt(x, z);
  return new THREE.Vector3(x, y + yOffset, z);
}

/**
 * Bilinear interpolation of 4 corner values.
 */
export function bilinear(fx, fz, v00, v10, v01, v11) {
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fz);
}

/** deg → rad */
export const DEG2RAD = Math.PI / 180;
/** rad → deg */
export const RAD2DEG = 180 / Math.PI;

/**
 * Flat (XZ) distance between two THREE.Vector3 (ignores Y).
 */
export function dist2D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx*dx + dz*dz);
}

/**
 * Signed angle (yaw) of a direction Vector3, measured from -Z (north).
 */
export function yawOf(dir) {
  return Math.atan2(dir.x, dir.z);
}

const _v2 = new THREE.Vector2();
/**
 * Check if point P is within a cone:
 *   origin O, forward direction F (normalized), half-angle in radians.
 */
export function inCone(origin, forward, point, halfAngleRad) {
  _v2.set(point.x - origin.x, point.z - origin.z).normalize();
  const fwd2 = { x: forward.x, y: forward.z };
  const dot = _v2.x * fwd2.x + _v2.y * fwd2.y;
  return dot >= Math.cos(halfAngleRad);
}

/**
 * Wrap value into [0, max).
 */
export function wrap(v, max) {
  return ((v % max) + max) % max;
}

/**
 * Smoothly interpolates from angle a to b (radians).
 */
export function lerpAngle(a, b, t) {
  const d = angleDiff(a, b);
  return a + d * t;
}
