import * as THREE from 'three';

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

export interface StoneTextureSet {
  obsidianMap: THREE.CanvasTexture;
  charcoalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createStoneTextureSet(maxAnisotropy: number): StoneTextureSet {
  const size = 512;

  const makeStoneMap = (
    baseRgb: [number, number, number],
    veinRgb: [number, number, number],
    seedOffset: number
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;

      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          const nx = (px / size) * 4.5 + seedOffset;
          const ny = (py / size) * 4.5 + seedOffset * 0.7;

          const baseNoise = fbm(nx, ny);
          const warp = fbm(nx * 1.4 + 3.2, ny * 1.4 + 7.1);
          const veinWave = Math.abs(Math.sin((nx * 1.8 + ny * 0.9 + warp * 3.1) * Math.PI));
          const vein = Math.pow(1 - veinWave, 5.5) * 0.45;
          const microGrain = (hash2d(px + seedOffset * 13, py) - 0.5) * 0.04;

          const blend = Math.max(0, Math.min(1, baseNoise * 0.38 + vein + microGrain));
          const idx = (py * size + px) * 4;
          data[idx] = Math.round(baseRgb[0] + (veinRgb[0] - baseRgb[0]) * blend);
          data[idx + 1] = Math.round(baseRgb[1] + (veinRgb[1] - baseRgb[1]) * blend);
          data[idx + 2] = Math.round(baseRgb[2] + (veinRgb[2] - baseRgb[2]) * blend);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = maxAnisotropy;
    texture.needsUpdate = true;
    return texture;
  };

  const makeRoughnessMap = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          const n = fbm((px / size) * 6.0, (py / size) * 6.0);
          const grain = hash2d(px * 0.7, py * 0.7) * 0.12;
          const v = Math.round(Math.max(0, Math.min(255, (0.55 + n * 0.35 + grain) * 255)));
          const idx = (py * size + px) * 4;
          data[idx] = v;
          data[idx + 1] = v;
          data[idx + 2] = v;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = maxAnisotropy;
    texture.needsUpdate = true;
    return texture;
  };

  // Dark obsidian squares & charcoal-grey squares with faint natural stone veining
  const obsidianMap = makeStoneMap([10, 10, 15], [24, 23, 36], 1.7);
  const charcoalMap = makeStoneMap([30, 31, 42], [54, 54, 72], 5.3);
  const roughnessMap = makeRoughnessMap();

  return {
    obsidianMap,
    charcoalMap,
    roughnessMap,
    dispose: () => {
      obsidianMap.dispose();
      charcoalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createBlobShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
    grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(0.76, 'rgba(0, 0, 0, 0.12)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createDustSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.32, 'rgba(221, 214, 254, 0.75)');
    grad.addColorStop(0.7, 'rgba(139, 92, 246, 0.18)');
    grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
