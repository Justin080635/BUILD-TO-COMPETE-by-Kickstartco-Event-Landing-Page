import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type ChessPieceKind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

function buildLathe(pts: [number, number][], segments = 28): THREE.BufferGeometry {
  const vectors = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vectors, segments);
  geo.computeVertexNormals();
  return geo;
}

function normalizeAndMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = parts.map((g) => {
    const nonIndexed = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIndexed.attributes.uv) {
      const count = nonIndexed.attributes.position.count;
      nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    nonIndexed.computeVertexNormals();
    g.dispose();
    return nonIndexed;
  });

  const merged = mergeGeometries(prepared, false);
  prepared.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

function buildPawnGeometry(): THREE.BufferGeometry {
  // Stepped base -> graceful concave stem -> collar -> spherical head
  return buildLathe(
    [
      [0.0, 0.0],
      [0.31, 0.0],
      [0.315, 0.045],
      [0.295, 0.075],
      [0.265, 0.11],
      [0.28, 0.135],
      [0.24, 0.17],
      [0.165, 0.25],
      [0.115, 0.42],
      [0.092, 0.56],
      [0.145, 0.6],
      [0.15, 0.63],
      [0.095, 0.655],
      [0.145, 0.72],
      [0.168, 0.8],
      [0.152, 0.88],
      [0.105, 0.945],
      [0.045, 0.975],
      [0.0, 0.985],
    ],
    28
  );
}

function buildRookGeometry(): THREE.BufferGeometry {
  const body = buildLathe(
    [
      [0.0, 0.0],
      [0.34, 0.0],
      [0.345, 0.05],
      [0.32, 0.09],
      [0.285, 0.13],
      [0.295, 0.16],
      [0.235, 0.21],
      [0.195, 0.42],
      [0.175, 0.68],
      [0.205, 0.74],
      [0.255, 0.8],
      [0.26, 0.89],
      [0.17, 0.89],
      [0.165, 0.81],
      [0.0, 0.81],
    ],
    28
  );

  // 6 radially spaced parapet battlements (merlons)
  const parts: THREE.BufferGeometry[] = [body];
  const merlonCount = 6;
  const merlonRadius = 0.215;
  for (let i = 0; i < merlonCount; i++) {
    const angle = (i / merlonCount) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.11, 0.135, 0.085);
    merlon.translate(0, 0.955, merlonRadius);
    merlon.rotateY(angle);
    parts.push(merlon);
  }

  return normalizeAndMerge(parts);
}

function buildBishopGeometry(): THREE.BufferGeometry {
  // Classical pointed mitre with finial orb and sculpted diagonal mitre cleft
  const body = buildLathe(
    [
      [0.0, 0.0],
      [0.33, 0.0],
      [0.335, 0.05],
      [0.31, 0.085],
      [0.275, 0.125],
      [0.29, 0.155],
      [0.235, 0.2],
      [0.16, 0.36],
      [0.12, 0.58],
      [0.1, 0.67],
      [0.175, 0.71],
      [0.18, 0.745],
      [0.11, 0.775],
      [0.165, 0.86],
      [0.195, 0.96],
      [0.182, 1.07],
      [0.132, 1.18],
      [0.068, 1.255],
      [0.025, 1.295],
      [0.055, 1.33],
      [0.058, 1.37],
      [0.035, 1.4],
      [0.0, 1.41],
    ],
    28
  );

  // Angled mitre slit band/notch accent across the upper dome so silhouette reads cleanly
  const slitShape = new THREE.Shape();
  slitShape.moveTo(-0.022, -0.14);
  slitShape.lineTo(0.022, -0.14);
  slitShape.lineTo(0.022, 0.14);
  slitShape.lineTo(-0.022, 0.14);
  slitShape.closePath();

  const slitCut = new THREE.ExtrudeGeometry(slitShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  slitCut.center();
  slitCut.rotateZ(-Math.PI * 0.26);
  slitCut.translate(0.075, 1.055, 0.03);

  return normalizeAndMerge([body, slitCut]);
}

function buildKnightGeometry(): THREE.BufferGeometry {
  // Lathe pedestal base + collar
  const pedestal = buildLathe(
    [
      [0.0, 0.0],
      [0.34, 0.0],
      [0.345, 0.05],
      [0.32, 0.088],
      [0.285, 0.128],
      [0.3, 0.158],
      [0.245, 0.21],
      [0.22, 0.255],
      [0.0, 0.255],
    ],
    28
  );

  // Carefully sculpted horse head side profile (+Z is forward nose, +Y is up)
  const horseShape = new THREE.Shape();
  // Start at rear neck base
  horseShape.moveTo(-0.18, 0.23);
  // Sweeping lower neck curve up to chest
  horseShape.bezierCurveTo(-0.22, 0.45, -0.24, 0.72, -0.14, 0.98);
  // Crest of mane up to back of ears
  horseShape.bezierCurveTo(-0.09, 1.12, -0.05, 1.2, -0.04, 1.27);
  // Back ear tip
  horseShape.lineTo(-0.01, 1.37);
  horseShape.lineTo(0.055, 1.25);
  // Forehead brow
  horseShape.bezierCurveTo(0.11, 1.24, 0.165, 1.18, 0.215, 1.06);
  // Nose bridge down to muzzle
  horseShape.lineTo(0.325, 0.91);
  // Rounded nostril & upper lip
  horseShape.bezierCurveTo(0.355, 0.87, 0.345, 0.805, 0.295, 0.785);
  // Mouth notch & lower lip
  horseShape.lineTo(0.22, 0.815);
  horseShape.lineTo(0.24, 0.775);
  // Jawline & throat
  horseShape.bezierCurveTo(0.16, 0.76, 0.08, 0.83, 0.05, 0.87);
  // Muscular arched chest back down to front base
  horseShape.bezierCurveTo(0.14, 0.69, 0.21, 0.48, 0.195, 0.23);
  horseShape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(horseShape, {
    depth: 0.17,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Center extrusion along thickness axis, then rotate so profile faces +Z
  headGeo.translate(0, 0, -0.085);
  headGeo.rotateY(-Math.PI / 2);

  // Subtle sculpted second ear ridge for crisp 3/4 silhouette
  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0);
  earShape.lineTo(0.045, 0.125);
  earShape.lineTo(0.085, 0.01);
  earShape.closePath();
  const secondEar = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  secondEar.translate(0, 0, -0.018);
  secondEar.rotateY(-Math.PI / 2);
  secondEar.translate(-0.055, 1.22, 0.015);

  return normalizeAndMerge([pedestal, headGeo, secondEar]);
}

function buildQueenGeometry(): THREE.BufferGeometry {
  const body = buildLathe(
    [
      [0.0, 0.0],
      [0.37, 0.0],
      [0.375, 0.055],
      [0.345, 0.098],
      [0.305, 0.142],
      [0.32, 0.175],
      [0.255, 0.225],
      [0.175, 0.42],
      [0.135, 0.72],
      [0.12, 0.94],
      [0.205, 0.99],
      [0.21, 1.03],
      [0.145, 1.065],
      [0.19, 1.24],
      [0.235, 1.38],
      [0.21, 1.4],
      [0.145, 1.35],
      [0.115, 1.41],
      [0.065, 1.45],
      [0.022, 1.485],
      [0.055, 1.525],
      [0.055, 1.57],
      [0.025, 1.6],
      [0.0, 1.61],
    ],
    32
  );

  const parts: THREE.BufferGeometry[] = [body];
  // 8 royal coronet spikes + tiny crown pearls
  const pointsCount = 8;
  for (let i = 0; i < pointsCount; i++) {
    const angle = (i / pointsCount) * Math.PI * 2;
    const tip = new THREE.ConeGeometry(0.036, 0.115, 10);
    tip.translate(0, 1.42, 0.195);
    tip.rotateY(angle);
    parts.push(tip);

    const pearl = new THREE.SphereGeometry(0.024, 10, 8);
    pearl.translate(0, 1.48, 0.195);
    pearl.rotateY(angle);
    parts.push(pearl);
  }

  return normalizeAndMerge(parts);
}

function buildKingGeometry(): THREE.BufferGeometry {
  const body = buildLathe(
    [
      [0.0, 0.0],
      [0.39, 0.0],
      [0.395, 0.06],
      [0.36, 0.105],
      [0.32, 0.152],
      [0.335, 0.185],
      [0.265, 0.24],
      [0.188, 0.45],
      [0.148, 0.78],
      [0.132, 1.04],
      [0.22, 1.09],
      [0.225, 1.135],
      [0.155, 1.17],
      [0.205, 1.35],
      [0.245, 1.5],
      [0.215, 1.565],
      [0.14, 1.6],
      [0.045, 1.62],
      [0.0, 1.625],
    ],
    32
  );

  // Regal cross finial on top of crown
  const verticalBar = new THREE.BoxGeometry(0.055, 0.24, 0.052);
  verticalBar.translate(0, 1.72, 0);

  const horizontalBar = new THREE.BoxGeometry(0.175, 0.052, 0.052);
  horizontalBar.translate(0, 1.755, 0);

  return normalizeAndMerge([body, verticalBar, horizontalBar]);
}

export interface ChessGeometryLibrary {
  geometries: Record<ChessPieceKind, THREE.BufferGeometry>;
  dispose: () => void;
}

export function createChessGeometryLibrary(): ChessGeometryLibrary {
  const geometries: Record<ChessPieceKind, THREE.BufferGeometry> = {
    pawn: buildPawnGeometry(),
    rook: buildRookGeometry(),
    knight: buildKnightGeometry(),
    bishop: buildBishopGeometry(),
    queen: buildQueenGeometry(),
    king: buildKingGeometry(),
  };

  return {
    geometries,
    dispose: () => {
      (Object.values(geometries) as THREE.BufferGeometry[]).forEach((g) => g.dispose());
    },
  };
}
