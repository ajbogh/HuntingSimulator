import * as THREE from 'three';

/**
 * A topographical map overlay showing terrain contours, the cabin, and the player.
 */
export class MapUI {
  constructor(container, terrain) {
    this.container = container;
    this.terrain = terrain;
    this.visible = false;
    
    this._setupCanvas();
    this._preRenderTerrain();
  }

  _setupCanvas() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.canvas.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 512px;
      height: 512px;
      background: rgba(20, 30, 20, 0.85);
      border: 4px solid #c8a96e;
      border-radius: 8px;
      z-index: 100;
      display: none;
      box-shadow: 0 0 40px rgba(0,0,0,0.8);
    `;
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    // Pre-rendered terrain background (contour lines + shading)
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = 512;
    this.bgCanvas.height = 512;
    this.bgCtx = this.bgCanvas.getContext('2d');
  }

  toggle() {
    this.visible = !this.visible;
    this.canvas.style.display = this.visible ? 'block' : 'none';
  }

  _preRenderTerrain() {
    const ctx = this.bgCtx;
    const size = 512;
    const verts = this.terrain.verts; // 256
    const hData = this.terrain.heightmap;
    const scale = size / (verts - 1);

    ctx.clearRect(0, 0, size, size);

    // 1. Draw Shaded Relief / Height Background
    const imgData = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tx = Math.floor(x / scale);
        const ty = Math.floor(y / scale);
        const idx = ty * verts + tx;
        const h = hData[idx]; // Normalized height? No, world height usually.
        
        // Map height to green/brown spectrum
        // Max height is roughly 100-200 depending on config
        const normH = Math.min(1, h / 120);
        const r = 20 + normH * 60;
        const g = 40 + normH * 40;
        const b = 20 + normH * 20;
        
        const pxIdx = (y * size + x) * 4;
        imgData.data[pxIdx] = r;
        imgData.data[pxIdx+1] = g;
        imgData.data[pxIdx+2] = b;
        imgData.data[pxIdx+3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // 2. Draw Contour Lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    const interval = 10; // Every 10m

    // Simple marching squares or grid-based line drawing
    for (let ty = 0; ty < verts - 1; ty++) {
      for (let tx = 0; tx < verts - 1; tx++) {
        const h00 = hData[ty * verts + tx];
        const h10 = hData[ty * verts + (tx + 1)];
        const h01 = hData[(ty + 1) * verts + tx];
        
        // If a contour crosses this grid cell
        const level0 = Math.floor(h00 / interval);
        const level1 = Math.floor(h10 / interval);
        const level2 = Math.floor(h01 / interval);

        if (level0 !== level1 || level0 !== level2) {
          ctx.beginPath();
          ctx.moveTo(tx * scale, ty * scale);
          ctx.lineTo((tx + 1) * scale, ty * scale);
          ctx.stroke();
        }
      }
    }
    
    // Grid markers
    ctx.strokeStyle = 'rgba(200, 169, 110, 0.2)';
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * size;
      ctx.moveTo(p, 0); ctx.lineTo(p, size);
      ctx.moveTo(0, p); ctx.lineTo(size, p);
    }
    ctx.stroke();
  }

  update(playerPos, yaw) {
    if (!this.visible) return;

    const ctx = this.ctx;
    const S = 512;
    const worldSize = this.terrain.size; // 500

    // Draw pre-rendered background
    ctx.drawImage(this.bgCanvas, 0, 0);

    // Helper: World (X, Z) to Canvas (U, V)
    // World origin (0,0) is center of terrain, but heightmap indexing usually starts at -size/2
    const wToC = (wx, wz) => {
      const u = (wx / worldSize + 0.5) * S;
      const v = (wz / worldSize + 0.5) * S;
      return { u, v };
    };

    // 3. Draw Cabin (Red Dot)
    const cab = wToC(0, 0);
    ctx.fillStyle = '#ff4040';
    ctx.beginPath();
    ctx.arc(cab.u, cab.v, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Draw Player (White Arrow)
    const p = wToC(playerPos.x, playerPos.z);
    ctx.save();
    ctx.translate(p.u, p.v);
    ctx.rotate(yaw); // Player looking direction

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 2);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    
    // Direction pointer
    ctx.strokeStyle = '#ffffff';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -30);
    ctx.stroke();

    ctx.restore();

    // Legend / Title
    ctx.fillStyle = '#c8a96e';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TOPOGRAPHICAL MAP', 15, 30);
    ctx.font = '10px monospace';
    ctx.fillText('Interval: 10m', 15, 45);
    ctx.fillText('Red: Cabin', 15, 60);
  }
}
