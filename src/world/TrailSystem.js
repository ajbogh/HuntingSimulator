import * as THREE from 'three';
import { randRange } from '../utils/MathUtils.js';

/**
 * Simple waypoint-based game trail system.
 * Trails appear as thin, slightly darker strips on the terrain.
 */
export class TrailSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.waypoints = []; // THREE.Vector3[]
    this.graph = [];     // adjacency: graph[i] = [j, k, ...]
    this._build(mapConfig);
  }

  _build({ seed, waterLevel, heightScale }) {
    const half = this.terrain.size * 0.5 - 20;
    const count = 30;

    // Generate waypoints on traversable terrain
    let attempts = 0;
    while (this.waypoints.length < count && attempts++ < 500) {
      const x = randRange(-half, half);
      const z = randRange(-half, half);
      const h = this.terrain.getHeightAt(x, z);
      const slope = this.terrain.getSlopeAt(x, z);
      if (h < waterLevel + 1 || slope > 0.55 || h > heightScale * 0.75) continue;
      this.waypoints.push(new THREE.Vector3(x, h + 0.05, z));
      this.graph.push([]);
    }

    // Connect nearby waypoints (within 60m)
    for (let i = 0; i < this.waypoints.length; i++) {
      for (let j = i + 1; j < this.waypoints.length; j++) {
        const d = this.waypoints[i].distanceTo(this.waypoints[j]);
        if (d < 60) {
          this.graph[i].push(j);
          this.graph[j].push(i);
        }
      }
    }

    // Visual trail strips (thin quads along each edge)
    const trailMat = new THREE.MeshLambertMaterial({
      color: 0x4a3a28,
      transparent: true,
      opacity: 0.55,
    });

    for (let i = 0; i < this.waypoints.length; i++) {
      for (const j of this.graph[i]) {
        if (j <= i) continue; // avoid duplicates
        this._drawStrip(this.waypoints[i], this.waypoints[j], trailMat);
      }
    }
  }

  _drawStrip(a, b, mat) {
    const segments = 8;
    const width = 0.9;
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    dir.normalize();

    const right = new THREE.Vector3(-dir.z, 0, dir.x); // perpendicular
    const verts = [];
    const indices = [];

    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const cx = a.x + dir.x * len * t;
      const cz = a.z + dir.z * len * t;
      const cy = this.terrain.getHeightAt(cx, cz) + 0.04;
      verts.push(
        cx - right.x * width*0.5, cy, cz - right.z * width*0.5,
        cx + right.x * width*0.5, cy, cz + right.z * width*0.5,
      );
      if (s < segments) {
        const base = s * 2;
        indices.push(base, base+1, base+2, base+1, base+3, base+2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    this.scene.add(mesh);
  }

  /**
   * Return nearest waypoint index to (x, z).
   */
  nearestWaypoint(x, z) {
    let best = 0, bestD2 = Infinity;
    for (let i = 0; i < this.waypoints.length; i++) {
      const dx = this.waypoints[i].x - x;
      const dz = this.waypoints[i].z - z;
      const d2 = dx*dx + dz*dz;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  }

  /**
   * Simple BFS path from waypoint si to waypoint ei.
   * Returns array of waypoint indices.
   */
  findPath(si, ei) {
    if (si === ei) return [si];
    const visited = new Set([si]);
    const queue = [[si, [si]]];
    while (queue.length) {
      const [cur, path] = queue.shift();
      for (const nb of this.graph[cur]) {
        if (nb === ei) return [...path, nb];
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push([nb, [...path, nb]]);
        }
      }
    }
    return [si]; // fallback: stay
  }
}
