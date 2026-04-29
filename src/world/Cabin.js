import * as THREE from 'three';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * A small log cabin for the player to sell harvested game.
 */
export class Cabin {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.mesh = new THREE.Group();
    
    this._build();
    
    // Position at world center (0,0,0) adjusted for terrain height
    const h = this.terrain.getHeightAt(0, 0);
    this.mesh.position.set(0, h, 0);
    this.scene.add(this.mesh);
    
    // Interaction area (the door)
    // Cabin is 6x4x4. Door is at Z=2.15. 
    // Player is blocked at Z=2.5, so trigger must extend beyond that.
    this.doorTrigger = new THREE.Box3(
      new THREE.Vector3(-0.8, h, 2.0),
      new THREE.Vector3(0.8, h + 2.5, 3.2)
    );
  }

  _build() {
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 }); // Brown
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2d4c2d }); // Forest Green
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x7b241c }); // Rustic Red

    // ── Foundation (Concrete) ───────────────────────────────────────
    const foundMat = new THREE.MeshStandardMaterial({ color: 0x888888 }); // Grey
    const found = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4, 4.2), foundMat);
    found.position.y = -2; // Extends 4m down from the cabin floor
    this.mesh.add(found);

    // ── Steps (Wooden) ──────────────────────────────────────────────
    const stepMat = logMat;
    const stepWidth = 1.6;
    const stepDepth = 0.4;
    const stepHeight = 0.2;
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(stepWidth, stepHeight, stepDepth), stepMat);
      // Positioned in front of the door, descending and moving outward
      step.position.set(0, -i * stepHeight - 0.1, 2.1 + i * 0.3);
      this.mesh.add(step);
    }

    // ── Walls (Built of logs) ────────────────────────────────────────
    const logRadius = 0.18;
    const logHeight = 6;
    const logWidth = 4;
    const logsPerWall = Math.floor(3.5 / (logRadius * 2));
    
    const logGeoLong = new THREE.CylinderGeometry(logRadius, logRadius, logHeight, 8);
    logGeoLong.rotateZ(Math.PI / 2);
    const logGeoShort = new THREE.CylinderGeometry(logRadius, logRadius, logWidth, 8);
    logGeoShort.rotateX(Math.PI / 2);

    for (let i = 0; i < logsPerWall; i++) {
      const y = logRadius + i * (logRadius * 1.8); // Slight overlap
      
      // Side Walls (Long)
      [ -logWidth/2, logWidth/2 ].forEach(z => {
        const log = new THREE.Mesh(logGeoLong, logMat);
        log.position.set(0, y, z);
        log.castShadow = true;
        log.receiveShadow = true;
        this.mesh.add(log);
      });

      // Front/Back Walls (Short)
      // Staggered height for interlocking look
      [ -logHeight/2, logHeight/2 ].forEach(x => {
        const log = new THREE.Mesh(logGeoShort, logMat);
        log.position.set(x, y + logRadius, 0);
        log.castShadow = true;
        log.receiveShadow = true;
        this.mesh.add(log);
      });
    }

    // ── Corner Ends (Protrusions) ────────────────────────────────────
    const endLen = 0.4;
    const endGeoLong = new THREE.CylinderGeometry(logRadius, logRadius, endLen, 8);
    endGeoLong.rotateZ(Math.PI / 2);
    const endGeoShort = new THREE.CylinderGeometry(logRadius, logRadius, endLen, 8);
    endGeoShort.rotateX(Math.PI / 2);

    for (let i = 0; i < logsPerWall; i++) {
      const y = logRadius + i * (logRadius * 1.8);
      
      // Protruding ends for long logs
      [ -logWidth/2, logWidth/2 ].forEach(z => {
        [ -logHeight/2 - endLen/2, logHeight/2 + endLen/2 ].forEach(x => {
          const end = new THREE.Mesh(endGeoLong, logMat);
          end.position.set(x, y, z);
          this.mesh.add(end);
        });
      });

      // Protruding ends for short logs
      [ -logHeight/2, logHeight/2 ].forEach(x => {
        [ -logWidth/2 - endLen/2, logWidth/2 + endLen/2 ].forEach(z => {
          const end = new THREE.Mesh(endGeoShort, logMat);
          end.position.set(x, y + logRadius, z);
          this.mesh.add(end);
        });
      });
    }

    // Interior backing (to prevent seeing through gaps)
    const backing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.7, 3.6), logMat);
    backing.position.y = 1.35;
    this.mesh.add(backing);

    // Roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2, 4), roofMat);
    roof.position.y = 4.1; // Lowered from 4.5 (3.5 + 1)
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.mesh.add(roof);

    // Door (Visual)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.2), doorMat);
    door.position.set(0, 1.1, 2.15);
    this.mesh.add(door);

    // Door Handle
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.2 });
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), handleMat);
    handle.position.set(0.4, 1.1, 2.26);
    this.mesh.add(handle);

    // Windows
    const winMat = new THREE.MeshStandardMaterial({ 
      color: 0xadd8e6, // Light blue
      emissive: 0x223344, 
      roughness: 0.1 
    });
    const winGeo = new THREE.BoxGeometry(0.8, 0.8, 0.1);

    // Front windows (either side of door)
    [ -1.8, 1.8 ].forEach(x => {
      const window = new THREE.Mesh(winGeo, winMat);
      window.position.set(x, 1.8, 2.15); // Match door Z
      this.mesh.add(window);
    });

    // Side window
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 1.2), winMat);
    sideWin.position.set(3.15, 1.8, 0); // Match log protrusion
    this.mesh.add(sideWin);

    // Window Frames (+ shape)
    const frameMat = doorMat; // Reuse red door material
    
    // Front frames
    [ -1.8, 1.8 ].forEach(x => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), frameMat);
      vBar.position.set(x, 1.8, 2.2);
      this.mesh.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.1), frameMat);
      hBar.position.set(x, 1.8, 2.2);
      this.mesh.add(hBar);
    });

    // Side frame
    const vBarSide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), frameMat);
    vBarSide.position.set(3.2, 1.8, 0);
    this.mesh.add(vBarSide);
    const hBarSide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2), frameMat);
    hBarSide.position.set(3.2, 1.8, 0);
    this.mesh.add(hBarSide);

    // Chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 0.6), roofMat);
    chimney.position.set(1.8, 3.8, -0.8); // Slightly lower to sit better on the new roof height
    this.mesh.add(chimney);
  }

  /**
   * Keep the player outside the cabin's footprint.
   * Cabin is roughly 6x4 centered at (0, 0).
   * Returns suggested Y height if on steps.
   */
  resolveCollision(pos) {
    const margin = 0.5;
    const halfW = 3 + margin;
    const halfD = 2 + margin;
    
    const dx = pos.x - this.mesh.position.x;
    const dz = pos.z - this.mesh.position.z;

    // 1. Check for steps (Height detection)
    // Steps are at X: -1.0..1.0, Z: 2.1..4.0
    if (Math.abs(dx) < 1.0 && dz >= 2.1 && dz <= 4.0) {
      // 6 steps, total 1.2m drop (0.2m each)
      // dz=2.1 is top (y=0), dz=4.0 is bottom (y=-1.2)
      const t = (dz - 2.1) / 1.9; // 0 at top, 1 at bottom
      const stepY = this.mesh.position.y - (t * 1.2);
      return stepY;
    }
    
    // 2. Body collision
    if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
      // Find shortest escape vector
      const overlapX = halfW - Math.abs(dx);
      const overlapZ = halfD - Math.abs(dz);
      
      if (overlapX < overlapZ) {
        pos.x += dx > 0 ? overlapX : -overlapX;
      } else {
        pos.z += dz > 0 ? overlapZ : -overlapZ;
      }
    }
    return null;
  }

  get hittableMesh() {
    return this.mesh;
  }

  checkCollision(playerPos) {
    // Basic distance check first for performance
    const distSq = playerPos.distanceToSquared(this.mesh.position);
    if (distSq > 16) return false;
    
    return this.doorTrigger.containsPoint(playerPos);
  }
}
