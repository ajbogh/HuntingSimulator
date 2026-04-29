import * as THREE from 'three';
import { Noise } from './Noise.js';

export function createBarkTexture(color1 = '#5d4037', color2 = '#795548') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const noise = new Noise(Math.random() * 1000);

  // Background
  ctx.fillStyle = color1;
  ctx.fillRect(0, 0, size, size);

  // Bark pattern
  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;

  const c1 = new THREE.Color(color1);
  const c2 = new THREE.Color(color2);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Bark has vertical streaks
      const n = (noise.fbm(x * 0.08, y * 0.02, 5) + 1) * 0.5;
      const color = c1.clone().lerp(c2, n);
      
      // Add some horizontal cracks/noise
      const crack = noise.perlin2(x * 0.5, y * 0.05) > 0.7 ? 0.8 : 1.0;
      
      const idx = (y * size + x) * 4;
      data[idx] = color.r * 255 * crack;
      data[idx + 1] = color.g * 255 * crack;
      data[idx + 2] = color.b * 255 * crack;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createLeafTexture(color1 = '#4CAF50', color2 = '#2E7D32', isNeedle = false) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const noise = new Noise(Math.random() * 1000);

  // Transparent background
  ctx.clearRect(0, 0, size, size);

  const c1 = new THREE.Color(color1);
  const c2 = new THREE.Color(color2);

  if (isNeedle) {
    // Pine needles pattern - much denser
    for (let i = 0; i < 8000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const length = 15 + Math.random() * 25;
      const angle = (Math.random() - 0.5) * 0.4;
      const n = (noise.perlin2(x * 0.05, y * 0.05) + 1) * 0.5;
      const color = c1.clone().lerp(c2, n);

      ctx.strokeStyle = `rgba(${Math.floor(color.r * 255)}, ${Math.floor(color.g * 255)}, ${Math.floor(color.b * 255)}, 0.8)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(angle) * length, y + Math.cos(angle) * length);
      ctx.stroke();
    }
  } else {
    // Leaf clumps pattern - much denser and more organic
    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 5 + Math.random() * 15;
      const n = (noise.perlin2(x * 0.05, y * 0.05) + 1) * 0.5;
      const color = c1.clone().lerp(c2, n);
      
      ctx.fillStyle = `rgba(${Math.floor(color.r * 255)}, ${Math.floor(color.g * 255)}, ${Math.floor(color.b * 255)}, 0.7)`;
      ctx.beginPath();
      // Draw almond-like leaf shapes
      ctx.ellipse(x, y, r, r * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createCactusTexture(color1 = '#4d7c2c', color2 = '#3a5a21') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const noise = new Noise(Math.random() * 1000);

  const c1 = new THREE.Color(color1);
  const c2 = new THREE.Color(color2);

  ctx.fillStyle = color1;
  ctx.fillRect(0, 0, size, size);

  const imageData = ctx.getImageData(0, 0, size, size);
  const data = imageData.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Vertical ribs
      const rib = Math.sin(x * 0.2) > 0.5 ? 0.85 : 1.0;
      const n = (noise.perlin2(x * 0.1, y * 0.05) + 1) * 0.5;
      const color = c1.clone().lerp(c2, n);

      const idx = (y * size + x) * 4;
      data[idx] = color.r * 255 * rib;
      data[idx + 1] = color.g * 255 * rib;
      data[idx + 2] = color.b * 255 * rib;
      data[idx + 3] = 255;
      
      // Add small dots for spines
      if (Math.random() > 0.995) {
          data[idx] = 255;
          data[idx+1] = 255;
          data[idx+2] = 240;
      }
    }
  }
  ctx.putImageData(imageData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
