import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Noise } from '../utils/Noise.js';
import { randRange } from '../utils/MathUtils.js';
import { createBarkTexture, createLeafTexture, createCactusTexture } from '../utils/TextureUtils.js';

const COLLISION_RADIUS = 1.0; // metres — player push-out

export class TreeSystem {
  constructor(scene, terrain, mapConfig) {
    this.scene = scene;
    this.terrain = terrain;
    this.mapConfig = mapConfig;
    this.treeData = []; // { x, z, radius }
    this._meshes = [];
    
    // Create textures
    if (this.mapConfig.isWinter) {
      this.barkTexture = createBarkTexture('#4d3b35', '#a0a0a0'); // Frosty bark
      this.coniferTexture = createLeafTexture('#1a301a', '#ffffff', true); // Snow on needles
      this.deciduousTexture = createLeafTexture('#3a3a3a', '#ffffff', false); // Bare/snowy branches
    } else if (this.mapConfig.isDesert) {
      this.cactusTexture = createCactusTexture();
    } else {
      this.barkTexture = createBarkTexture();
      this.coniferTexture = createLeafTexture('#2d5a2d', '#3d8a3d', true);
      this.deciduousTexture = createLeafTexture('#3a6a1a', '#4a7a2a', false);
    }
    
    this._build();
  }

  _build() {
    const { treeCount, treeTypes, seed, waterLevel } = this.mapConfig;
    const rng = new Noise(seed + 1);
    
    const cactusCount = treeTypes.includes('cactus') ? treeCount : 0;
    const coniferCount = treeTypes.includes('deciduous')
      ? Math.floor((treeCount - cactusCount) * 0.6)
      : (treeCount - cactusCount);
    const deciduousCount = treeCount - cactusCount - coniferCount;

    const placed = [];
    const attempts = treeCount * 20;
    const half = this.terrain.size * 0.5 - 10;

    for (let i = 0; i < attempts && placed.length < treeCount; i++) {
      const x = randRange(-half, half);
      const z = randRange(-half, half);
      const h = this.terrain.getHeightAt(x, z);
      const slope = this.terrain.getSlopeAt(x, z);
      if (h < waterLevel + 0.5 || slope > 0.65) continue;
      // use noise density map to cluster trees
      const density = (rng.perlin2(x * 0.01, z * 0.01) + 1) * 0.5;
      if (Math.random() > density * 0.85 + 0.15) continue;
      placed.push({ x, z, h });
    }

    // Build InstancedMesh for conifers
    if (coniferCount > 0 && placed.length > 0) {
      const cnt = Math.min(coniferCount, placed.length);
      this._buildConifers(placed.slice(0, cnt));
    }
    // Build deciduous with remaining positions
    if (deciduousCount > 0 && placed.length > coniferCount + cactusCount) {
      const rest = placed.slice(coniferCount + cactusCount, coniferCount + cactusCount + deciduousCount);
      if (rest.length > 0) this._buildDeciduous(rest);
    }
    
    // Build cactuses
    if (cactusCount > 0 && placed.length > 0) {
      const cnt = Math.min(cactusCount, placed.length);
      this._buildCactuses(placed.slice(0, cnt));
    }
  }

  _buildCactuses(positions) {
    const cactusGeos = [];
    
    // Main Trunk (Saguaro style)
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.25, 4.0, 8);
    trunkGeo.translate(0, 2.0, 0);
    cactusGeos.push(trunkGeo);

    // Arms
    const numArms = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < numArms; i++) {
        const armHeight = 1.0 + Math.random() * 1.5;
        const side = Math.random() > 0.5 ? 1 : -1;
        const angle = Math.random() * Math.PI * 2;
        
        // Elbow
        const elbowGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.8, 6);
        elbowGeo.rotateZ(Math.PI * 0.5 * side);
        elbowGeo.translate(0.4 * side, armHeight, 0);
        elbowGeo.rotateY(angle);
        cactusGeos.push(elbowGeo);
        
        // Upright part of arm
        const upArmGeo = new THREE.CylinderGeometry(0.15, 0.15, 1.5, 6);
        upArmGeo.translate(0.8 * side, armHeight + 0.7, 0);
        upArmGeo.rotateY(angle);
        cactusGeos.push(upArmGeo);
        
        // Cap
        const capGeo = new THREE.SphereGeometry(0.15, 6, 6);
        capGeo.translate(0.8 * side, armHeight + 1.45, 0);
        capGeo.rotateY(angle);
        cactusGeos.push(capGeo);
    }
    
    // Top cap
    const topCapGeo = new THREE.SphereGeometry(0.2, 8, 8);
    topCapGeo.translate(0, 4, 0);
    cactusGeos.push(topCapGeo);

    const mergedGeo = BufferGeometryUtils.mergeGeometries(cactusGeos);
    const material = new THREE.MeshLambertMaterial({
        map: this.cactusTexture,
        color: 0xffffff
    });

    const mesh = new THREE.InstancedMesh(mergedGeo, material, positions.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach(({ x, z, h }, i) => {
        const scale = 0.6 + Math.random() * 0.8;
        const rotY = Math.random() * Math.PI * 2;
        
        dummy.position.set(x, h, z);
        dummy.scale.set(scale, scale, scale);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        
        mesh.setMatrixAt(i, dummy.matrix);
        this.treeData.push({ x, z, radius: COLLISION_RADIUS * 0.6 * scale });
    });

    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._meshes.push(mesh);
  }

  _buildConifers(positions) {
    // 1. Create Trunk & Branch Geometry (Wood)
    const woodGeos = [];
    
    // Main Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.05, 0.25, 6.0, 7);
    trunkGeo.translate(0, 3.0, 0); 
    woodGeos.push(trunkGeo);

    // Branches — Noble Fir profile: 12 rings from 0.8 m to 5.4 m.
    // Nearly horizontal at base, angling upward near crown.
    // Strong taper: base branches ~2.2 m, crown branches ~0.15 m.
    const branchRings = 12;
    for (let r = 0; r < branchRings; r++) {
      const rf        = r / (branchRings - 1);
      const height    = 1.8 + rf * 3.6;           // 1.8 m → 5.4 m (bare lower trunk)
      const ringScale = 1.0 - rf * 0.93;          // 1.0 at base → 0.07 near crown
      // Lower rings: 6 branches; upper third: 4, then 3
      const count     = rf < 0.55 ? 6 : rf < 0.8 ? 4 : 3;
      // Noble Fir: base branches nearly horizontal (0.48π ≈ 86°), upper branches uptilted (0.30π ≈ 54°)
      const branchAngle = Math.PI * (0.48 - rf * 0.18);

      for (let b = 0; b < count; b++) {
        const angle  = (b / count) * Math.PI * 2 + (r * 0.61);
        const length = (2.2 + Math.random() * 0.4) * ringScale;

        const branchGeo = new THREE.CylinderGeometry(0.004, 0.022, length, 4);
        branchGeo.rotateX(branchAngle);
        branchGeo.translate(0, length * 0.5, 0);
        branchGeo.rotateY(angle);
        branchGeo.translate(0, height, 0);
        woodGeos.push(branchGeo);
      }
    }

    // Tip spike — single narrow leader at the very top
    const tipGeo = new THREE.CylinderGeometry(0, 0.06, 0.8, 5);
    tipGeo.translate(0, 5.4 + 0.4, 0); // sits just above the last branch ring
    woodGeos.push(tipGeo);

    const woodGeo = BufferGeometryUtils.mergeGeometries(woodGeos);
    const woodMat = new THREE.MeshLambertMaterial({
      map: this.barkTexture,
      color: 0xffffff
    });

    // 2. Create Needle Clump Geometry — mirrors branch ring layout exactly
    const foliageGeos = [];
    for (let r = 0; r < branchRings; r++) {
      const rf          = r / (branchRings - 1);
      const height      = 1.8 + rf * 3.6;
      const ringScale   = 1.0 - rf * 0.93;
      const count       = rf < 0.55 ? 6 : rf < 0.8 ? 4 : 3;
      const branchAngle = Math.PI * (0.48 - rf * 0.18);

      for (let b = 0; b < count; b++) {
        const angle  = (b / count) * Math.PI * 2 + (r * 0.61);
        const length = (2.2 + Math.random() * 0.4) * ringScale;

        const clumpsPerBranch = 5;
        for (let c = 0; c < clumpsPerBranch; c++) {
          if (Math.random() < 0.1) continue; // skip ~10% of clumps
          const t          = (c + 1) / clumpsPerBranch;
          const needleSize = (0.5 + Math.random() * 0.18) * ringScale;
          const p1 = new THREE.PlaneGeometry(needleSize, needleSize);
          const p2 = p1.clone().rotateY(Math.PI * 0.5);
          const p3 = p1.clone().rotateX(Math.PI * 0.5);
          const clump = BufferGeometryUtils.mergeGeometries([p1, p2, p3]);

          const dist = length * t;
          const bx = Math.sin(angle) * dist * Math.sin(branchAngle);
          const bz = Math.cos(angle) * dist * Math.sin(branchAngle);
          const by = height + Math.cos(branchAngle) * dist;

          clump.translate(bx, by, bz);
          foliageGeos.push(clump);
        }
      }
    }

    const foliageGeo = BufferGeometryUtils.mergeGeometries(foliageGeos);
    // alphaTest-only (no transparent:true) keeps this in the opaque render pass,
    // preventing needle planes from blocking transparent deciduous leaves behind them.
    const foliageMat = new THREE.MeshLambertMaterial({
      map: this.coniferTexture,
      alphaTest: 0.2,
      side: THREE.DoubleSide
    });

    const trunkMesh   = new THREE.InstancedMesh(woodGeo,    woodMat,    positions.length);
    const canopyMesh  = new THREE.InstancedMesh(foliageGeo, foliageMat, positions.length);
    trunkMesh.castShadow  = true;
    canopyMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach(({ x, z, h }, i) => {
      // Bias toward taller trees; pow < 1 skews distribution high
      const scaleH = 0.7 + Math.pow(Math.random(), 0.6) * 1.8; // 0.7–2.5, mostly tall
      // Width is always a fraction of height — pines are never fatter than they are tall
      const scaleW = scaleH * (0.36 + Math.random() * 0.14);   // 36–50% of height
      const rotY = Math.random() * Math.PI * 2;

      dummy.position.set(x, h, z);
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(i, dummy.matrix);
      canopyMesh.setMatrixAt(i, dummy.matrix);

      this.treeData.push({ x, z, radius: COLLISION_RADIUS * scaleW });
    });

    trunkMesh.instanceMatrix.needsUpdate  = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkMesh, canopyMesh);
    this._meshes.push(trunkMesh, canopyMesh);
  }

  _buildDeciduous(positions) {
    // 1. Create Wood Geometry
    const woodGeos = [];
    
    // Main Trunk
    const trunkHeight = 6.0;
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.35, trunkHeight, 7);
    trunkGeo.translate(0, trunkHeight * 0.5, 0);
    woodGeos.push(trunkGeo);

    // 3-4 Thicker Horizontal Branches (Sub-trunks)
    const numBranches = 3 + Math.floor(Math.random() * 2);
    const branchHeight = 3.5;
    const foliageGeos = [];

    for (let i = 0; i < numBranches; i++) {
      const angle = (i / numBranches) * Math.PI * 2 + (Math.random() * 0.5);
      const branchLength = 2.5 + Math.random() * 1.5;
      
      // Substantial branch (smaller trunk)
      const bGeo = new THREE.CylinderGeometry(0.06, 0.15, branchLength, 6);
      // Rotate to horizontal and tilt up slightly
      bGeo.rotateZ(Math.PI * 0.45); 
      bGeo.translate(0, branchLength * 0.5, 0);
      bGeo.rotateY(angle);
      bGeo.translate(0, branchHeight + (Math.random() * 1.0), 0);
      woodGeos.push(bGeo);

      // Large foliage clump at the end of each branch
      const clumpSize = 1.8 + Math.random() * 1.0;
      const s1 = new THREE.SphereGeometry(clumpSize, 8, 8);
      const s2 = new THREE.SphereGeometry(clumpSize * 0.8, 8, 8);
      s2.translate(clumpSize * 0.5, clumpSize * 0.4, 0);
      const s3 = new THREE.SphereGeometry(clumpSize * 0.8, 8, 8);
      s3.translate(-clumpSize * 0.4, clumpSize * 0.6, clumpSize * 0.3);
      
      const clump = BufferGeometryUtils.mergeGeometries([s1, s2, s3]);
      
      // Position at the end of the branch
      const dist = branchLength * 0.9;
      const bx = Math.sin(angle) * dist * Math.sin(Math.PI * 0.45);
      const bz = Math.cos(angle) * dist * Math.sin(Math.PI * 0.45);
      const by = branchHeight + 1.0 + Math.cos(Math.PI * 0.45) * branchLength;
      
      clump.translate(bx, by, bz);
      foliageGeos.push(clump);
    }

    // Top center canopy
    const topSize = 2.2;
    const topS = new THREE.SphereGeometry(topSize, 8, 8);
    const topS2 = new THREE.SphereGeometry(topSize * 0.7, 8, 8);
    topS2.translate(0.8, 1.0, 0.5);
    const topClump = BufferGeometryUtils.mergeGeometries([topS, topS2]);
    topClump.translate(0, trunkHeight + 1.0, 0);
    foliageGeos.push(topClump);

    const woodGeo = BufferGeometryUtils.mergeGeometries(woodGeos);
    const woodMat = new THREE.MeshLambertMaterial({ 
      map: this.barkTexture,
      color: 0xffffff
    });

    const foliageGeo = BufferGeometryUtils.mergeGeometries(foliageGeos);
    const foliageMat = new THREE.MeshLambertMaterial({ 
      map: this.deciduousTexture,
      alphaTest: 0.2,
      transparent: true,
      side: THREE.DoubleSide
    });

    const trunkMesh   = new THREE.InstancedMesh(woodGeo,    woodMat,    positions.length);
    const canopyMesh  = new THREE.InstancedMesh(foliageGeo, foliageMat, positions.length);
    trunkMesh.castShadow  = true;
    canopyMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach(({ x, z, h }, i) => {
      const scale = 0.8 + Math.random() * 0.8;
      const rotY = Math.random() * Math.PI * 2;

      dummy.position.set(x, h, z);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      
      trunkMesh.setMatrixAt(i, dummy.matrix);
      canopyMesh.setMatrixAt(i, dummy.matrix);

      this.treeData.push({ x, z, radius: COLLISION_RADIUS * 1.2 * scale });
    });

    trunkMesh.instanceMatrix.needsUpdate  = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkMesh, canopyMesh);
    this._meshes.push(trunkMesh, canopyMesh);
  }

  /**
   * Push player out of trees.  Call each frame with player world position.
   * Mutates pos.x and pos.z in place.
   */
  resolveCollision(pos) {
    for (const tree of this.treeData) {
      const dx = pos.x - tree.x;
      const dz = pos.z - tree.z;
      const dist = Math.sqrt(dx*dx + dz*dz);
      if (dist < tree.radius && dist > 0.001) {
        const push = tree.radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }

  /** Return tree data within `radius` of (x, z). */
  getNearby(x, z, radius) {
    const r2 = radius * radius;
    return this.treeData.filter(t => {
      const dx = t.x - x, dz = t.z - z;
      return dx*dx + dz*dz < r2;
    });
  }
}
