import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createChessGeometryLibrary, type ChessPieceKind } from './pieceGeometry';
import {
  createBlobShadowTexture,
  createDustSpriteTexture,
  createStoneTextureSet,
} from './textures';

export interface HeroChess3DOptions {
  isPhoneFrame: boolean;
  reduceMotion: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface PiecePlacement {
  id: string;
  kind: ChessPieceKind;
  set: 'charcoal' | 'black';
  col: number;
  row: number;
  glowPurple?: boolean;
  yawOffset?: number;
}

interface BoardShaderUniforms {
  uWaveOrigin: { value: THREE.Vector2 };
  uWaveRadius: { value: number };
  uWaveStrength: { value: number };
  uPathGlow: { value: THREE.Vector3 };
}

const LOOP_DURATION_MS = 10400;
const CAMERA_DRIFT_PERIOD_SEC = 40;
const CAMERA_DRIFT_MAX_RAD = THREE.MathUtils.degToRad(6);

function squareToXZ(col: number, row: number): [number, number] {
  return [col - 3.5, 3.5 - row];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// All 32 pieces in exact mid-game Scholar's Mate position:
// 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6
const INITIAL_PIECES: PiecePlacement[] = [
  // Charcoal set (Ranks 1 & 2 + moved purple pieces on e4, c4, h5)
  { id: 'c_a1', kind: 'rook', set: 'charcoal', col: 0, row: 0 },
  { id: 'c_b1', kind: 'knight', set: 'charcoal', col: 1, row: 0, yawOffset: Math.PI + 0.18 },
  { id: 'c_c1', kind: 'bishop', set: 'charcoal', col: 2, row: 0, yawOffset: Math.PI * 0.85 },
  { id: 'c_e1', kind: 'king', set: 'charcoal', col: 4, row: 0 },
  { id: 'c_g1', kind: 'knight', set: 'charcoal', col: 6, row: 0, yawOffset: Math.PI - 0.18 },
  { id: 'c_h1', kind: 'rook', set: 'charcoal', col: 7, row: 0 },
  { id: 'c_a2', kind: 'pawn', set: 'charcoal', col: 0, row: 1 },
  { id: 'c_b2', kind: 'pawn', set: 'charcoal', col: 1, row: 1 },
  { id: 'c_c2', kind: 'pawn', set: 'charcoal', col: 2, row: 1 },
  { id: 'c_d2', kind: 'pawn', set: 'charcoal', col: 3, row: 1 },
  { id: 'c_f2', kind: 'pawn', set: 'charcoal', col: 5, row: 1 },
  { id: 'c_g2', kind: 'pawn', set: 'charcoal', col: 6, row: 1 },
  { id: 'c_h2', kind: 'pawn', set: 'charcoal', col: 7, row: 1 },
  // Moved charcoal pieces glowing brand purple
  { id: 'c_e4', kind: 'pawn', set: 'charcoal', col: 4, row: 3, glowPurple: true },
  {
    id: 'c_c4',
    kind: 'bishop',
    set: 'charcoal',
    col: 2,
    row: 3,
    glowPurple: true,
    yawOffset: -Math.PI * 0.25,
  },
  { id: 'c_h5', kind: 'queen', set: 'charcoal', col: 7, row: 4, glowPurple: true },

  // Glossy black set (Ranks 8 & 7 + moved e5, c6, f6)
  { id: 'b_a8', kind: 'rook', set: 'black', col: 0, row: 7 },
  { id: 'b_c8', kind: 'bishop', set: 'black', col: 2, row: 7, yawOffset: 0.35 },
  { id: 'b_d8', kind: 'queen', set: 'black', col: 3, row: 7 },
  { id: 'b_e8', kind: 'king', set: 'black', col: 4, row: 7 },
  { id: 'b_f8', kind: 'bishop', set: 'black', col: 5, row: 7, yawOffset: -0.35 },
  { id: 'b_h8', kind: 'rook', set: 'black', col: 7, row: 7 },
  { id: 'b_a7', kind: 'pawn', set: 'black', col: 0, row: 6 },
  { id: 'b_b7', kind: 'pawn', set: 'black', col: 1, row: 6 },
  { id: 'b_c7', kind: 'pawn', set: 'black', col: 2, row: 6 },
  { id: 'b_d7', kind: 'pawn', set: 'black', col: 3, row: 6 },
  { id: 'b_f7', kind: 'pawn', set: 'black', col: 5, row: 6 },
  { id: 'b_g7', kind: 'pawn', set: 'black', col: 6, row: 6 },
  { id: 'b_h7', kind: 'pawn', set: 'black', col: 7, row: 6 },
  { id: 'b_e5', kind: 'pawn', set: 'black', col: 4, row: 4 },
  { id: 'b_c6', kind: 'knight', set: 'black', col: 2, row: 5, yawOffset: -0.22 },
  { id: 'b_f6', kind: 'knight', set: 'black', col: 5, row: 5, yawOffset: 0.28 },
];

export function mountHeroChess3D(
  container: HTMLElement,
  options: HeroChess3DOptions
): () => void {
  const isSoftwareGl = detectSoftwareWebGL();
  let isPhone = options.isPhoneFrame || container.clientWidth < 640;

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = false; // Zero heavy real-time shadows; baked blob shadows under every piece

  const getCappedDpr = (mobile: boolean) => {
    if (isSoftwareGl) return 1;
    return Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  };

  renderer.setPixelRatio(getCappedDpr(isPhone));
  const initW = Math.max(320, container.clientWidth);
  const initH = Math.max(420, container.clientHeight);
  renderer.setSize(initW, initH);

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050508);
  scene.fog = new THREE.FogExp2(0x050508, 0.046);

  // Studio environment reflections for glossy obsidian board & black pieces
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 80);

  // Lighting rig: pitch-black mood + deep violet rim light from the left + subtle overhead specular key
  const hemiLight = new THREE.HemisphereLight(0x282342, 0x050508, 0.48);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xe4e0ff, 1.35);
  keyLight.position.set(5.5, 9.5, 6.2);
  scene.add(keyLight);

  const violetRimLight = new THREE.DirectionalLight(0x7c3aed, 3.8);
  violetRimLight.position.set(-10.5, 4.4, -2.5);
  scene.add(violetRimLight);

  const violetBackSpot = new THREE.SpotLight(0x8b5cf6, 5.2, 24, Math.PI / 4.2, 0.72, 1.5);
  violetBackSpot.position.set(-6.5, 5.2, -7.2);
  violetBackSpot.target.position.set(0.8, 0, -0.8);
  scene.add(violetBackSpot);
  scene.add(violetBackSpot.target);

  const queenGlowLight = new THREE.PointLight(0x9366ff, 2.2, 5.4, 2.0);
  scene.add(queenGlowLight);

  // Procedural textures
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const stoneTextures = createStoneTextureSet(maxAniso);
  const blobShadowTex = createBlobShadowTexture();
  const dustSpriteTex = createDustSpriteTexture();

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // Shared shader uniforms for board purple ripple & square illumination
  // Note: coordinates passed in board-local XZ (before boardGroup scaling!)
  const boardUniforms: BoardShaderUniforms = {
    uWaveOrigin: { value: new THREE.Vector2(1.5, -2.5) }, // f7 square center
    uWaveRadius: { value: 0 },
    uWaveStrength: { value: 0 },
    uPathGlow: { value: new THREE.Vector3(0, 0, 0) }, // x=h5, y=g6, z=f7
  };

  const attachBoardSquareShader = (mat: THREE.MeshPhysicalMaterial) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaveOrigin = boardUniforms.uWaveOrigin;
      shader.uniforms.uWaveRadius = boardUniforms.uWaveRadius;
      shader.uniforms.uWaveStrength = boardUniforms.uWaveStrength;
      shader.uniforms.uPathGlow = boardUniforms.uPathGlow;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vSquareLocalXZ;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSquareLocalXZ = position.xz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vSquareLocalXZ;
          uniform vec2 uWaveOrigin;
          uniform float uWaveRadius;
          uniform float uWaveStrength;
          uniform vec3 uPathGlow;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Exact tile highlights for h5 (3.5,-0.5), g6 (2.5,-1.5), f7 (1.5,-2.5)
          vec2 cellF = fract(vSquareLocalXZ + 4.0);
          float edgeMask = smoothstep(0.0, 0.055, cellF.x) * smoothstep(1.0, 0.945, cellF.x) *
                           smoothstep(0.0, 0.055, cellF.y) * smoothstep(1.0, 0.945, cellF.y);
          float rimMask = 1.0 - edgeMask;

          float inH5 = step(abs(vSquareLocalXZ.x - 3.5), 0.495) * step(abs(vSquareLocalXZ.y + 0.5), 0.495);
          float inG6 = step(abs(vSquareLocalXZ.x - 2.5), 0.495) * step(abs(vSquareLocalXZ.y + 1.5), 0.495);
          float inF7 = step(abs(vSquareLocalXZ.x - 1.5), 0.495) * step(abs(vSquareLocalXZ.y + 2.5), 0.495);

          float pathFactor = inH5 * uPathGlow.x + inG6 * uPathGlow.y + inF7 * uPathGlow.z;

          // Shockwave rippling across squares (snapped partially per-square center + circular front)
          vec2 tileCenter = floor(vSquareLocalXZ + 4.0) - 3.5;
          float distCenter = length(tileCenter - uWaveOrigin);
          float distExact = length(vSquareLocalXZ - uWaveOrigin);
          float blendedDist = mix(distExact, distCenter, 0.45);
          float waveBand = exp(-pow((blendedDist - uWaveRadius) * 1.15, 2.0)) * uWaveStrength;

          vec3 deepPurple = vec3(0.486, 0.227, 0.929);   // #7C3AED
          vec3 softPurple = vec3(0.655, 0.545, 0.980);   // #A78BFA

          vec3 pathEmission = mix(deepPurple, softPurple, rimMask * 0.7) * pathFactor * (0.48 + rimMask * 0.95);
          vec3 waveEmission = mix(deepPurple, softPurple, rimMask * 0.85) * waveBand * (0.34 + rimMask * 0.85);

          totalEmissiveRadiance += pathEmission + waveEmission;`
        );
    };
    mat.customProgramCacheKey = () => 'chess-board-ripple-v1';
  };

  // Board assembly
  const boardGroup = new THREE.Group();
  scene.add(boardGroup);

  const obsidianSquareMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: stoneTextures.obsidianMap,
    roughnessMap: stoneTextures.roughnessMap,
    roughness: 0.24,
    metalness: 0.16,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  attachBoardSquareShader(obsidianSquareMat);

  const charcoalSquareMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: stoneTextures.charcoalMap,
    roughnessMap: stoneTextures.roughnessMap,
    roughness: 0.3,
    metalness: 0.12,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
  });
  attachBoardSquareShader(charcoalSquareMat);

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x101018,
    roughnessMap: stoneTextures.roughnessMap,
    roughness: 0.36,
    metalness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });

  const trimInlayMat = new THREE.MeshStandardMaterial({
    color: 0x262138,
    roughness: 0.32,
    metalness: 0.75,
  });

  disposableMats.push(obsidianSquareMat, charcoalSquareMat, frameMat, trimInlayMat);

  // Build checkerboard slab as two merged geometry batches (32 dark + 32 charcoal) with world-aligned board local UVs & vertex XZ
  const buildBoardSurface = () => {
    const sqSize = 1.0;
    const sqHeight = 0.16;
    const darkGeo = new THREE.BufferGeometry();
    const lightGeo = new THREE.BufferGeometry();

    const makeSquareGridGeo = (isLightTarget: boolean): THREE.BufferGeometry => {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let vertOffset = 0;

      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const isLight = (col + row) % 2 === 1;
          if (isLight !== isLightTarget) continue;

          const [cx, cz] = squareToXZ(col, row);
          const half = sqSize * 0.496; // hairline micro-bevel seam between tiles
          const x0 = cx - half;
          const x1 = cx + half;
          const z0 = cz - half;
          const z1 = cz + half;
          const yTop = 0;

          // Top face (+Y)
          positions.push(x0, yTop, z1, x1, yTop, z1, x1, yTop, z0, x0, yTop, z0);
          normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          // Vary stone UV sample offset per square so veins look natural rather than identical repeats
          const uOff = (col * 0.23 + row * 0.17) % 1;
          const vOff = (row * 0.29 + col * 0.11) % 1;
          uvs.push(uOff, vOff, uOff + 0.35, vOff, uOff + 0.35, vOff + 0.35, uOff, vOff + 0.35);
          indices.push(
            vertOffset,
            vertOffset + 1,
            vertOffset + 2,
            vertOffset,
            vertOffset + 2,
            vertOffset + 3
          );
          vertOffset += 4;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      return geo;
    };

    darkGeo.dispose();
    lightGeo.dispose();
    const obsidianGridGeo = makeSquareGridGeo(false);
    const charcoalGridGeo = makeSquareGridGeo(true);
    disposableGeos.push(obsidianGridGeo, charcoalGridGeo);

    const obsidianMesh = new THREE.Mesh(obsidianGridGeo, obsidianSquareMat);
    const charcoalMesh = new THREE.Mesh(charcoalGridGeo, charcoalSquareMat);
    boardGroup.add(obsidianMesh, charcoalMesh);

    // Solid dark sub-slab directly under tiles (-0.004 to -sqHeight)
    const subSlabGeo = new THREE.BoxGeometry(8.08, sqHeight, 8.08);
    subSlabGeo.translate(0, -sqHeight * 0.5 - 0.003, 0);
    const subSlabMesh = new THREE.Mesh(subSlabGeo, frameMat);
    disposableGeos.push(subSlabGeo);
    boardGroup.add(subSlabMesh);

    // Thin raised frame around the 8x8 playing surface
    const frameShape = new THREE.Shape();
    const outer = 4.32;
    const inner = 4.02;
    frameShape.moveTo(-outer, -outer);
    frameShape.lineTo(outer, -outer);
    frameShape.lineTo(outer, outer);
    frameShape.lineTo(-outer, outer);
    frameShape.closePath();

    const holePath = new THREE.Path();
    holePath.moveTo(-inner, -inner);
    holePath.lineTo(-inner, inner);
    holePath.lineTo(inner, inner);
    holePath.lineTo(inner, -inner);
    holePath.closePath();
    frameShape.holes.push(holePath);

    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    frameGeo.rotateX(-Math.PI / 2);
    frameGeo.translate(0, -0.18, 0);
    disposableGeos.push(frameGeo);

    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    boardGroup.add(frameMesh);

    // Subtle hairline inlay rim around the playing field
    const inlayShape = new THREE.Shape();
    inlayShape.moveTo(-4.04, -4.04);
    inlayShape.lineTo(4.04, -4.04);
    inlayShape.lineTo(4.04, 4.04);
    inlayShape.lineTo(-4.04, 4.04);
    inlayShape.closePath();

    const inlayHole = new THREE.Path();
    inlayHole.moveTo(-4.005, -4.005);
    inlayHole.lineTo(-4.005, 4.005);
    inlayHole.lineTo(4.005, 4.005);
    inlayHole.lineTo(4.005, -4.005);
    inlayHole.closePath();
    inlayShape.holes.push(inlayHole);

    const inlayGeo = new THREE.ExtrudeGeometry(inlayShape, {
      depth: 0.012,
      bevelEnabled: false,
    });
    inlayGeo.rotateX(-Math.PI / 2);
    inlayGeo.translate(0, 0.002, 0);
    disposableGeos.push(inlayGeo);

    const inlayMesh = new THREE.Mesh(inlayGeo, trimInlayMat);
    boardGroup.add(inlayMesh);
  };

  buildBoardSurface();

  // Chess piece geometries & PBR materials
  const geoLib = createChessGeometryLibrary();

  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x262733,
    roughness: 0.78,
    metalness: 0.08,
  });

  const blackGlossMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0b12,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: 0.94,
    clearcoatRoughness: 0.1,
  });

  // Glowing purple emissive material (#7C3AED base -> #A78BFA upper gradient)
  const makePurpleEmissiveMaterial = () => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x2c1b4e,
      roughness: 0.28,
      metalness: 0.16,
      clearcoat: 0.7,
      clearcoatRoughness: 0.15,
      emissive: 0x7c3aed,
      emissiveIntensity: 1.55,
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vPieceLocalY;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPieceLocalY = transformed.y;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vPieceLocalY;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float hFrac = clamp(vPieceLocalY / 1.55, 0.0, 1.0);
          vec3 basePurple = vec3(0.486, 0.227, 0.929); // #7C3AED
          vec3 crownLavender = vec3(0.655, 0.545, 0.980); // #A78BFA
          vec3 gradCol = mix(basePurple, crownLavender, smoothstep(0.15, 0.95, hFrac));
          totalEmissiveRadiance = gradCol * (1.25 + hFrac * 0.55);`
        );
    };
    mat.customProgramCacheKey = () => 'purple-emissive-piece-v1';
    return mat;
  };

  const staticPurpleMat = makePurpleEmissiveMaterial();
  const animQueenMat = makePurpleEmissiveMaterial();
  const resetQueenMat = makePurpleEmissiveMaterial();
  const animKingMat = blackGlossMat.clone();
  const resetKingMat = blackGlossMat.clone();
  const animVictimPawnMat = blackGlossMat.clone();
  const resetVictimPawnMat = blackGlossMat.clone();

  disposableMats.push(
    charcoalMat,
    blackGlossMat,
    staticPurpleMat,
    animQueenMat,
    resetQueenMat,
    animKingMat,
    resetKingMat,
    animVictimPawnMat,
    resetVictimPawnMat
  );

  // Shared blob shadow geometry
  const blobShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  blobShadowGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(blobShadowGeo);

  const createBlobShadow = (opacity = 0.68): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
    const mat = new THREE.MeshBasicMaterial({
      map: blobShadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    disposableMats.push(mat);
    const mesh = new THREE.Mesh(blobShadowGeo, mat);
    mesh.position.y = 0.004;
    return { mesh, mat };
  };

  const staticShadowMat = new THREE.MeshBasicMaterial({
    map: blobShadowTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  disposableMats.push(staticShadowMat);

  // Build all 32 pieces, holding references to the animated actors
  let animQueen!: THREE.Group;
  let animQueenShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };
  let resetQueen!: THREE.Group;
  let resetQueenShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };

  let animVictimPawn!: THREE.Group;
  let animVictimShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };
  let resetVictimPawn!: THREE.Group;
  let resetVictimShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };

  let animKingPivot!: THREE.Group;
  let animKingMesh!: THREE.Mesh;
  let animKingShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };
  let resetKingPivot!: THREE.Group;
  let resetKingShadow!: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };

  const pieceScaleFactor = 0.92;

  for (const spec of INITIAL_PIECES) {
    const [x, z] = squareToXZ(spec.col, spec.row);
    const geo = geoLib.geometries[spec.kind];

    if (spec.id === 'c_h5') {
      // Animated Purple Queen (h5 -> f7)
      animQueen = new THREE.Group();
      const qMesh = new THREE.Mesh(geo, animQueenMat);
      qMesh.scale.setScalar(pieceScaleFactor);
      animQueen.add(qMesh);
      animQueen.position.set(x, 0, z);
      boardGroup.add(animQueen);

      animQueenShadow = createBlobShadow(0.65);
      animQueenShadow.mesh.position.set(x, 0.004, z);
      boardGroup.add(animQueenShadow.mesh);

      // Fade-in clone at h5 for seamless loop reset
      resetQueen = new THREE.Group();
      const rqMesh = new THREE.Mesh(geo, resetQueenMat);
      rqMesh.scale.setScalar(pieceScaleFactor);
      resetQueen.add(rqMesh);
      resetQueen.position.set(x, 0, z);
      resetQueen.visible = false;
      boardGroup.add(resetQueen);

      resetQueenShadow = createBlobShadow(0);
      resetQueenShadow.mesh.position.set(x, 0.004, z);
      resetQueenShadow.mesh.visible = false;
      boardGroup.add(resetQueenShadow.mesh);
      continue;
    }

    if (spec.id === 'b_f7') {
      // Victim Black Pawn on f7 (knocked off board)
      animVictimPawn = new THREE.Group();
      const pMesh = new THREE.Mesh(geo, animVictimPawnMat);
      pMesh.scale.setScalar(pieceScaleFactor);
      animVictimPawn.add(pMesh);
      animVictimPawn.position.set(x, 0, z);
      boardGroup.add(animVictimPawn);

      animVictimShadow = createBlobShadow(0.68);
      animVictimShadow.mesh.position.set(x, 0.004, z);
      boardGroup.add(animVictimShadow.mesh);

      // Fade-in clone at f7 for seamless loop reset
      resetVictimPawn = new THREE.Group();
      const rpMesh = new THREE.Mesh(geo, resetVictimPawnMat);
      rpMesh.scale.setScalar(pieceScaleFactor);
      resetVictimPawn.add(rpMesh);
      resetVictimPawn.position.set(x, 0, z);
      resetVictimPawn.visible = false;
      boardGroup.add(resetVictimPawn);

      resetVictimShadow = createBlobShadow(0);
      resetVictimShadow.mesh.position.set(x, 0.004, z);
      resetVictimShadow.mesh.visible = false;
      boardGroup.add(resetVictimShadow.mesh);
      continue;
    }

    if (spec.id === 'b_e8') {
      // Target Black King on e8 (trembles then tips gently onto its side)
      // Pivot at right-rear rim (offset -0.34 in X) so tipping rotates cleanly onto the board surface
      animKingPivot = new THREE.Group();
      animKingPivot.position.set(x - 0.34, 0, z);
      animKingMesh = new THREE.Mesh(geo, animKingMat);
      animKingMesh.scale.setScalar(pieceScaleFactor);
      animKingMesh.position.set(0.34, 0, 0);
      animKingPivot.add(animKingMesh);
      boardGroup.add(animKingPivot);

      animKingShadow = createBlobShadow(0.72);
      animKingShadow.mesh.position.set(x, 0.004, z);
      boardGroup.add(animKingShadow.mesh);

      // Fade-in upright clone at e8 for seamless loop reset
      resetKingPivot = new THREE.Group();
      resetKingPivot.position.set(x, 0, z);
      const rkMesh = new THREE.Mesh(geo, resetKingMat);
      rkMesh.scale.setScalar(pieceScaleFactor);
      resetKingPivot.add(rkMesh);
      resetKingPivot.visible = false;
      boardGroup.add(resetKingPivot);

      resetKingShadow = createBlobShadow(0);
      resetKingShadow.mesh.position.set(x, 0.004, z);
      resetKingShadow.mesh.visible = false;
      boardGroup.add(resetKingShadow.mesh);
      continue;
    }

    const mat = spec.glowPurple
      ? staticPurpleMat
      : spec.set === 'charcoal'
      ? charcoalMat
      : blackGlossMat;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(pieceScaleFactor);
    mesh.position.set(x, 0, z);
    if (spec.yawOffset) {
      mesh.rotation.y = spec.yawOffset;
    } else if (spec.set === 'charcoal') {
      mesh.rotation.y = Math.PI;
    }
    boardGroup.add(mesh);

    const shadow = new THREE.Mesh(blobShadowGeo, staticShadowMat);
    shadow.position.set(x, 0.004, z);
    boardGroup.add(shadow);
  }

  // Subtle floating dust particles around and above the board
  const dustCount = isPhone ? 30 : 54;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount);

  for (let i = 0; i < dustCount; i++) {
    const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    const s3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
    const f1 = s1 - Math.floor(s1);
    const f2 = s2 - Math.floor(s2);
    const f3 = s3 - Math.floor(s3);

    const px = (f1 - 0.5) * 11;
    const py = 0.25 + f2 * 3.6;
    const pz = (f3 - 0.5) * 10;

    dustPositions[i * 3] = px;
    dustPositions[i * 3 + 1] = py;
    dustPositions[i * 3 + 2] = pz;

    dustBase[i * 3] = px;
    dustBase[i * 3 + 1] = py;
    dustBase[i * 3 + 2] = pz;

    dustPhases[i] = f1 * Math.PI * 2;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: dustSpriteTex,
    color: 0xc4b5fd,
    size: 0.085,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  disposableGeos.push(dustGeo);
  disposableMats.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  boardGroup.add(dustPoints);

  // Post-processing (subtle purple bloom + shallow DOF) skipped on Software WebGL
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let bokehPass: BokehPass | null = null;

  const camTarget = new THREE.Vector3();
  let baseCamAzimuth = -0.34;
  let baseCamRadius = 9.9;
  let baseCamHeight = 3.25;

  const updateResponsiveFraming = (width: number, height: number) => {
    const aspect = width / Math.max(1, height);
    isPhone = options.isPhoneFrame || width < 640;

    renderer.setPixelRatio(getCappedDpr(isPhone));
    renderer.setSize(width, height);

    if (isPhone) {
      // Centre board lower and scale down to fit narrow portrait mobile screens cleanly
      const widthFitScale = clamp(aspect * 1.18, 0.58, 0.78);
      boardGroup.scale.setScalar(widthFitScale);
      camera.fov = 40;
      baseCamAzimuth = -0.14;
      baseCamRadius = 11.4;
      baseCamHeight = 4.2;
      camTarget.set(0.0, 1.55, -0.35);
    } else {
      boardGroup.scale.setScalar(1.0);
      camera.fov = aspect < 1.25 ? 40 : 35;
      baseCamAzimuth = -0.34;
      baseCamRadius = aspect < 1.25 ? 10.9 : 9.85;
      baseCamHeight = 3.25;
      // Raised Y target places the 3D board cleanly across the lower two-thirds of the hero
      camTarget.set(0.32, 1.38, -0.58);
    }

    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    if (composer) {
      composer.setSize(width, height);
      composer.setPixelRatio(getCappedDpr(isPhone));
    }
    if (bloomPass) {
      bloomPass.resolution.set(width, height);
    }
    if (bokehPass) {
      const bokehUniforms = bokehPass.uniforms as Record<string, THREE.IUniform>;
      if (bokehUniforms.aspect) bokehUniforms.aspect.value = aspect;
      if (bokehUniforms.focus) {
        bokehUniforms.focus.value = Math.hypot(baseCamRadius, baseCamHeight - 0.55) * 0.98;
      }
    }
  };

  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      0.48, // soft bloom strength
      0.55, // bloom spread radius
      0.62 // threshold so only purple glows & specular peaks bloom
    );
    composer.addPass(bloomPass);

    bokehPass = new BokehPass(scene, camera, {
      focus: 9.4,
      aperture: 0.00115,
      maxblur: 0.0055,
    });
    composer.addPass(bokehPass);
    composer.addPass(new OutputPass());
  }

  updateResponsiveFraming(initW, initH);

  // Pre-allocated scratch helpers (zero GC inside animation loop)
  const [h5X, h5Z] = squareToXZ(7, 4);
  const [f7X, f7Z] = squareToXZ(5, 6);
  const [e8X, e8Z] = squareToXZ(4, 7);

  const setOpacity = (mat: THREE.Material, opacity: number) => {
    const std = mat as THREE.MeshStandardMaterial;
    const clamped = clamp(opacity, 0, 1);
    const needTransparent = clamped < 0.995;
    if (std.transparent !== needTransparent) {
      std.transparent = needTransparent;
      std.depthWrite = !needTransparent;
      std.needsUpdate = true;
    }
    std.opacity = clamped;
  };

  const applyAnimationState = (u: number, elapsedSec: number) => {
    // 1. Slow 40-second camera drift (~6 degrees left & right)
    const driftAngle = options.reduceMotion
      ? 0
      : Math.sin((elapsedSec / CAMERA_DRIFT_PERIOD_SEC) * Math.PI * 2) * CAMERA_DRIFT_MAX_RAD;
    const az = baseCamAzimuth + driftAngle;

    camera.position.set(
      camTarget.x + Math.sin(az) * baseCamRadius,
      baseCamHeight,
      camTarget.z + Math.cos(az) * baseCamRadius
    );
    camera.lookAt(camTarget);

    // 2. Dust motes gentle upward & lateral drift
    const posAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const bx = dustBase[i * 3];
      const by = dustBase[i * 3 + 1];
      const bz = dustBase[i * 3 + 2];
      const ph = dustPhases[i];
      posAttr.setXYZ(
        i,
        bx + Math.sin(elapsedSec * 0.28 + ph) * 0.35,
        0.2 + ((by + elapsedSec * 0.08) % 3.6),
        bz + Math.cos(elapsedSec * 0.24 + ph) * 0.3
      );
    }
    posAttr.needsUpdate = true;

    // 3. Chess loop choreography:
    // 0.00..0.08: Start pose hold
    // 0.08..0.32: Queen h5 -> f7 glide
    // 0.28..0.44: f7 black pawn falls off board
    // 0.30..0.60: Purple shockwave ripples across squares
    // 0.35..0.46: Black king trembles
    // 0.46..0.65: Black king tips slowly onto its side
    // 0.65..0.76: Hold ~1s
    // 0.76..0.98: Smooth fade back to start position
    const moveProgress = u <= 0.08 ? 0 : u >= 0.32 ? 1 : easeInOutCubic((u - 0.08) / 0.24);
    const qx = THREE.MathUtils.lerp(h5X, f7X, moveProgress);
    const qz = THREE.MathUtils.lerp(h5Z, f7Z, moveProgress);
    const qHoverY = Math.sin(moveProgress * Math.PI) * 0.16;

    const fadeOutActive = u < 0.76 ? 1 : 1 - smoothstep(0.76, 0.89, u);
    const fadeInReset = u < 0.86 ? 0 : smoothstep(0.86, 0.98, u);

    // Active Queen
    animQueen.visible = fadeOutActive > 0.005;
    animQueen.position.set(qx, qHoverY, qz);
    setOpacity(animQueenMat, fadeOutActive);

    animQueenShadow.mesh.visible = fadeOutActive > 0.005;
    animQueenShadow.mesh.position.set(qx, 0.004, qz);
    animQueenShadow.mat.opacity = 0.65 * fadeOutActive * (1 - qHoverY * 1.4);

    // Reset Queen fade-in at h5
    resetQueen.visible = fadeInReset > 0.005;
    setOpacity(resetQueenMat, fadeInReset);
    resetQueenShadow.mesh.visible = fadeInReset > 0.005;
    resetQueenShadow.mat.opacity = 0.65 * fadeInReset;

    // Queen local purple light tracks moving queen & blends smoothly back to h5 during reset
    const activeLightStrength = fadeOutActive * 2.25;
    const resetLightStrength = fadeInReset * 2.25;
    if (activeLightStrength >= resetLightStrength) {
      queenGlowLight.position.set(
        qx * boardGroup.scale.x,
        (0.9 + qHoverY) * boardGroup.scale.y,
        qz * boardGroup.scale.z
      );
      queenGlowLight.intensity = activeLightStrength + resetLightStrength * 0.25;
    } else {
      queenGlowLight.position.set(
        h5X * boardGroup.scale.x,
        0.9 * boardGroup.scale.y,
        h5Z * boardGroup.scale.z
      );
      queenGlowLight.intensity = resetLightStrength;
    }

    // Squares passed light up purple and fade smoothly: h5, g6, f7
    const h5Glow =
      u >= 0.08 && u < 0.34 ? Math.sin(smoothstep(0.08, 0.21, u) * Math.PI * (1 - smoothstep(0.21, 0.34, u) * 0.5)) : 0;
    const g6Glow =
      u >= 0.16 && u < 0.42 ? Math.sin(smoothstep(0.16, 0.26, u) * Math.PI * (1 - smoothstep(0.26, 0.42, u) * 0.5)) : 0;
    const f7Glow =
      u >= 0.27 && u < 0.56 ? Math.sin(smoothstep(0.27, 0.36, u) * Math.PI * (1 - smoothstep(0.36, 0.56, u) * 0.5)) : 0;
    boardUniforms.uPathGlow.value.set(
      h5Glow * fadeOutActive,
      g6Glow * fadeOutActive,
      f7Glow * fadeOutActive
    );

    // Expanding purple shockwave across squares
    if (u >= 0.29 && u <= 0.62) {
      const wP = (u - 0.29) / 0.33;
      boardUniforms.uWaveRadius.value = easeOutCubic(wP) * 9.5;
      boardUniforms.uWaveStrength.value = Math.sin(clamp(wP, 0, 1) * Math.PI) * 0.92;
    } else {
      boardUniforms.uWaveRadius.value = 0;
      boardUniforms.uWaveStrength.value = 0;
    }

    // Black f7 pawn knocked off the board
    if (u < 0.28) {
      animVictimPawn.visible = true;
      animVictimPawn.position.set(f7X, 0, f7Z);
      animVictimPawn.rotation.set(0, 0, 0);
      setOpacity(animVictimPawnMat, 1);

      animVictimShadow.mesh.visible = true;
      animVictimShadow.mesh.position.set(f7X, 0.004, f7Z);
      animVictimShadow.mat.opacity = 0.68;
    } else if (u < 0.46) {
      const kP = (u - 0.28) / 0.18;
      const slide = easeOutCubic(kP);
      const drop = easeInCubic(clamp((kP - 0.28) / 0.72, 0, 1));
      const arc = Math.sin(Math.min(1, kP * 1.4) * Math.PI) * 0.42;

      animVictimPawn.visible = true;
      animVictimPawn.position.set(
        THREE.MathUtils.lerp(f7X, 4.75, slide),
        arc - drop * 2.1,
        THREE.MathUtils.lerp(f7Z, -4.85, slide)
      );
      animVictimPawn.rotation.set(-kP * 1.6, kP * 0.9, -kP * 2.2);
      setOpacity(animVictimPawnMat, 1 - smoothstep(0.62, 1.0, kP));

      const shadowFade = 1 - smoothstep(0.0, 0.22, kP);
      animVictimShadow.mesh.visible = shadowFade > 0.01;
      animVictimShadow.mat.opacity = 0.68 * shadowFade;
    } else {
      animVictimPawn.visible = false;
      animVictimShadow.mesh.visible = false;
    }

    // Reset f7 black pawn fade-in
    resetVictimPawn.visible = fadeInReset > 0.005;
    setOpacity(resetVictimPawnMat, fadeInReset);
    resetVictimShadow.mesh.visible = fadeInReset > 0.005;
    resetVictimShadow.mat.opacity = 0.68 * fadeInReset;

    // Black King trembles (0.35..0.46), then slowly tips onto its side (0.46..0.65)
    let trembleZ = 0;
    let trembleX = 0;
    if (u >= 0.35 && u < 0.47) {
      const tP = (u - 0.35) / 0.12;
      const env = Math.sin(tP * Math.PI);
      trembleZ = Math.sin(tP * Math.PI * 10) * 0.055 * env;
      trembleX = Math.cos(tP * Math.PI * 8) * 0.032 * env;
    }

    let tipAngle = 0;
    if (u >= 0.46) {
      const fP = clamp((u - 0.46) / 0.19, 0, 1);
      // Slight gentle settle bounce when landing on side
      const baseFall = easeInOutCubic(fP);
      const settle =
        fP > 0.78 ? Math.sin(((fP - 0.78) / 0.22) * Math.PI) * -0.035 : 0;
      tipAngle = (baseFall + settle) * (Math.PI * 0.455);
    }

    animKingPivot.visible = fadeOutActive > 0.005;
    animKingPivot.rotation.set(trembleX, 0, trembleZ + tipAngle);
    animKingPivot.position.y = Math.sin(tipAngle) * 0.015;
    setOpacity(animKingMat, fadeOutActive);

    animKingShadow.mesh.visible = fadeOutActive > 0.005;
    animKingShadow.mesh.position.set(e8X - Math.sin(tipAngle) * 0.55, 0.004, e8Z);
    animKingShadow.mesh.scale.set(1 + Math.sin(tipAngle) * 0.95, 1, 1);
    animKingShadow.mat.opacity = 0.72 * fadeOutActive;

    // Reset upright King fade-in
    resetKingPivot.visible = fadeInReset > 0.005;
    setOpacity(resetKingMat, fadeInReset);
    resetKingShadow.mesh.visible = fadeInReset > 0.005;
    resetKingShadow.mat.opacity = 0.72 * fadeInReset;
  };

  // Pre-compile shaders once on GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let disposed = false;
  let isTabVisible = !document.hidden;
  let isInViewport = true;
  let startTs: number | null = null;
  let pausedElapsedMs = 0;
  let contextLost = false;

  const drawCurrent = (u: number, elapsedSec: number) => {
    if (disposed || contextLost) return;
    applyAnimationState(u, elapsedSec);
    if (composer && !isSoftwareGl) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed || !isTabVisible || !isInViewport || contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const tick = (ts: number) => {
    if (disposed || options.reduceMotion || !isTabVisible || !isInViewport || contextLost) {
      frameId = 0;
      return;
    }
    if (startTs === null) {
      startTs = ts - pausedElapsedMs;
    }
    const elapsedMs = ts - startTs;
    pausedElapsedMs = elapsedMs;
    const u = (elapsedMs % LOOP_DURATION_MS) / LOOP_DURATION_MS;
    drawCurrent(u, elapsedMs / 1000);

    if (isSoftwareGl) {
      afterDraw(() => {
        if (!disposed && isTabVisible && isInViewport && !contextLost) {
          frameId = window.requestAnimationFrame(tick);
        }
      });
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  };

  const startLoop = () => {
    if (options.reduceMotion) {
      drawCurrent(0, 0);
      return;
    }
    if (!frameId && isTabVisible && isInViewport && !contextLost && !disposed) {
      startTs = null;
      frameId = window.requestAnimationFrame(tick);
    }
  };

  const stopLoop = () => {
    if (frameId) {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      frameId = 0;
    }
  };

  const handleVisibility = () => {
    isTabVisible = !document.hidden;
    if (isTabVisible) startLoop();
    else stopLoop();
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    options.onContextLost?.();
  };

  const handleContextRestored = () => {
    contextLost = false;
    options.onContextRestored?.();
    startLoop();
  };

  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  document.addEventListener('visibilitychange', handleVisibility);

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            isInViewport = Boolean(entries[0]?.isIntersecting);
            if (isInViewport) startLoop();
            else stopLoop();
          },
          { threshold: 0.02 }
        )
      : null;
  intersectionObserver?.observe(container);

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          const entry = entries[0];
          const w = Math.max(320, Math.round(entry?.contentRect.width || container.clientWidth));
          const h = Math.max(420, Math.round(entry?.contentRect.height || container.clientHeight));
          updateResponsiveFraming(w, h);
          if (options.reduceMotion) {
            drawCurrent(0, 0);
          }
        })
      : null;
  resizeObserver?.observe(container);

  // Initial render / start
  startLoop();

  return () => {
    disposed = true;
    stopLoop();
    document.removeEventListener('visibilitychange', handleVisibility);
    canvas.removeEventListener('webglcontextlost', handleContextLost);
    canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();

    composer?.dispose();
    geoLib.dispose();
    stoneTextures.dispose();
    blobShadowTex.dispose();
    dustSpriteTex.dispose();
    envTex.dispose();
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    renderer.dispose();

    if (canvas.parentElement === container) {
      container.removeChild(canvas);
    }
  };
}
