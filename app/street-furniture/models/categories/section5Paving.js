import * as THREE from 'three';
import { createBoxMm, createCylMm, mm } from '../geometryHelpers.js';
import {
  addCoursedStoneWallMm,
  addPavingBlockFootwayMm,
  addSlopingStoneFacingMm,
  addStoneCopingUnitsMm,
  createExtrudedZYProfileMm,
} from '../pavingUnitBuilder.js';

function tagObject(mesh, label, dimsMm, materialName) {
  mesh.userData.label = label;
  mesh.userData.dimsMm = dimsMm;
  mesh.userData.materialName = materialName;
  return mesh;
}

const HYD_S5_BASE =
  'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_5/pdf/';

const PAVER_COLORS = {
  grey: { hex: 0xa4a6a8, rgb: [164, 166, 168], label: 'Grey (Common)' },
  brown: { hex: 0x9c7457, rgb: [156, 116, 87], label: 'Brown (Common)' },
  red: { hex: 0x9e4b40, rgb: [158, 75, 64], label: 'Red (Common)' },
  dark_grey: { hex: 0x5c6066, rgb: [92, 96, 102], label: 'Dark Grey (Special)' },
  green: { hex: 0x587857, rgb: [88, 120, 87], label: 'Green (Special)' },
  yellow: { hex: 0xd4ad28, rgb: [212, 173, 40], label: 'Yellow (Special)' },
};

const TACTILE_COLORS = {
  yellow: { hex: 0xdca916, label: 'Safety Yellow (High Contrast)' },
  red: { hex: 0xb04839, label: 'Terracotta Red' },
  grey: { hex: 0x9fa3a8, label: 'Grey' },
};

// --- Shared procedural textures (SSR-safe) ---
const _texCache = new Map();

function makeStoneTexture() {
  if (_texCache.has('stone')) return _texCache.get('stone');
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6f6c66';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 5;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = -((r * 47) % 60);
    while (x < 260) {
      const w = 52 + (((r * 19 + x * 3) | 0) % 44);
      const tone = 128 + (((r * 31 + x * 13) | 0) % 42);
      ctx.fillStyle = `rgb(${tone + 6},${tone + 1},${tone - 9})`;
      ctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 2, r * rh + 2, w - 4, rh - 4);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  _texCache.set('stone', tex);
  return tex;
}

function makeSoilTexture() {
  if (_texCache.has('soil')) return _texCache.get('soil');
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a4330';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const t = Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${72 + t},${52 + Math.floor(t * 0.7)},${32 + Math.floor(t * 0.45)},0.55)`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  _texCache.set('soil', tex);
  return tex;
}

function makeMulchTexture() {
  if (_texCache.has('mulch')) return _texCache.get('mulch');
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6f4b2b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const a = Math.random() * Math.PI;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const v = Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${95 + v},${64 + Math.floor(v * 0.6)},${36 + Math.floor(v * 0.4)})`;
    ctx.fillRect(-5, -1.2, 10, 2.4);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  _texCache.set('mulch', tex);
  return tex;
}

function makeGeogridTexture() {
  if (_texCache.has('geogrid')) return _texCache.get('geogrid');
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(20, 110, 72, 0.92)';
  ctx.lineWidth = 5;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  _texCache.set('geogrid', tex);
  return tex;
}

function makeScaledPavingMat(baseMat, widthMm, depthMm) {
  if (!baseMat?.map) return baseMat;
  const mat = baseMat.clone();
  const tex = baseMat.map.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.5, widthMm / 800), Math.max(0.5, depthMm / 800));
  tex.needsUpdate = true;
  mat.map = tex;
  return mat;
}

function getLocalMats() {
  return {
    stone: new THREE.MeshStandardMaterial({
      map: makeStoneTexture(),
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
      userData: { materialLabel: 'Dressed Natural Stone Facing (G.S. Clause 24.192)' },
    }),
    soil: new THREE.MeshStandardMaterial({
      map: makeSoilTexture(),
      roughness: 0.98,
      metalness: 0.0,
      userData: { materialLabel: 'Soil Mix (Planting Medium)' },
    }),
    mulch: new THREE.MeshStandardMaterial({
      map: makeMulchTexture(),
      roughness: 0.96,
      metalness: 0.0,
      userData: { materialLabel: '50 mm Organic Bark Mulch Layer' },
    }),
    cdg: new THREE.MeshStandardMaterial({
      color: 0xb78b5e,
      roughness: 0.95,
      metalness: 0.0,
      userData: { materialLabel: 'Compacted Completely Decomposed Granite (CDG)' },
    }),
    subBase: new THREE.MeshStandardMaterial({
      color: 0x9b8a72,
      roughness: 0.96,
      metalness: 0.02,
      userData: { materialLabel: 'Granular Sub-Base (Type 1)' },
    }),
    bitBase: new THREE.MeshStandardMaterial({
      color: 0x454950,
      roughness: 0.9,
      metalness: 0.04,
      userData: { materialLabel: '100 mm Bituminous Road Base' },
    }),
    sandBed: new THREE.MeshStandardMaterial({
      color: 0xcab284,
      roughness: 0.96,
      metalness: 0.0,
      userData: { materialLabel: 'Sand-Cement Bedding (85% Sand / 15% Cement, Dry Mix)' },
    }),
    geogrid: new THREE.MeshStandardMaterial({
      map: makeGeogridTexture(),
      transparent: true,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      roughness: 0.55,
      metalness: 0.08,
      userData: { materialLabel: 'Geogrid (≥50 kN/m, max 25.4×25.4 mm aperture, 300 mm lap)' },
    }),
    granularFilter: new THREE.MeshStandardMaterial({
      color: 0x87898c,
      roughness: 0.94,
      metalness: 0.04,
      userData: { materialLabel: 'Granular Filter Material (Size 20–25 mm) in Geotextile' },
    }),
    shotcrete: new THREE.MeshStandardMaterial({
      color: 0x9c9e9b,
      roughness: 0.93,
      metalness: 0.02,
      userData: { materialLabel: 'Existing Shotcreted Slope (≤50°)' },
    }),
    rebar: new THREE.MeshStandardMaterial({
      color: 0x8f4e2a,
      roughness: 0.55,
      metalness: 0.72,
      userData: { materialLabel: 'High-Yield Steel Reinforcement (T12 @ 200 c/c / C283 Mesh)' },
    }),
    gmsAngle: new THREE.MeshStandardMaterial({
      color: 0xadb4bd,
      roughness: 0.38,
      metalness: 0.82,
      userData: { materialLabel: 'Hot-Dip Galvanized Mild Steel (GMS)' },
    }),
    bark: new THREE.MeshStandardMaterial({
      color: 0x6c513b,
      roughness: 0.92,
      metalness: 0.0,
      userData: { materialLabel: 'Tree Trunk (Clear Trunk)' },
    }),
    rubberHose: new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.82,
      metalness: 0.04,
      userData: { materialLabel: 'Ø25 mm Rubber Garden Hose Cushion' },
    }),
    rootBarrier: new THREE.MeshStandardMaterial({
      color: 0x1d2529,
      roughness: 0.5,
      metalness: 0.05,
      userData: { materialLabel: 'Vertical Root Barrier (600 mm deep, near utilities)' },
    }),
    rope: new THREE.MeshStandardMaterial({
      color: 0xc8a464,
      roughness: 0.88,
      metalness: 0.02,
      userData: { materialLabel: 'Ø5 mm Approved Rope Tie' },
    }),
    stakeSteel: new THREE.MeshStandardMaterial({
      color: 0x3b4d3e,
      roughness: 0.55,
      metalness: 0.65,
      userData: { materialLabel: '40×40×4 M.S. Angle Iron Stake (Primed & Painted)' },
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0x4b7d3b,
      roughness: 0.88,
      metalness: 0.0,
      userData: { materialLabel: 'Planting / Rootball Indicative Volume' },
    }),
    kerbConc: new THREE.MeshStandardMaterial({
      color: 0xc8cac6,
      roughness: 0.86,
      metalness: 0.02,
      userData: { materialLabel: 'Precast Concrete Road Kerb (Grade 30/20, H 1118)' },
    }),
  };
}

// --- Helper: Inset a CCW 2D polygon inward by distMm (positive = shrink) ---
function insetPolygon2D(pts, distMm) {
  const n = pts.length;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    // Inward normal for CCW polygon is (-dy/len, dx/len)
    const nx = -dy / len;
    const ny = dx / len;
    lines.push({
      p: [a[0] + nx * distMm, a[1] + ny * distMm],
      dir: [dx / len, dy / len],
    });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n];
    const l2 = lines[i];
    const denom = l1.dir[0] * l2.dir[1] - l1.dir[1] * l2.dir[0];
    if (Math.abs(denom) < 1e-6) {
      out.push(l2.p);
      continue;
    }
    const t = ((l2.p[0] - l1.p[0]) * l2.dir[1] - (l2.p[1] - l1.p[1]) * l2.dir[0]) / denom;
    out.push([l1.p[0] + l1.dir[0] * t, l1.p[1] + l1.dir[1] * t]);
  }
  return out;
}

// --- Helper: Fillet vertices of a 2D polygon (keeps 90° corners tight for 4-way tile junctions) ---
function filletPolygon2D(pts, radiusFn, arcSegs = 4) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - cur[0];
    const v1y = prev[1] - cur[1];
    const v2x = next[0] - cur[0];
    const v2y = next[1] - cur[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const ang = Math.acos(dot); // interior/bend angle in (0, pi)
    const r = radiusFn(i, ang, cur);
    if (!r || r <= 0.1 || Math.abs(Math.PI - ang) < 0.01) {
      out.push(cur);
      continue;
    }
    const halfTan = Math.tan(ang / 2);
    const maxT = Math.min(l1, l2) * 0.35;
    const tLen = Math.min(r / halfTan, maxT);
    const actualR = tLen * halfTan;
    const u1x = v1x / l1;
    const u1y = v1y / l1;
    const u2x = v2x / l2;
    const u2y = v2y / l2;
    const p1 = [cur[0] + u1x * tLen, cur[1] + u1y * tLen];
    const p2 = [cur[0] + u2x * tLen, cur[1] + u2y * tLen];
    // Bisector points from vertex toward circle center
    let bx = u1x + u2x;
    let by = u1y + u2y;
    const bLen = Math.hypot(bx, by) || 1;
    bx /= bLen;
    by /= bLen;
    const distC = actualR / Math.sin(ang / 2);
    const cx = cur[0] + bx * distC;
    const cy = cur[1] + by * distC;
    let a1 = Math.atan2(p1[1] - cy, p1[0] - cx);
    let a2 = Math.atan2(p2[1] - cy, p2[0] - cx);
    let da = a2 - a1;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    for (let s = 0; s <= arcSegs; s++) {
      const a = a1 + (da * s) / arcSegs;
      out.push([cx + Math.cos(a) * actualR, cy + Math.sin(a) * actualR]);
    }
  }
  return out;
}

// --- Helper: Loft a CCW 2D polygon into a watertight block with exact vertical walls & 45° top chamfer ---
function createChamferedLoftGeo(outerPtsMm, innerPtsMm, thkMm, chamferMm) {
  const n = outerPtsMm.length;
  const hBody = Math.max(4, thkMm - chamferMm);
  const positions = [];

  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  // Map 2D (x, y) CCW to 3D (x, Y, -y) to match ExtrudeGeometry + rotateX(-PI/2)
  const pt3 = (p, yMm) => [mm(p[0]), mm(yMm), mm(-p[1])];

  // Vertical side walls (y: 0 -> hBody) — outward normal faces right of CCW edge
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const b0 = pt3(outerPtsMm[i], 0);
    const b1 = pt3(outerPtsMm[j], 0);
    const t0 = pt3(outerPtsMm[i], hBody);
    const t1 = pt3(outerPtsMm[j], hBody);
    pushQuad(b0, b1, t1, t0);
  }

  // Top 45° chamfer skirt (y: hBody -> thkMm)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0 = pt3(outerPtsMm[i], hBody);
    const o1 = pt3(outerPtsMm[j], hBody);
    const i0 = pt3(innerPtsMm[i], thkMm);
    const i1 = pt3(innerPtsMm[j], thkMm);
    pushQuad(o0, o1, i1, i0);
  }

  // Triangulate top cap (normal +Y) and bottom cap (normal -Y)
  const topVecs = innerPtsMm.map(([x, y]) => new THREE.Vector2(x, y));
  const topTris = THREE.ShapeUtils.triangulateShape(topVecs, []);
  for (const [ia, ib, ic] of topTris) {
    // In (x, z=-y), CCW (a,b,c) has normal +Y
    pushTri(pt3(innerPtsMm[ia], thkMm), pt3(innerPtsMm[ib], thkMm), pt3(innerPtsMm[ic], thkMm));
  }

  const botVecs = outerPtsMm.map(([x, y]) => new THREE.Vector2(x, y));
  const botTris = THREE.ShapeUtils.triangulateShape(botVecs, []);
  for (const [ia, ib, ic] of botTris) {
    // Reverse winding for bottom normal -Y
    pushTri(pt3(outerPtsMm[ia], 0), pt3(outerPtsMm[ic], 0), pt3(outerPtsMm[ib], 0));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

// --- Helper: Exact H 5101B Type 'A' interlocking paving block (225×112.5 nominal, 37.5mm module grid, ±10mm zig-zag) ---
// Exact isohedral C2 tessellation: 0.00 mm gap / 0.00 mm overlap in Stack, Stretcher, Basket-Weave, Herringbone 90° & 45° (H 5114C).
function createTypeABlockGeo(thicknessMm, jointGapMm = 1.6) {
  const nominalPts = [
    [-112.5, -56.25], // 0: 90° corner
    [-75.0, -46.25],  // 1: +10 notch (137°)
    [-37.5, -66.25],  // 2: -10 peak  (137°)
    [37.5, -46.25],   // 3: +10 notch (137°)
    [75.0, -66.25],   // 4: -10 peak  (137°)
    [112.5, -56.25],  // 5: 90° corner
    [102.5, -18.75],  // 6: -10 notch (137°)
    [122.5, 18.75],   // 7: +10 peak  (137°)
    [112.5, 56.25],   // 8: 90° corner
    [75.0, 46.25],    // 9: -10 notch (137°)
    [37.5, 66.25],    // 10: +10 peak (137°)
    [-37.5, 46.25],   // 11: -10 notch (137°)
    [-75.0, 66.25],   // 12: +10 peak (137°)
    [-112.5, 56.25],  // 13: 90° corner
    [-102.5, 18.75],  // 14: +10 notch (137°)
    [-122.5, -18.75], // 15: -10 peak (137°)
  ];

  // Symmetric rounding on 137° zig-zag bends (H 5101B 10R/13R/7R family) keeps adjacent teeth mating flush;
  // keep 90° corners sharp (1.5R micro-relief) so 4-corner junctions don't leave diamond pinholes.
  const wallNominal = filletPolygon2D(nominalPts, (_i, ang) => (ang < 1.9 ? 1.5 : 10), 4);
  const halfJoint = jointGapMm * 0.5;
  const chamfer = thicknessMm >= 80 ? 5 : 4; // H 5101B Section A-A: 4mm (D=60) or 5mm (D=80) at 45°

  const outerPts = insetPolygon2D(wallNominal, halfJoint);
  const innerPts = insetPolygon2D(wallNominal, halfJoint + chamfer);
  return createChamferedLoftGeo(outerPts, innerPts, thicknessMm, chamfer);
}

// --- Helper: Chamfered rectangular paver block/slab (H 5102B / H 5114C) ---
function createChamferRectGeo(lenMm, widMm, thkMm, chamferMm = 5) {
  const w = mm(lenMm - chamferMm * 2);
  const d = mm(widMm - chamferMm * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2);
  shape.lineTo(w / 2, -d / 2);
  shape.lineTo(w / 2, d / 2);
  shape.lineTo(-w / 2, d / 2);
  shape.closePath();
  const bodyH = Math.max(6, thkMm - chamferMm);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(bodyH),
    bevelEnabled: true,
    bevelThickness: mm(chamferMm),
    bevelSize: mm(chamferMm),
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.computeBoundingBox();
  const sy = mm(thkMm) / geo.boundingBox.max.y;
  geo.scale(1, sy, 1);
  return geo;
}

// --- Helper: Standard K1 roadside kerb segment (H 1118A: 125 wide × 255 tall) ---
// If roadFacing = '+Z', kerb spans zBackMm .. zBackMm + 125 with sloped face facing +Z
// If roadFacing = '-Z', kerb spans zBackMm - 125 .. zBackMm with sloped face facing -Z
function addK1KerbRow(group, lengthMm, zBackMm, roadTopYMm, kerbMat, roadFacing = '+Z') {
  const shape = new THREE.Shape();
  const h = 255;
  const baseDrop = 130; // 125mm exposed upstand above roadTopYMm
  shape.moveTo(0, -baseDrop);
  shape.lineTo(125, -baseDrop);
  shape.lineTo(125, 0);
  shape.lineTo(118, h - baseDrop - 105);
  shape.lineTo(100, h - baseDrop);
  shape.lineTo(0, h - baseDrop);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(lengthMm), bevelEnabled: false });
  geo.scale(mm(1), mm(1), 1);
  const kerbMesh = new THREE.Mesh(geo, kerbMat);
  if (roadFacing === '+Z') {
    geo.rotateY(-Math.PI / 2); // +X -> +Z, +Z -> -X
    kerbMesh.position.set(mm(lengthMm / 2), mm(roadTopYMm), mm(zBackMm));
  } else {
    geo.rotateY(Math.PI / 2); // +X -> -Z, +Z -> +X
    kerbMesh.position.set(mm(-lengthMm / 2), mm(roadTopYMm), mm(zBackMm));
  }
  kerbMesh.castShadow = true;
  kerbMesh.receiveShadow = true;
  tagObject(kerbMesh, 'Precast Concrete Kerb Type K1 (H 1118A)', `${lengthMm} × 125 × 255 mm`, 'Grade 30/20 Concrete');
  group.add(kerbMesh);
}

// --- Helper: Rounded pill rib geometry for H 5118E Directional Tactile Paver ---
function createDirectionalRibGeo(lengthMm, baseW, topW, heightMm) {
  const rBase = mm(baseW / 2);
  const straightHalf = mm((lengthMm - baseW) / 2);
  const shape = new THREE.Shape();
  shape.absarc(-straightHalf, 0, rBase, Math.PI / 2, (3 * Math.PI) / 2, false);
  shape.lineTo(straightHalf, -rBase);
  shape.absarc(straightHalf, 0, rBase, -Math.PI / 2, Math.PI / 2, false);
  shape.closePath();

  const bevel = (baseW - topW) / 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(Math.max(1, heightMm - 2)),
    bevelEnabled: true,
    bevelThickness: mm(Math.min(2, heightMm)),
    bevelSize: mm(bevel),
    bevelSegments: 1,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.computeBoundingBox();
  const sy = mm(heightMm) / geo.boundingBox.max.y;
  geo.scale(1, sy, 1);
  return geo;
}

export const SECTION5_PAVING_MODELS = [
  // =========================================================================
  // 1. H 5101B / H 5102B / H 5114C — Concrete Paving Blocks & Bonding Patterns
  // =========================================================================
  {
    id: 'h5101b',
    drawingNo: 'H 5101B / H 5102B / H 5114C',
    title: 'Concrete Paving Blocks & Bonding Patterns',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5101b.pdf`,
    description:
      'Precast concrete interlocking paving blocks Type A (225×112.5 mm, H 5101B), rectangular Type B (200×100 mm, H 5102B), and slabs (H 5114C) in standard HyD bonding patterns and colours.',
    specs: {
      steel: 'Precast Concrete Paving Units (No reinforcement)',
      concrete: 'Thickness 60 mm (footway) or 80 mm (carriageway / heavy loading)',
      finish: 'Grey, Brown, Red (Common) · Dark Grey, Green, Yellow (Special)',
      notes: 'H 5114C Note 5: Herringbone pattern is preferred for footpath locations subject to heavy loading.',
    },
    params: [
      {
        key: 'unitType',
        label: 'Unit Type',
        type: 'select',
        default: 'type_b',
        options: [
          { value: 'type_a', label: "Type 'A' Interlocking (225 × 112.5 mm, H 5101B)" },
          { value: 'type_b', label: "Type 'B' Rectangular (200 × 100 mm, H 5102B)" },
          { value: 'slab_200', label: 'Slab (200 × 200 mm, H 5114C)' },
          { value: 'slab_300', label: 'Slab (300 × 300 mm, H 5114C)' },
          { value: 'slab_200x300', label: 'Slab (200 × 300 mm, H 5114C)' },
        ],
      },
      {
        key: 'pattern',
        label: 'Bonding Pattern (H 5114C)',
        type: 'select',
        default: 'herringbone',
        options: [
          { value: 'herringbone', label: 'Herringbone 90° (Preferred)', showWhen: (p) => p.unitType === 'type_a' || p.unitType === 'type_b' },
          { value: 'herringbone_45', label: 'Herringbone 45°', showWhen: (p) => p.unitType === 'type_a' || p.unitType === 'type_b' },
          { value: 'stretcher', label: 'Stretcher Bond (0°)' },
          { value: 'stretcher_90', label: 'Stretcher Bond (90°)', showWhen: (p) => p.unitType === 'type_a' || p.unitType === 'type_b' || p.unitType === 'slab_200x300' },
          { value: 'stack', label: 'Stack Bond (0°)' },
          { value: 'stack_90', label: 'Stack Bond (90°)', showWhen: (p) => p.unitType === 'type_a' || p.unitType === 'type_b' },
          { value: 'basket', label: 'Basket-Weave', showWhen: (p) => p.unitType === 'type_a' || p.unitType === 'type_b' },
        ],
      },
      {
        key: 'thickness',
        label: 'Thickness D',
        type: 'select',
        default: '60',
        options: [
          { value: '60', label: '60 mm (Footway)' },
          { value: '80', label: '80 mm (Carriageway)' },
        ],
      },
      {
        key: 'colour',
        label: 'Colour (H 5114C)',
        type: 'select',
        default: 'grey',
        options: Object.entries(PAVER_COLORS).map(([v, c]) => ({ value: v, label: c.label })),
      },
      {
        key: 'viewMode',
        label: 'Layout',
        type: 'select',
        default: 'patch',
        options: [
          { value: 'patch', label: 'Sample Patch (Bonding View)' },
          { value: 'single', label: 'Single Unit Detail' },
        ],
      },
    ],
    build(params) {
      const group = new THREE.Group();
      const thk = Number(params.thickness) || 60;
      const col = PAVER_COLORS[params.colour] || PAVER_COLORS.grey;
      const mat = new THREE.MeshStandardMaterial({
        color: col.hex,
        roughness: 0.86,
        metalness: 0.02,
        userData: { materialLabel: `Precast Concrete Paving Unit (${col.label})` },
      });
      const altMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(col.hex).offsetHSL(0, 0, -0.045),
        roughness: 0.88,
        metalness: 0.02,
        userData: { materialLabel: `Precast Concrete Paving Unit (${col.label})` },
      });
      const lm = getLocalMats();

      const uType = params.unitType;
      const gap = 2.5;
      const isSingle = params.viewMode === 'single';

      let geo;
      let bLen = 200;
      let bWid = 100;
      let labelName = "Type 'B' Block (H 5102B)";

      if (uType === 'type_a') {
        geo = createTypeABlockGeo(thk);
        bLen = 225;
        bWid = 112.5;
        labelName = "Type 'A' Block (H 5101B)";
      } else if (uType === 'slab_200') {
        geo = createChamferRectGeo(200 - gap, 200 - gap, thk, 4);
        bLen = 200;
        bWid = 200;
        labelName = 'Paving Slab 200×200 (H 5114C)';
      } else if (uType === 'slab_300') {
        geo = createChamferRectGeo(300 - gap, 300 - gap, thk, 4);
        bLen = 300;
        bWid = 300;
        labelName = 'Paving Slab 300×300 (H 5114C)';
      } else if (uType === 'slab_200x300') {
        geo = createChamferRectGeo(300 - gap, 200 - gap, thk, 4);
        bLen = 300;
        bWid = 200;
        labelName = 'Paving Slab 200×300 (H 5114C)';
      } else {
        geo = createChamferRectGeo(200 - gap, 100 - gap, thk, 5);
      }

      const placeUnit = (xMm, zMm, rotY = 0, alt = false) => {
        const mesh = new THREE.Mesh(geo, alt ? altMat : mat);
        mesh.position.set(mm(xMm), mm(isSingle ? 0 : 30), mm(zMm));
        mesh.rotation.y = rotY;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tagObject(mesh, labelName, `${bLen} × ${bWid} × ${thk} mm`, `Precast Concrete (${col.label})`);
        group.add(mesh);
      };

      if (isSingle) {
        placeUnit(0, 0, 0, false);
        return {
          group,
          summary: `${labelName} · ${bLen}×${bWid}×${thk} mm · ${col.label}`,
          dimensionsMm: { length: bLen, width: bWid, height: thk },
        };
      }

      // Lay sample patch on 30mm sand-cement bed (all H 5114C bonding patterns)
      let pat = params.pattern;
      const isBlock = uType === 'type_a' || uType === 'type_b';
      if (!isBlock && (pat === 'herringbone' || pat === 'herringbone_45' || pat === 'basket' || pat === 'stack_90')) {
        pat = 'stretcher';
      }
      if (pat === 'stretcher_90' && !isBlock && uType !== 'slab_200x300') {
        pat = 'stretcher';
      }

      const bedSize = 900;
      const halfLimit = bedSize / 2;
      if ((pat === 'herringbone' || pat === 'herringbone_45') && isBlock) {
        const step = bWid;
        const rotPatch = pat === 'herringbone_45' ? Math.PI / 4 : 0;
        const cosR = Math.cos(rotPatch);
        const sinR = Math.sin(rotPatch);
        const n = pat === 'herringbone_45' ? 7 : 5;
        const placed = new Set();
        const maxC = pat === 'herringbone_45' ? halfLimit - step * 0.25 : halfLimit - step * 0.4;
        for (let r = -n; r <= n; r++) {
          for (let c = -n; c <= n; c++) {
            const m = ((c + r) % 4 + 4) % 4;
            let cx;
            let cz;
            let uRot;
            let alt;
            if (m === 0 && !placed.has(`h${c}_${r}`)) {
              placed.add(`h${c}_${r}`);
              cx = (c + 1) * step;
              cz = (r + 0.5) * step;
              uRot = 0;
              alt = (r + c) % 2 === 0;
            } else if (m === 2 && !placed.has(`v${c}_${r}`)) {
              placed.add(`v${c}_${r}`);
              cx = (c + 0.5) * step;
              cz = (r + 1) * step;
              uRot = Math.PI / 2;
              alt = (r + c) % 2 !== 0;
            } else {
              continue;
            }
            // Rotate patch coordinates cleanly around Y when Herringbone 45°
            const wx = cx * cosR + cz * sinR;
            const wz = -cx * sinR + cz * cosR;
            if (Math.abs(wx) <= maxC && Math.abs(wz) <= maxC) {
              placeUnit(wx, wz, uRot + rotPatch, alt);
            }
          }
        }
      } else if (pat === 'basket' && isBlock) {
        const cell = bLen;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const cx = c * cell;
            const cz = r * cell;
            if (Math.abs(cx) > halfLimit - cell * 0.4 || Math.abs(cz) > halfLimit - cell * 0.4) continue;
            const horiz = (r + c) % 2 === 0;
            if (horiz) {
              placeUnit(cx, cz - bWid / 2, 0, false);
              placeUnit(cx, cz + bWid / 2, 0, true);
            } else {
              placeUnit(cx - bWid / 2, cz, Math.PI / 2, false);
              placeUnit(cx + bWid / 2, cz, Math.PI / 2, true);
            }
          }
        }
      } else {
        const isRot90 = pat === 'stretcher_90' || pat === 'stack_90';
        const isStretcher = pat === 'stretcher' || pat === 'stretcher_90';
        const cols = Math.max(2, Math.floor(bedSize / bLen));
        const rows = Math.max(2, Math.floor(bedSize / bWid));
        for (let r = 0; r < rows; r++) {
          const xOff = isStretcher && r % 2 === 1 ? bLen * 0.5 : 0;
          for (let c = 0; c < cols; c++) {
            const lx = (c - (cols - 1) / 2) * bLen + xOff;
            const lz = (r - (rows - 1) / 2) * bWid;
            if (Math.abs(lx) <= halfLimit) {
              if (isRot90) {
                placeUnit(lz, -lx, Math.PI / 2, (r + c) % 2 === 1);
              } else {
                placeUnit(lx, lz, 0, (r + c) % 2 === 1);
              }
            }
          }
        }
      }

      // 30mm sand-cement bed sized cleanly to cover all placed blocks + 20mm margin
      const paverBox = new THREE.Box3().setFromObject(group);
      const pSz = new THREE.Vector3();
      const pCtr = new THREE.Vector3();
      paverBox.getSize(pSz);
      paverBox.getCenter(pCtr);
      const bedW = Math.ceil((pSz.x * 1000 + 40) / 10) * 10;
      const bedD = Math.ceil((pSz.z * 1000 + 40) / 10) * 10;
      createBoxMm(group, bedW, 30, bedD, lm.sandBed, {
        x: pCtr.x,
        y: mm(15),
        z: pCtr.z,
        name: 'sand_bed',
        label: '30 mm Sand-Cement Bedding (85% Sand / 15% Cement)',
        dimsMm: `${bedW} × ${bedD} × 30 mm`,
        materialName: 'Dry Sand-Cement Mix (H 1103 / H 5125D)',
      });

      const box = new THREE.Box3().setFromObject(group);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      return {
        group,
        summary: `${labelName} · ${pat} · ${thk} mm · ${col.label}`,
        dimensionsMm: { length: sz.x * 1000, width: sz.z * 1000, height: thk + 30 },
      };
    },
  },

  // =========================================================================
  // 2. H 5118E / H 5123B — Tactile Pavers (Hazard, Positional & Directional)
  // =========================================================================
  {
    id: 'h5118e',
    drawingNo: 'H 5118E / H 5123B',
    title: 'Tactile Pavers (Hazard, Positional & Directional)',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5118e.pdf`,
    description:
      'Precast concrete tactile warning, positional, and directional tiles/slabs/blocks with exact 5 mm raised studs or ribs (H 5118E) and bedding details (H 5123B).',
    specs: {
      steel: 'Precast Concrete Tactile Paver (RD/GN/044 Appendix B6)',
      concrete: 'Tile 15 mm · Slab / Block 60 mm · 5 mm raised stud/rib profile',
      finish: 'High-contrast Safety Yellow (Wet Pendulum ≥45–60)',
      notes: 'Hazard: 6×6 Ø35/Ø25 @ 50 c/c · Positional: 5×5 Ø23/Ø12 @ 60 c/c · Directional: 4 ribs 34/22 @ 75 c/c.',
    },
    params: [
      {
        key: 'tactileType',
        label: 'Tactile Pattern',
        type: 'select',
        default: 'hazard_slab',
        options: [
          { value: 'hazard_slab', label: 'Hazard Warning Tile / Slab (300 × 300 mm)' },
          { value: 'hazard_block', label: 'Hazard Warning Block (200 × 100 mm)' },
          { value: 'positional', label: 'Positional Tile / Slab (300 × 300 mm)' },
          { value: 'directional', label: 'Directional Tile / Slab (300 × 300 mm)' },
        ],
      },
      {
        key: 'thickness',
        label: 'Unit Thickness',
        type: 'select',
        default: '60',
        options: [
          { value: '60', label: '60 mm (Slab / Block)' },
          { value: '15', label: '15 mm (Tile)' },
        ],
      },
      {
        key: 'layout',
        label: 'Layout',
        type: 'select',
        default: 'strip',
        options: [
          { value: 'strip', label: '3×2 Strip' },
          { value: 'single', label: 'Single Unit' },
        ],
      },
      {
        key: 'showBedding',
        label: 'Show Bedding (H 5123B)',
        type: 'toggle',
        default: true,
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const tc = TACTILE_COLORS.yellow;
      const thk = params.tactileType === 'hazard_block' ? 60 : Number(params.thickness) || 60;
      const mat = new THREE.MeshStandardMaterial({
        color: tc.hex,
        roughness: 0.72,
        metalness: 0.04,
        userData: { materialLabel: `Precast Concrete Tactile Paver (${tc.label})` },
      });

      const isBlock = params.tactileType === 'hazard_block';
      const uLen = isBlock ? 200 : 300;
      const uWid = isBlock ? 100 : 300;
      const cols = params.layout === 'single' ? 1 : 3;
      const rows = params.layout === 'single' ? 1 : isBlock ? 3 : 2;
      const joint = 2.5;
      const bedH = params.showBedding ? (thk === 15 ? 10 : 30) : 0;
      const slabH = params.showBedding && thk === 15 ? 75 : 0;
      const baseTopY = slabH + bedH;

      const tileGeo = createChamferRectGeo(uLen - joint, uWid - joint, thk, thk === 15 ? 2 : 3);
      let studGeo = null;
      let ribGeo = null;
      let studOffsets = [];

      if (params.tactileType === 'hazard_slab') {
        studGeo = new THREE.CylinderGeometry(mm(12.5), mm(17.5), mm(5), 14);
        for (let r = 0; r < 6; r++) {
          for (let c = 0; c < 6; c++) {
            studOffsets.push([-125 + c * 50, -125 + r * 50]);
          }
        }
      } else if (params.tactileType === 'hazard_block') {
        studGeo = new THREE.CylinderGeometry(mm(12.5), mm(17.5), mm(5), 14);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            studOffsets.push([-75 + c * 50, -25 + r * 50]);
          }
        }
      } else if (params.tactileType === 'positional') {
        studGeo = new THREE.CylinderGeometry(mm(6), mm(11.5), mm(5), 14);
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            studOffsets.push([-120 + c * 60, -120 + r * 60]);
          }
        }
      } else {
        ribGeo = createDirectionalRibGeo(285, 34, 22, 5);
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c - (cols - 1) / 2) * uLen;
          const cz = (r - (rows - 1) / 2) * uWid;
          const tile = new THREE.Mesh(tileGeo, mat);
          tile.position.set(mm(cx), mm(baseTopY), mm(cz));
          tile.castShadow = true;
          tile.receiveShadow = true;
          tagObject(
            tile,
            `Tactile Paver (${params.tactileType.replace('_', ' ')})`,
            `${uLen} × ${uWid} × ${thk} mm (+5 mm profile)`,
            tc.label
          );
          group.add(tile);

          if (studGeo) {
            for (const [ox, oz] of studOffsets) {
              const s = new THREE.Mesh(studGeo, mat);
              s.position.set(mm(cx + ox), mm(baseTopY + thk + 2.5), mm(cz + oz));
              s.castShadow = true;
              s.receiveShadow = true;
              group.add(s);
            }
          } else if (ribGeo) {
            for (let i = 0; i < 4; i++) {
              const rib = new THREE.Mesh(ribGeo, mat);
              rib.position.set(mm(cx - 112.5 + i * 75), mm(baseTopY + thk), mm(cz));
              rib.rotation.y = Math.PI / 2;
              rib.castShadow = true;
              rib.receiveShadow = true;
              group.add(rib);
            }
          }
        }
      }

      const totalL = cols * uLen;
      const totalW = rows * uWid;
      if (params.showBedding) {
        if (slabH > 0) {
          createBoxMm(group, totalL + 40, slabH, totalW + 40, mats.concreteExposed, {
            y: mm(slabH / 2),
            label: '75 mm Unreinforced Concrete Slab (Grade 30)',
            dimsMm: `${totalL + 40} × ${totalW + 40} × 75 mm`,
            materialName: 'Grade 30 Concrete (H 5123B Detail B)',
          });
        }
        createBoxMm(group, totalL + 40, bedH, totalW + 40, lm.sandBed, {
          y: mm(slabH + bedH / 2),
          label: `${bedH} mm ${thk === 15 ? 'Cement Mortar' : 'Sand-Cement Bedding'} (H 5123B)`,
          dimsMm: `${totalL + 40} × ${totalW + 40} × ${bedH} mm`,
          materialName: thk === 15 ? '1:3 Cement Mortar' : 'Sand-Cement Bedding',
        });
      }

      return {
        group,
        summary: `H 5118E · ${params.tactileType.replace('_', ' ')} · ${thk}mm + 5mm studs/ribs`,
        dimensionsMm: { length: totalL, width: totalW, height: baseTopY + thk + 5 },
      };
    },
  },

  // =========================================================================
  // 3. H 5103C — Dwarf Walls - Stone
  // =========================================================================
  {
    id: 'h5103c',
    drawingNo: 'H 5103C',
    title: 'Dwarf Wall — Stone',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5103c.pdf`,
    description:
      'Stone-faced dwarf planter wall in Vertical (200 mm stem, ≤500 mm height) and Sloping (725 mm battered facing with H 1118 kerb) configurations on Grade 30/20 concrete.',
    specs: {
      steel: 'Masonry Stone Facing (G.S. Clause 24.192)',
      concrete: 'Grade 30/20 footing (350×150 mm for vertical) & kerb backing',
      finish: 'Dressed Stone Facing · 50 mm Bark Mulch over Soil Mix',
      notes: 'H 5103C: Vertical wall max 500 mm above FGL (+125 mm buried); sloping wall interfaces with H 1118 kerb.',
    },
    params: [
      {
        key: 'variant',
        label: 'Wall Profile',
        type: 'select',
        default: 'vertical',
        options: [
          { value: 'vertical', label: 'Vertical Stone Wall (200 mm wide)' },
          { value: 'sloping', label: 'Sloping Stone Wall (725 mm batter)' },
        ],
      },
      {
        key: 'lengthMm',
        label: 'Wall Length',
        type: 'range',
        min: 1500,
        max: 4500,
        step: 500,
        default: 2500,
        unit: 'mm',
      },
      {
        key: 'heightMm',
        label: 'Exposed Height (Vertical)',
        type: 'range',
        min: 300,
        max: 500,
        step: 50,
        default: 500,
        unit: 'mm',
        showWhen: (p) => p.variant === 'vertical',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const len = Number(params.lengthMm) || 2500;

      if (params.variant === 'vertical') {
        const expH = Number(params.heightMm) || 500;
        const embed = 125;
        const footH = 150;
        const fglY = footH + embed; // 275 mm
        const wallTopY = fglY + expH;
        const wallH = expH + embed;

        // Grade 30/20 concrete footing (Y: 0..150, Z: -175..+175)
        createBoxMm(group, len, footH, 350, mats.concreteExposed, {
          y: mm(footH / 2),
          z: 0,
          isFooting: true,
          label: 'Grade 30/20 Concrete Footing',
          dimsMm: `${len} × 350 × 150 mm`,
          materialName: 'Grade 30/20 Concrete',
        });

        // Real 3D coursed stone masonry dwarf wall (200 mm wide, Z: -100..+100, Y: 150..wallTopY)
        // Per H 5103C Vertical Wall: no separate overhanging coping slab — stone courses terminate flush at top
        addCoursedStoneWallMm(group, {
          lenMm: len,
          yBotMm: footH,
          yTopMm: wallTopY,
          zBackMm: -100,
          zFrontMm: 100,
          courseTargetMm: 120,
          jointMm: 10,
          bevelFront: true,
          bevelBack: false,
          mortarRecessFrontMm: 12,
          mortarRecessBackMm: 0,
          name: 'stone_dwarf_wall',
          label: 'Stone Dwarf Wall (H 5103C)',
          dimsMm: `${len} × 200 × ${wallH} mm`,
          materialName: 'Dressed Stone Units (G.S. Clause 24.192)',
        });

        // Front footway (+Z, Z: +100..+1000): Real 3D H 5114C paving blocks + 25 mm bedding + notched sub-base
        addPavingBlockFootwayMm(group, {
          xMinMm: -len / 2,
          xMaxMm: len / 2,
          zMinMm: 100,
          zMaxMm: 1000,
          topYMm: fglY,
          thicknessMm: 60,
          borderEdges: ['zMin'],
          name: 'adjacent_paving_footway',
          label: 'Adjacent Paving Unit Footway (60 mm, H 5114C)',
          dimsMm: `${len} × 900 × 60 mm`,
        });
        createBoxMm(group, len, 25, 900, lm.sandBed, {
          y: mm(fglY - 60 - 12.5),
          z: mm(550),
          label: '25 mm Sand-Cement Bedding (85% / 15%)',
          dimsMm: `${len} × 900 × 25 mm`,
          materialName: 'Dry Sand-Cement Mix',
        });
        // Granular sub-base cleanly notched around front footing toe (Z: +100..+175 rests at Y=150; +175..+1000 rests at Y=0)
        createExtrudedZYProfileMm(
          group,
          [
            [100, footH],
            [175, footH],
            [175, 0],
            [1000, 0],
            [1000, fglY - 85],
            [100, fglY - 85],
          ],
          len,
          lm.subBase,
          {
            name: 'footway_sub_base',
            label: 'Granular Sub-Base beneath Footway',
            dimsMm: `${len} × 900 × ${fglY - 85} mm`,
            materialName: 'Granular Sub-Base (Type 1)',
          }
        );

        // Back soil & CDG behind wall (-Z, Z: -1200..-100) — cleanly notched around footing heel, ZERO clash, ZERO floating!
        createExtrudedZYProfileMm(
          group,
          [
            [-1200, 0],
            [-175, 0],
            [-175, footH],
            [-100, footH],
            [-100, fglY],
            [-1200, fglY],
          ],
          len,
          lm.cdg,
          {
            name: 'back_cdg',
            label: 'Compacted CDG (Notched around Footing)',
            dimsMm: `${len} × 1100 × ${fglY} mm`,
            materialName: 'Compacted CDG',
          }
        );
        const mulchTopY = wallTopY - 100;
        const mulchBotY = mulchTopY - 50;
        const soilH = Math.max(120, mulchBotY - fglY);
        createBoxMm(group, len, soilH, 1100, lm.soil, {
          y: mm(fglY + soilH / 2),
          z: mm(-650),
          label: 'Soil Mix',
          dimsMm: `${len} × 1100 × ${soilH} mm`,
          materialName: 'Soil Mix',
        });
        createBoxMm(group, len, 50, 1100, lm.mulch, {
          y: mm(mulchBotY + 25),
          z: mm(-650),
          label: '50 mm Mulch Layer',
          dimsMm: `${len} × 1100 × 50 mm`,
          materialName: '50 mm Organic Mulch',
        });
        return {
          group,
          summary: `H 5103C Vertical Stone Wall · 200 wide · ${expH} mm exposed (Real Stone & Paver Units)`,
          dimensionsMm: { length: len, width: 2200, height: wallTopY },
        };
      }

      // Sloping Stone Wall (725 mm horizontal projection, sloped face & K1 kerb facing +Z toward viewer)
      // Concrete backing extends cleanly under the lowest stone course (Z: 0..725 at Y: 0..180) so nothing floats
      createExtrudedZYProfileMm(
        group,
        [
          [0, 0],
          [725, 0],
          [725, 180],
          [625, 180],
          [100, 575],
          [0, 575],
        ],
        len,
        mats.concreteExposed,
        {
          name: 'sloping_concrete_backing',
          label: 'Grade 30/20 Concrete Sloping Backing',
          dimsMm: `${len} × 725 × 575 mm`,
          materialName: 'Grade 30/20 Concrete',
        }
      );

      // Real 3D battered stone facing units (100 mm horizontal thickness, 4 staggered courses)
      addSlopingStoneFacingMm(group, {
        lenMm: len,
        yBotMm: 180,
        yTopMm: 575,
        zBackBotMm: 625,
        zBackTopMm: 100,
        thicknessZMm: 100,
        courseCount: 4,
        jointMm: 10,
        name: 'sloping_stone_facing',
        label: 'Sloped Stone Facing Units (100 mm, H 5103C)',
        materialName: 'Dressed Natural Stone Units (G.S. Clause 24.192)',
      });

      // Real 3D stone coping crest units along top of sloping wall
      addStoneCopingUnitsMm(group, {
        lenMm: len,
        yBotMm: 575,
        heightMm: 55,
        zBackMm: -10,
        zFrontMm: 205,
        frontChamferMm: 8,
        topChamferMm: 6,
        unitTargetMm: 420,
        name: 'sloping_stone_coping',
        label: 'Dressed Stone Coping Units (H 5103C)',
        materialName: 'Dressed Natural Stone Coping',
      });

      // H 1118A Type K1 Kerb along carriageway toe (Z: +725..+850, facing +Z, bottom cleanly at Y = 0)
      addK1KerbRow(group, len, 725, 130, lm.kerbConc, '+Z');

      // Back soil & CDG bed behind vertical concrete back face (Z: -1000..0, grounded at Y = 0)
      createBoxMm(group, len, 175, 1000, lm.cdg, {
        y: mm(87.5),
        z: mm(-500),
        label: '175 mm Compacted CDG',
        dimsMm: `${len} × 1000 × 175 mm`,
        materialName: 'Compacted CDG',
      });
      createBoxMm(group, len, 330, 1000, lm.soil, {
        y: mm(175 + 165),
        z: mm(-500),
        label: 'Soil Mix (330 mm bed)',
        dimsMm: `${len} × 1000 × 330 mm`,
        materialName: 'Soil Mix',
      });
      createBoxMm(group, len, 50, 1000, lm.mulch, {
        y: mm(505 + 25),
        z: mm(-500),
        label: '50 mm Mulch',
        dimsMm: `${len} × 1000 × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      return {
        group,
        summary: `H 5103C Sloping Stone Wall · 725 mm batter · Real Coursed Stone Units`,
        dimensionsMm: { length: len, width: 1850, height: 630 },
      };
    },
  },

  // =========================================================================
  // 4. H 5104B — Dwarf Walls - Reinforced Concrete
  // =========================================================================
  {
    id: 'h5104b',
    drawingNo: 'H 5104B',
    title: 'Dwarf Wall — Reinforced Concrete',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5104b.pdf`,
    description:
      'Grade 30/20 reinforced concrete dwarf wall (Vertical 700 mm footing or Sloping 20°–30° batter on 1000 mm footing) with 25×25 chamfer and T12 @ 200 c/c reinforcement.',
    specs: {
      steel: 'T12 @ 200 c/c (40 mm concrete cover)',
      concrete: 'Grade 30/20 Concrete · 300 mm thick footing · 25×25 top chamfer',
      finish: 'Finish as specified · Adjust Concrete slider to inspect T12 rebar',
      notes: 'H 5104B: Stem top 250 mm wide, max exposed height 500 mm, embedment 100–300 mm.',
    },
    params: [
      {
        key: 'variant',
        label: 'Wall Profile',
        type: 'select',
        default: 'vertical',
        options: [
          { value: 'vertical', label: 'Vertical RC Wall (700 mm footing)' },
          { value: 'sloping', label: 'Sloping RC Wall (25° batter, 1000 mm footing)' },
        ],
      },
      {
        key: 'lengthMm',
        label: 'Wall Length',
        type: 'range',
        min: 1500,
        max: 4500,
        step: 500,
        default: 2400,
        unit: 'mm',
      },
      {
        key: 'heightMm',
        label: 'Exposed Height',
        type: 'range',
        min: 300,
        max: 500,
        step: 50,
        default: 500,
        unit: 'mm',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const len = Number(params.lengthMm) || 2400;
      const expH = Number(params.heightMm) || 500;
      const bury = 200;
      const footH = 300;
      const fglY = footH + bury; // 500 mm
      const stemH = expH + bury;
      const wallTopY = footH + stemH;
      const isSlope = params.variant === 'sloping';
      const footW = isSlope ? 1000 : 700;
      const halfFootW = footW / 2;
      const tan25 = Math.tan((25 * Math.PI) / 180);
      // H 5104B CAD profile: 25×25 front top chamfer + 25×125 back top taper down to mulch top
      const backTaperH = Math.min(125, Math.max(60, expH - 120));
      const mulchTopY = wallTopY - backTaperH;

      // Build RC profile directly in world (Z, Y): +Z = front footway, -Z = back planter soil
      let wallPts;
      let stemBackZ;
      let frontFaceZAt;

      if (!isSlope) {
        // Vertical RC Wall (H 5104B CAD): footing Z in [-350, +350], 50 mm front toe,
        // 250 mm stem Z in [+50, +300], 400 mm rear heel [-350..+50],
        // 25×25 front top chamfer & 25×125 back top taper to mulch.
        stemBackZ = 50;
        frontFaceZAt = () => 300;
        wallPts = [
          [-350, 0],
          [350, 0],
          [350, footH],
          [300, footH],
          [300, wallTopY - 25],
          [275, wallTopY],
          [75, wallTopY],
          [50, mulchTopY],
          [50, footH],
          [-350, footH],
        ];
      } else {
        // Sloping RC Wall (H 5104B CAD): footing Z in [-500, +500], stem back face Z = -450,
        // 250 mm top [-450..-200] (200 mm flat), 25×25 front chamfer, 25×125 back taper to mulch,
        // 25° front batter toward +Z footway.
        stemBackZ = -450;
        frontFaceZAt = (y) => -200 + (wallTopY - 25 - y) * tan25;
        const zToe = Math.min(450, frontFaceZAt(footH));
        wallPts = [
          [-500, 0],
          [500, 0],
          [500, footH],
          [zToe, footH],
          [-200, wallTopY - 25],
          [-225, wallTopY],
          [-425, wallTopY],
          [-450, mulchTopY],
          [-450, footH],
          [-500, footH],
        ];
      }

      createExtrudedZYProfileMm(group, wallPts, len, mats.concreteExposed, {
        name: 'rc_dwarf_wall',
        label: `RC Dwarf Wall (${isSlope ? 'Sloping 25°' : 'Vertical'}, H 5104B)`,
        dimsMm: `${len} × ${footW} × ${wallTopY} mm`,
        materialName: 'Grade 30/20 Concrete',
      });

      // T12 @ 200 c/c reinforcement cage (40 mm cover)
      const bars = Math.max(2, Math.floor((len - 120) / 200));
      const backBarZ = stemBackZ + 46;
      const frontTopBarZ = isSlope ? -246 : 254;
      for (let i = 0; i <= bars; i++) {
        const x = -len / 2 + 60 + (i / bars) * (len - 120);
        // Bottom & top footing bars along Z
        for (const fy of [46, footH - 46]) {
          createBoxMm(group, 12, 12, footW - 100, lm.rebar, {
            x: mm(x),
            y: mm(fy),
            z: 0,
            label: 'T12 @ 200 c/c Footing Bar',
            dimsMm: `Ø12 × ${footW - 100} mm`,
            materialName: 'High-Yield Steel (T12)',
          });
        }
        // Vertical back stem starter bar (follows 25×125 back top taper to keep 40 mm cover)
        const vBarLowLen = mulchTopY - 46;
        createCylMm(group, 6, 6, vBarLowLen, lm.rebar, {
          x: mm(x),
          y: mm(46 + vBarLowLen / 2),
          z: mm(backBarZ),
          label: 'T12 @ 200 c/c Vertical Starter Bar',
          dimsMm: `Ø12 × ${Math.round(vBarLowLen)} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
        const bTopY = wallTopY - 56;
        const bdY = bTopY - mulchTopY;
        const bdZ = 25 * (bdY / backTaperH);
        const bTopLen = Math.hypot(bdY, bdZ);
        createCylMm(group, 6, 6, bTopLen, lm.rebar, {
          x: mm(x),
          y: mm((mulchTopY + bTopY) / 2),
          z: mm(backBarZ + bdZ / 2),
          rx: Math.atan2(bdZ, bdY),
          label: 'T12 @ 200 c/c Back Taper Bend',
          dimsMm: `Ø12 × ${Math.round(bTopLen)} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
        // Front stem bar (vertical or sloped 25° parallel to batter)
        if (!isSlope) {
          const vFrontLen = wallTopY - 98;
          createCylMm(group, 6, 6, vFrontLen, lm.rebar, {
            x: mm(x),
            y: mm(46 + vFrontLen / 2),
            z: mm(frontTopBarZ),
            label: 'T12 @ 200 c/c Front Vertical Bar',
            dimsMm: `Ø12 × ${vFrontLen} mm`,
            materialName: 'High-Yield Steel (T12)',
          });
        } else {
          const yBot = footH - 20;
          const yTop = wallTopY - 60;
          const zBot = frontFaceZAt(yBot) - 48;
          const zTop = frontFaceZAt(yTop) - 48;
          const dY = yTop - yBot;
          const dZ = zTop - zBot;
          const sLen = Math.hypot(dY, dZ);
          createCylMm(group, 6, 6, sLen, lm.rebar, {
            x: mm(x),
            y: mm((yBot + yTop) / 2),
            z: mm((zBot + zTop) / 2),
            rx: Math.atan2(dZ, dY),
            label: 'T12 @ 200 c/c Sloped Front Bar',
            dimsMm: `Ø12 × ${Math.round(sLen)} mm`,
            materialName: 'High-Yield Steel (T12)',
          });
        }
      }
      // Horizontal distribution bars
      for (const hy of [58, footH - 58, footH + stemH * 0.42, wallTopY - 70]) {
        const hz = hy > mulchTopY ? backBarZ + 25 + 12 : backBarZ + 12;
        createCylMm(group, 6, 6, len - 100, lm.rebar, {
          x: 0,
          y: mm(hy),
          z: mm(hz),
          rz: Math.PI / 2,
          label: 'T12 @ 200 c/c Distribution Bar',
          dimsMm: `Ø12 × ${len - 100} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
      }

      // Front footway (+Z): Real 3D H 5114C paving blocks + 25 mm bedding + grounded sub-base (ZERO flying/clashing)
      const fwEndZ = halfFootW + 750;
      const zFgl = frontFaceZAt(fglY);
      const zBedTop = frontFaceZAt(fglY - 60);
      const zSubTop = frontFaceZAt(fglY - 85);
      const zStemBase = frontFaceZAt(footH);

      addPavingBlockFootwayMm(group, {
        xMinMm: -len / 2,
        xMaxMm: len / 2,
        zMinMm: zBedTop,
        zMaxMm: fwEndZ,
        topYMm: fglY,
        thicknessMm: 60,
        borderEdges: ['zMin'],
        name: 'adjacent_paving_footway',
        label: 'Adjacent Paving Unit Footway (60 mm, H 5114C)',
        dimsMm: `${len} × ${Math.round(fwEndZ - zBedTop)} × 60 mm`,
      });
      if (isSlope && zBedTop - zFgl > 2) {
        // Neat mortar infill fillet closing the 25° wedge against the battered stem face (ZERO overlap with concrete)
        createExtrudedZYProfileMm(
          group,
          [
            [zFgl, fglY],
            [zBedTop, fglY],
            [zBedTop, fglY - 60],
          ],
          len,
          mats.mortarBed,
          {
            name: 'paving_edge_mortar_fillet',
            label: '1:3 Cement Mortar Edge Infill',
            dimsMm: `${len} × ${Math.round(zBedTop - zFgl)} × 60 mm`,
            materialName: '1:3 Cement Mortar',
          }
        );
      }
      createExtrudedZYProfileMm(
        group,
        [
          [zSubTop, fglY - 85],
          [fwEndZ, fglY - 85],
          [fwEndZ, fglY - 60],
          [zBedTop, fglY - 60],
        ],
        len,
        lm.sandBed,
        {
          name: 'front_sand_bedding',
          label: '25 mm Sand-Cement Bedding (85% / 15%)',
          dimsMm: `${len} × ${Math.round(fwEndZ - zSubTop)} × 25 mm`,
          materialName: 'Dry Sand-Cement Mix',
        }
      );
      const subBasePts = [
        [zStemBase, footH],
        [halfFootW, footH],
        [halfFootW, 0],
        [fwEndZ, 0],
        [fwEndZ, fglY - 85],
        [zSubTop, fglY - 85],
      ];
      createExtrudedZYProfileMm(group, subBasePts, len, lm.subBase, {
        name: 'front_sub_base',
        label: 'Granular Sub-Base & Formation Fill',
        dimsMm: `${len} × ${Math.round(fwEndZ - zStemBase)} × ${fglY - 85} mm`,
        materialName: 'Granular Sub-Base (Type 1)',
      });

      // Back planter soil & CDG (-Z, flush against stemBackZ, notched cleanly around footing heel, grounded to Y = 0!)
      const backSoilEndZ = -halfFootW - 850;
      const backSoilW = stemBackZ - backSoilEndZ;
      createExtrudedZYProfileMm(
        group,
        [
          [backSoilEndZ, 0],
          [-halfFootW, 0],
          [-halfFootW, footH],
          [stemBackZ, footH],
          [stemBackZ, fglY],
          [backSoilEndZ, fglY],
        ],
        len,
        lm.cdg,
        {
          name: 'back_cdg',
          label: 'Compacted CDG Backfill (Notched over Footing Heel)',
          dimsMm: `${len} × ${backSoilW} × ${fglY} mm`,
          materialName: 'Compacted CDG',
        }
      );
      const mulchBotY = mulchTopY - 50;
      const soilH = Math.max(120, mulchBotY - fglY);
      createBoxMm(group, len, soilH, backSoilW, lm.soil, {
        y: mm(fglY + soilH / 2),
        z: mm((backSoilEndZ + stemBackZ) / 2),
        label: 'Planter Soil Mix',
        dimsMm: `${len} × ${backSoilW} × ${soilH} mm`,
        materialName: 'Soil Mix',
      });
      createBoxMm(group, len, 50, backSoilW, lm.mulch, {
        y: mm(mulchBotY + 25),
        z: mm((backSoilEndZ + stemBackZ) / 2),
        label: '50 mm Mulch Layer',
        dimsMm: `${len} × ${backSoilW} × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      return {
        group,
        summary: `H 5104B ${isSlope ? 'Sloping 25°' : 'Vertical'} RC Wall · T12@200 c/c · ${footW}×300 footing`,
        dimensionsMm: { length: len, width: fwEndZ - backSoilEndZ, height: wallTopY },
      };
    },
  },

  // =========================================================================
  // 5. H 5125D / H 5126C / H 5136A — Special Paving Unit Footway Construction
  // =========================================================================
  {
    id: 'h5125d',
    drawingNo: 'H 5125D / H 5126C / H 5136A',
    title: 'Special Paving Unit Footway Construction',
    category: 'Roads',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5125d.pdf`,
    description:
      'Cutaway cross-sections for paving unit footways with vehicular over-run (H 5125D), shallow utility cover (H 5126C), and geogrid reinforcement (H 5136A).',
    specs: {
      steel: 'Geogrid ≥50 kN/m (H 5136A) or Unreinforced Concrete Slab (H 5126C)',
      concrete: 'Grade 20/20 kerb backing & 75 mm concrete slab (H 5126C)',
      finish: '60 mm H 5114C Herringbone Paving Units + 25 mm Sand-Cement Bed',
      notes: 'H 5125D: 100 mm bit. base + 225 mm sub-base · H 5126C: 75 mm Grade 20/20 slab · H 5136A: geogrid below bedding.',
    },
    params: [
      {
        key: 'variant',
        label: 'Construction Detail',
        type: 'select',
        default: 'h5125d',
        options: [
          { value: 'h5125d', label: 'Vehicular Over-Run (H 5125D)' },
          { value: 'h5126c', label: 'Shallow Utility Cover (H 5126C)' },
          { value: 'h5136a', label: 'Geogrid Reinforced (H 5136A)' },
        ],
      },
      {
        key: 'lengthMm',
        label: 'Section Length',
        type: 'range',
        min: 1800,
        max: 4000,
        step: 200,
        default: 2600,
        unit: 'mm',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const len = Number(params.lengthMm) || 2600;
      const fwW = 2000;
      const cwW = 900;
      const v = params.variant;
      const baseH = v === 'h5125d' ? 100 : v === 'h5126c' ? 75 : 0;
      const subH = v === 'h5126c' ? 0 : v === 'h5125d' ? 225 : 150;
      const bedH = 25;
      const paverH = 60;
      const structH = subH + baseH + bedH + paverH;
      // Ensure datum leaves clean clearance for K1 kerb (255 mm tall, 130 mm below road) + 100 mm foundation above Y = 0
      const datumLift = Math.max(0, 355 - structH);
      const subBotY = datumLift;
      const subTopY = subBotY + subH;
      const baseTopY = subTopY + baseH;
      const bedTopY = baseTopY + bedH;
      const topY = bedTopY + paverH;
      const roadTopY = topY - 125;
      const kerbBotY = roadTopY - 130;

      // Real 3D Concrete Paving Units (H 5114C 200×100×60 mm, 90° herringbone + kerb-edge stretcher row)
      addPavingBlockFootwayMm(group, {
        xMinMm: -len / 2,
        xMaxMm: len / 2,
        zMinMm: -fwW,
        zMaxMm: 0,
        topYMm: topY,
        thicknessMm: paverH,
        borderEdges: ['zMax'],
        name: 'footway_paving_blocks',
        label: '60 mm Concrete Paving Units (H 5114C)',
        dimsMm: `${len} × ${fwW} × 60 mm`,
      });
      // Sand-cement bedding (25 mm)
      createBoxMm(group, len, bedH, fwW, lm.sandBed, {
        y: mm(baseTopY + bedH / 2),
        z: mm(-fwW / 2),
        label: '25 mm Sand-Cement Bedding (85% / 15%)',
        dimsMm: `${len} × ${fwW} × 25 mm`,
        materialName: 'Dry Sand-Cement Mix',
      });

      // Shorten footway base & sub-base cleanly behind 150 mm concrete kerb backing so ZERO clash occurs
      const clearBaseW = fwW - 150;
      const clearBaseZ = -150 - clearBaseW / 2;
      if (v === 'h5125d') {
        createBoxMm(group, len, baseH, clearBaseW, lm.bitBase, {
          y: mm(subTopY + baseH / 2),
          z: mm(clearBaseZ),
          label: '100 mm Bituminous Road Base (H 5125D)',
          dimsMm: `${len} × ${clearBaseW} × 100 mm`,
          materialName: 'Bituminous Road Base',
        });
        createBoxMm(group, len, subH, clearBaseW, lm.subBase, {
          y: mm(subBotY + subH / 2),
          z: mm(clearBaseZ),
          label: '225 mm Granular Sub-Base (H 5125D)',
          dimsMm: `${len} × ${clearBaseW} × 225 mm`,
          materialName: 'Granular Sub-Base (Type 1)',
        });
      } else if (v === 'h5126c') {
        createBoxMm(group, len, baseH, clearBaseW, mats.concreteExposed, {
          y: mm(subTopY + baseH / 2),
          z: mm(clearBaseZ),
          label: '75 mm Grade 20/20 Concrete Slab (H 5126C)',
          dimsMm: `${len} × ${clearBaseW} × 75 mm`,
          materialName: 'Grade 20/20 Unreinforced Concrete',
        });
      } else {
        // H 5136A: Geogrid layer cleanly visible directly beneath sand-cement bedding
        const grid = new THREE.Mesh(
          new THREE.PlaneGeometry(mm(len + 60), mm(fwW + 40)),
          lm.geogrid
        );
        grid.rotation.x = -Math.PI / 2;
        grid.position.set(0, mm(subTopY + 1.5), mm(-fwW / 2));
        tagObject(
          grid,
          'Geogrid (≥50 kN/m, 25.4×25.4 mm max)',
          `${len} × ${fwW} mm`,
          'Polymer Geogrid (H 5136A)'
        );
        group.add(grid);
        createBoxMm(group, len, subH, clearBaseW, lm.subBase, {
          y: mm(subBotY + subH / 2),
          z: mm(clearBaseZ),
          label: '150 mm Granular Sub-Base (H 5136A)',
          dimsMm: `${len} × ${clearBaseW} × 150 mm`,
          materialName: 'Granular Sub-Base (Type 1)',
        });
      }

      // Compacted subgrade beneath footway layers down to Y = 0 (when datumLift > 0)
      if (subBotY > 0) {
        createBoxMm(group, len, subBotY, clearBaseW, lm.cdg, {
          y: mm(subBotY / 2),
          z: mm(clearBaseZ),
          label: 'Compacted Subgrade / Formation',
          dimsMm: `${len} × ${clearBaseW} × ${subBotY} mm`,
          materialName: 'Compacted Formation',
        });
      }

      // K1 kerb (Z: 0..125, Y: kerbBotY..topY) + monolithic Grade 20/20 concrete foundation & backing (ZERO overlap)
      addK1KerbRow(group, len, 0, roadTopY, lm.kerbConc, '+Z');
      createExtrudedZYProfileMm(
        group,
        [
          [-150, 0],
          [125, 0],
          [125, kerbBotY],
          [0, kerbBotY],
          [0, baseTopY],
          [-150, baseTopY],
        ],
        len,
        mats.mortarBed,
        {
          name: 'kerb_foundation_backing',
          label: 'Grade 20/20 Concrete Kerb Foundation & Backing',
          dimsMm: `${len} × 275 × ${baseTopY} mm`,
          materialName: 'Grade 20/20 Concrete',
        }
      );

      // Carriageway apron on front (+Z, Z: 125..125+cwW, grounded to Y = 0)
      const cwRoadBaseH = Math.min(100, Math.max(40, roadTopY - 120));
      const cwSubBaseH = Math.max(40, roadTopY - 40 - cwRoadBaseH);
      createBoxMm(group, len, 40, cwW, mats.asphalt, {
        y: mm(roadTopY - 20),
        z: mm(125 + cwW / 2),
        label: 'Carriageway Wearing Course',
        dimsMm: `${len} × ${cwW} × 40 mm`,
        materialName: 'Bituminous Wearing Course',
      });
      createBoxMm(group, len, cwRoadBaseH, cwW, lm.bitBase, {
        y: mm(roadTopY - 40 - cwRoadBaseH / 2),
        z: mm(125 + cwW / 2),
        label: `Carriageway Bituminous Road-Base (${cwRoadBaseH} mm)`,
        dimsMm: `${len} × ${cwW} × ${cwRoadBaseH} mm`,
        materialName: 'Bituminous Road-Base',
      });
      createBoxMm(group, len, cwSubBaseH, cwW, lm.subBase, {
        y: mm(cwSubBaseH / 2),
        z: mm(125 + cwW / 2),
        label: `Carriageway Granular Sub-Base (${cwSubBaseH} mm)`,
        dimsMm: `${len} × ${cwW} × ${cwSubBaseH} mm`,
        materialName: 'Granular Sub-Base (Type 1)',
      });

      const titleTag = v === 'h5125d' ? 'H 5125D Over-Run (60+25+100+225)' : v === 'h5126c' ? 'H 5126C Shallow Cover (60+25+75 slab)' : 'H 5136A Geogrid Reinforced';
      return {
        group,
        summary: titleTag,
        dimensionsMm: { length: len, width: fwW + cwW + 125, height: topY },
      };
    },
  },

  // =========================================================================
  // 6. H 5142 — Toe Wall Planter (Shotcreted Slope)
  // =========================================================================
  {
    id: 'h5142',
    drawingNo: 'H 5142',
    title: 'Toe Wall Planter (Shotcreted Slope)',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5142.pdf`,
    description:
      'Retaining toe wall planter (800–1000 mm height) fronting a ≤50° shotcreted slope with 100 mm stone facing, C283 mesh reinforcement, Ø50 weepholes, 300 mm filter drainage, and optional covered U-channel.',
    specs: {
      steel: 'C283 Mesh Reinforcement (50 mm cover)',
      concrete: 'Grade 30/20 on 75 mm Grade 7/20 blinding · 700×200 mm base',
      finish: '100 mm Stone Facing (1:3 mortar) · 25×25 Chamfered Stone Coping',
      notes: 'H 5142: Ø50 weepholes @ 1200 c/c (1:15 fall); 300 mm granular filter (20–25 mm) in geotextile.',
    },
    params: [
      {
        key: 'heightMm',
        label: 'Wall Height',
        type: 'range',
        min: 800,
        max: 1000,
        step: 50,
        default: 900,
        unit: 'mm',
      },
      {
        key: 'lengthMm',
        label: 'Length',
        type: 'range',
        min: 2000,
        max: 4800,
        step: 400,
        default: 2400,
        unit: 'mm',
      },
      {
        key: 'showChannel',
        label: 'Covered U-Channel',
        type: 'toggle',
        default: true,
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const wallH = Number(params.heightMm) || 900;
      const len = Number(params.lengthMm) || 2400;
      const blindH = 75;
      const baseH = 200;
      const fglY = blindH + baseH; // 275 mm
      const stemTopY = fglY + wallH;
      const cot50 = 1 / Math.tan((50 * Math.PI) / 180);

      // 75 mm Grade 7/20 blinding (Y: 0..75, Z: -380..+380)
      createBoxMm(group, len, blindH, 760, mats.mortarBed, {
        y: mm(blindH / 2),
        isFooting: true,
        label: '75 mm Grade 7/20 Blinding',
        dimsMm: `${len} × 760 × 75 mm`,
        materialName: 'Grade 7/20 Blinding Concrete',
      });
      // RC base slab (Y: 75..275, Z: -350..+350) & stem (Y: 275..stemTopY, Z: +30..+190)
      createBoxMm(group, len, baseH, 700, mats.concreteExposed, {
        y: mm(blindH + baseH / 2),
        isFooting: true,
        label: 'RC Base Slab (700 × 200 mm, Grade 30/20)',
        dimsMm: `${len} × 700 × 200 mm`,
        materialName: 'Grade 30/20 Concrete',
      });
      createBoxMm(group, len, wallH, 160, mats.concreteExposed, {
        y: mm(fglY + wallH / 2),
        z: mm(110),
        label: 'RC Planter Stem (H 5142)',
        dimsMm: `${len} × 160 × ${wallH} mm`,
        materialName: 'Grade 30/20 Concrete',
      });

      // Real 3D 100 mm Stone Facing units on front (+Z, Z: +190..+295, sitting cleanly on base slab at Y = 275)
      addCoursedStoneWallMm(group, {
        lenMm: len,
        yBotMm: fglY,
        yTopMm: stemTopY,
        zBackMm: 190,
        zFrontMm: 295,
        courseTargetMm: 125,
        jointMm: 10,
        bevelFront: true,
        bevelBack: false,
        mortarRecessFrontMm: 14,
        mortarRecessBackMm: 0,
        name: 'toe_wall_stone_facing',
        label: '100 mm Stone Facing Units (1:3 Mortar, H 5142)',
        dimsMm: `${len} × 105 × ${wallH} mm`,
        materialName: 'Dressed Stone Facing (G.S. Clause 24.192)',
      });

      // Real 3D Natural Granite Coping units with 25×25 mm front chamfer
      addStoneCopingUnitsMm(group, {
        lenMm: len,
        yBotMm: stemTopY,
        heightMm: 60,
        zBackMm: 15,
        zFrontMm: 320,
        frontChamferMm: 25,
        topChamferMm: 6,
        unitTargetMm: 460,
        name: 'toe_wall_coping',
        label: 'Natural Granite Coping Units (25×25 chamfer, H 5142)',
        materialName: 'Dressed Natural Granite Coping',
      });

      // C283 Mesh reinforcement inside stem (visible with Concrete slider)
      const bars = Math.max(2, Math.floor((len - 120) / 200));
      for (let i = 0; i <= bars; i++) {
        const x = -len / 2 + 60 + (i / bars) * (len - 120);
        createCylMm(group, 4, 4, wallH + 140, lm.rebar, {
          x: mm(x),
          y: mm(blindH + 90 + (wallH + 140) / 2),
          z: mm(110),
          label: 'C283 Mesh Reinforcement (50 mm cover)',
          dimsMm: `Ø8 × ${wallH + 140} mm`,
          materialName: 'C283 Mesh',
        });
      }

      // Ø50 weepholes @ 1200 c/c (1:15 fall) spanning cleanly through stem + rock-faced granite
      const holeCount = Math.max(1, Math.floor(len / 1200));
      for (let i = 0; i < holeCount; i++) {
        const x = (i - (holeCount - 1) / 2) * 1200;
        createCylMm(group, 25, 25, 295, mats.pvcDuct, {
          x: mm(x),
          y: mm(fglY + 90),
          z: mm(176),
          rx: Math.PI / 2 - 0.066,
          label: 'Ø50 Weephole @ 1200 c/c (1:15 fall)',
          dimsMm: 'Ø50 × 295 mm',
          materialName: 'UPVC Weephole Pipe',
        });
      }

      // Exact 50° shotcreted slope front face: starts at Z = -270 at Y = 275 (300 mm filter from stem back Z = +30)
      const zSlopeFront = (y) => -270 - (y - fglY) * cot50;
      const filterTopY = fglY + 320;
      const mulchTopY = stemTopY - 30;
      const mulchBotY = mulchTopY - 50;
      const slopeTopY = stemTopY + 520;
      const shotThkZ = 140;
      const slopeBackEndZ = zSlopeFront(slopeTopY) - shotThkZ;

      // Trapezoidal 300 mm granular filter — hugs stem (+30) & 50° slope cleanly, ZERO clash/flying
      createExtrudedZYProfileMm(
        group,
        [
          [zSlopeFront(fglY), fglY],
          [30, fglY],
          [30, filterTopY],
          [zSlopeFront(filterTopY), filterTopY],
        ],
        len,
        lm.granularFilter,
        {
          name: 'granular_filter',
          label: '300 mm Granular Filter (20–25 mm in Geotextile)',
          dimsMm: `${len} × 300+ × 320 mm`,
          materialName: 'Granular Filter in Geotextile',
        }
      );

      // Trapezoidal planter soil mix — sits cleanly on filter & hugs 50° slope, ZERO clash/flying
      createExtrudedZYProfileMm(
        group,
        [
          [zSlopeFront(filterTopY), filterTopY],
          [30, filterTopY],
          [30, mulchBotY],
          [zSlopeFront(mulchBotY), mulchBotY],
        ],
        len,
        lm.soil,
        {
          name: 'planter_soil_mix',
          label: 'Planter Soil Mix (≥600 mm wide)',
          dimsMm: `${len} × ${Math.round(30 - zSlopeFront(mulchBotY))} × ${mulchBotY - filterTopY} mm`,
          materialName: 'Soil Mix',
        }
      );

      // Trapezoidal 50 mm bark mulch layer cleanly beneath coping top
      createExtrudedZYProfileMm(
        group,
        [
          [zSlopeFront(mulchBotY), mulchBotY],
          [30, mulchBotY],
          [30, mulchTopY],
          [zSlopeFront(mulchTopY), mulchTopY],
        ],
        len,
        lm.mulch,
        {
          name: 'planter_mulch',
          label: '50 mm Organic Bark Mulch',
          dimsMm: `${len} × ${Math.round(30 - zSlopeFront(mulchTopY))} × 50 mm`,
          materialName: '50 mm Organic Mulch',
        }
      );

      // 50° Existing Shotcreted Slope slab (140 mm horizontal thickness) resting cleanly on base heel & slope earth
      createExtrudedZYProfileMm(
        group,
        [
          [zSlopeFront(fglY) - shotThkZ, fglY],
          [zSlopeFront(fglY), fglY],
          [zSlopeFront(slopeTopY), slopeTopY],
          [slopeBackEndZ, slopeTopY],
        ],
        len,
        lm.shotcrete,
        {
          name: 'shotcreted_slope',
          label: 'Existing Shotcreted Slope (≤50°)',
          dimsMm: `${len} × 140 mm shotcrete`,
          materialName: 'Shotcrete',
        }
      );

      // Existing compacted slope earth supporting shotcrete down to Y = 0 (notched cleanly behind base slab & blinding)
      createExtrudedZYProfileMm(
        group,
        [
          [slopeBackEndZ, 0],
          [-380, 0],
          [-380, blindH],
          [-350, blindH],
          [-350, fglY],
          [zSlopeFront(fglY) - shotThkZ, fglY],
          [slopeBackEndZ, slopeTopY],
        ],
        len,
        lm.cdg,
        {
          name: 'existing_slope_earth',
          label: 'Existing Slope Soil / CDG Backing',
          dimsMm: `${len} mm long`,
          materialName: 'Compacted CDG Slope Subgrade',
        }
      );

      // Front covered U-channel (grounded on blinding, ZERO clash with base slab) & real 3D paving block footway
      let fwStartZ = 350;
      if (params.showChannel) {
        // U-channel sits flush against base slab front (Z: +350..+610), top flush with FGL (Y: 75..275)
        createBoxMm(group, len, baseH, 260, mats.concreteExposed, {
          y: mm(blindH + baseH / 2),
          z: mm(480),
          label: 'Covered U-Channel (where specified)',
          dimsMm: `${len} × 260 × ${baseH} mm`,
          materialName: 'Precast Concrete U-Channel',
        });
        createBoxMm(group, len, blindH, 230, mats.mortarBed, {
          y: mm(blindH / 2),
          z: mm(495),
          isFooting: true,
          label: '75 mm Channel Concrete Bedding',
          dimsMm: `${len} × 230 × 75 mm`,
          materialName: 'Grade 7/20 Blinding Concrete',
        });
        fwStartZ = 610;
      }

      const fwEndZ = fwStartZ + 700;
      addPavingBlockFootwayMm(group, {
        xMinMm: -len / 2,
        xMaxMm: len / 2,
        zMinMm: fwStartZ,
        zMaxMm: fwEndZ,
        topYMm: fglY,
        thicknessMm: 60,
        borderEdges: ['zMin'],
        name: 'front_paving_footway',
        label: 'Paving Unit Footway (60 mm, H 5114C)',
        dimsMm: `${len} × 700 × 60 mm`,
      });
      createBoxMm(group, len, 25, 700, lm.sandBed, {
        y: mm(fglY - 60 - 12.5),
        z: mm((fwStartZ + fwEndZ) / 2),
        label: '25 mm Sand-Cement Bedding',
        dimsMm: `${len} × 700 × 25 mm`,
        materialName: 'Dry Sand-Cement Mix',
      });
      const frontSubPts = params.showChannel
        ? [
            [fwStartZ, 0],
            [fwEndZ, 0],
            [fwEndZ, fglY - 85],
            [fwStartZ, fglY - 85],
          ]
        : [
            [350, blindH],
            [380, blindH],
            [380, 0],
            [fwEndZ, 0],
            [fwEndZ, fglY - 85],
            [350, fglY - 85],
          ];
      createExtrudedZYProfileMm(group, frontSubPts, len, lm.subBase, {
        name: 'front_footway_sub_base',
        label: 'Granular Sub-Base beneath Footway',
        dimsMm: `${len} × 700 × ${fglY - 85} mm`,
        materialName: 'Granular Sub-Base (Type 1)',
      });

      return {
        group,
        summary: `H 5142 Toe Wall Planter · ${wallH} mm high · Real Stone & Paver Units`,
        dimensionsMm: { length: len, width: Math.round(fwEndZ - slopeBackEndZ), height: slopeTopY },
      };
    },
  },

  // =========================================================================
  // 7. H 5144A / H 5145A — Tree Pit Planter & Tree Guard
  // =========================================================================
  {
    id: 'h5144a',
    drawingNo: 'H 5144A / H 5145A',
    title: 'Tree Pit Planter & Tree Guard',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5144a.pdf`,
    description:
      '3000×2000 mm internal roadside tree pit embedded in a paving-unit footpath (min. 1330 mm kerb-to-CL), with 75×50×5 GMS angle edging, 205 mm concrete frame footing, and bolted Ø500×1200 tree guard.',
    specs: {
      steel: '75×50×5 GMS Angle Frame · Tree Guard: 4×Ø15 rods, 60×5 flat, 40×40×4 stakes',
      concrete: 'Grade 20/20 in-situ mass concrete frame footing (205 mm wide)',
      finish: 'H 5114C Block Paver Footway + 200×100×60 Border + 50 mm Mulch',
      notes: 'H 5144A / H 5145A: Root barrier 600 mm deep only where utilities lie within 1000 mm of pit edge.',
    },
    params: [
      {
        key: 'showGuard',
        label: 'Include Tree Guard (Ø500×1200)',
        type: 'toggle',
        default: true,
      },
      {
        key: 'showTree',
        label: 'Show Indicative Trunk',
        type: 'toggle',
        default: true,
      },
      {
        key: 'showRootBarrier',
        label: 'Root Barrier (600 mm deep)',
        type: 'toggle',
        default: false,
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const pitL = 3000;
      const pitW = 2000;
      const footW = 205;
      const apronL = 4400;
      const frontMargin = 330; // min. 1330 from kerb to pit CL -> pit half width 1000 + 330 front margin
      const backMargin = 700;
      const kerbZ = pitW / 2 + frontMargin; // +1330 mm (front kerb at +Z)
      const fglY = 300; // ground level top above footing depth

      // Surrounding real 3D paving-unit footpath (4 strips leaving exact 3000×2000 opening + 200×100 border around pit)
      const paveH = 60;
      const bedH = 25;
      const angLeg = 5; // exact 5 mm thickness of 75×50×5 tk. GMS angle (H 5145A Detail X)
      const halfApronL = apronL / 2;
      const halfPitL = pitL / 2;
      const halfPitW = pitW / 2;

      addPavingBlockFootwayMm(group, {
        xMinMm: -halfApronL,
        xMaxMm: halfApronL,
        zMinMm: -halfPitW - backMargin,
        zMaxMm: -halfPitW - angLeg,
        topYMm: fglY,
        thicknessMm: paveH,
        borderEdges: ['zMax'],
        includeJointSand: false,
        name: 'tree_pit_back_paving',
        label: 'Paving Unit Footway (60 mm, H 5114C)',
        dimsMm: `${apronL} × ${backMargin - angLeg} × 60 mm`,
      });
      addPavingBlockFootwayMm(group, {
        xMinMm: -halfApronL,
        xMaxMm: halfApronL,
        zMinMm: halfPitW + angLeg,
        zMaxMm: halfPitW + frontMargin,
        topYMm: fglY,
        thicknessMm: paveH,
        borderEdges: ['zMin'],
        includeJointSand: false,
        name: 'tree_pit_front_paving',
        label: 'Paving Unit Strip — Kerb Side (60 mm, H 5114C)',
        dimsMm: `${apronL} × ${frontMargin - angLeg} × 60 mm`,
      });
      const sideL = (apronL - pitL) / 2;
      for (const side of [-1, 1]) {
        const sx0 = side === -1 ? -halfApronL : halfPitL + angLeg;
        const sx1 = side === -1 ? -halfPitL - angLeg : halfApronL;
        addPavingBlockFootwayMm(group, {
          xMinMm: sx0,
          xMaxMm: sx1,
          zMinMm: -halfPitW - angLeg,
          zMaxMm: halfPitW + angLeg,
          topYMm: fglY,
          thicknessMm: paveH,
          borderEdges: [side === -1 ? 'xMax' : 'xMin'],
          includeJointSand: false,
          name: `tree_pit_side_paving_${side > 0 ? 'r' : 'l'}`,
          label: 'Paving Unit Footway (60 mm, H 5114C)',
          dimsMm: `${sideL - angLeg} × ${pitW + angLeg * 2} × 60 mm`,
        });
      }

      // Grounded K1 Kerb along road edge (+Z) + 45 mm concrete kerb bed down to Y = 0
      addK1KerbRow(group, apronL, kerbZ, fglY - 125, lm.kerbConc, '+Z');
      createBoxMm(group, apronL, 45, 125, mats.mortarBed, {
        y: mm(22.5),
        z: mm(kerbZ + 62.5),
        isFooting: true,
        label: 'Grade 20/20 Concrete Kerb Bedding',
        dimsMm: `${apronL} × 125 × 45 mm`,
        materialName: 'Grade 20/20 Concrete',
      });

      // 4 sides of grounded in-situ Grade 20/20 mass concrete frame footing (205 mm wide, Y: 0..240)
      const footH = fglY - paveH; // 240 mm -> bottom sits flush on Y = 0
      const footOuterX = halfPitL + angLeg + footW;
      const footOuterZ = halfPitW + angLeg + footW;
      const frameSides = [
        { x: 0, z: -halfPitW - angLeg - footW / 2, l: pitL + (angLeg + footW) * 2, w: footW },
        { x: 0, z: halfPitW + angLeg + footW / 2, l: pitL + (angLeg + footW) * 2, w: footW },
        { x: -halfPitL - angLeg - footW / 2, z: 0, l: footW, w: pitW + angLeg * 2 },
        { x: halfPitL + angLeg + footW / 2, z: 0, l: footW, w: pitW + angLeg * 2 },
      ];
      for (const s of frameSides) {
        createBoxMm(group, s.l, footH, s.w, mats.concreteExposed, {
          x: mm(s.x),
          z: mm(s.z),
          y: mm(footH / 2),
          isFooting: true,
          label: 'In-Situ Mass Concrete Frame Footing (205 mm)',
          dimsMm: `${s.l} × ${s.w} × ${footH} mm`,
          materialName: 'Grade 20/20 Concrete (H 5145A)',
        });
      }

      // Sand-cement bedding + granular sub-base strictly outside concrete frame footing (ZERO floating, ZERO clash)
      const addOuterBedAndSub = (x0, x1, z0, z1) => {
        const wX = x1 - x0;
        const wZ = z1 - z0;
        if (wX < 5 || wZ < 5) return;
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        createBoxMm(group, wX, bedH, wZ, lm.sandBed, {
          x: mm(cx),
          z: mm(cz),
          y: mm(footH - bedH / 2),
          label: '25 mm Sand-Cement Bedding',
          dimsMm: `${Math.round(wX)} × ${Math.round(wZ)} × 25 mm`,
          materialName: 'Dry Sand-Cement Mix',
        });
        createBoxMm(group, wX, footH - bedH, wZ, lm.subBase, {
          x: mm(cx),
          z: mm(cz),
          y: mm((footH - bedH) / 2),
          label: 'Granular Sub-Base beneath Footway',
          dimsMm: `${Math.round(wX)} × ${Math.round(wZ)} × ${footH - bedH} mm`,
          materialName: 'Granular Sub-Base (Type 1)',
        });
      };
      addOuterBedAndSub(-halfApronL, halfApronL, -halfPitW - backMargin, -footOuterZ);
      addOuterBedAndSub(-halfApronL, halfApronL, footOuterZ, kerbZ);
      addOuterBedAndSub(-halfApronL, -footOuterX, -footOuterZ, footOuterZ);
      addOuterBedAndSub(footOuterX, halfApronL, -footOuterZ, footOuterZ);

      // GMS 75×50×5 angle frame per H 5145A Detail 'X' (RIGHT-SIDE-UP L: 75 mm vertical leg flush with paver top
      // fglY-75..fglY; 50 mm horizontal leg embedded BELOW the 60 mm paver at fglY-75..fglY-70 with M8 bolts @ 300 c/c!)
      const angSides = [
        { x: 0, z: -halfPitW - 2.5, l: pitL + 10, w: 5, fx: 0, fz: -halfPitW - 25, fl: pitL + 100, fw: 50, boltAxis: 'x', boltLen: pitL, boltZ: -halfPitW - 28 },
        { x: 0, z: halfPitW + 2.5, l: pitL + 10, w: 5, fx: 0, fz: halfPitW + 25, fl: pitL + 100, fw: 50, boltAxis: 'x', boltLen: pitL, boltZ: halfPitW + 28 },
        { x: -halfPitL - 2.5, z: 0, l: 5, w: pitW, fx: -halfPitL - 25, fz: 0, fl: 50, fw: pitW, boltAxis: 'z', boltLen: pitW, boltX: -halfPitL - 28 },
        { x: halfPitL + 2.5, z: 0, l: 5, w: pitW, fx: halfPitL + 25, fz: 0, fl: 50, fw: pitW, boltAxis: 'z', boltLen: pitW, boltX: halfPitL + 28 },
      ];
      for (const s of angSides) {
        createBoxMm(group, s.l, 75, s.w, lm.gmsAngle, {
          x: mm(s.x),
          z: mm(s.z),
          y: mm(fglY - 37.5),
          label: 'GMS Angle Vertical Leg (75×5 mm, H 5145A Detail X)',
          dimsMm: `${s.l} × ${s.w} × 75 mm`,
          materialName: '75×50×5 GMS Angle (Flush w/ Paving Level)',
        });
        createBoxMm(group, s.fl, 5, s.fw, lm.gmsAngle, {
          x: mm(s.fx),
          z: mm(s.fz),
          y: mm(fglY - 72.5),
          label: 'GMS Angle Horizontal Leg (50×5 mm, H 5145A Detail X)',
          dimsMm: `${s.fl} × ${s.fw} × 5 mm`,
          materialName: '75×50×5 GMS Angle (Embedded in Grade 20/20 Conc.)',
        });
        // M8 GMS fixing bolts @ 300 mm c/c anchored through horizontal leg into Grade 20/20 concrete
        const bCount = Math.max(2, Math.floor((s.boltLen - 150) / 300) + 1);
        for (let bi = 0; bi < bCount; bi++) {
          const t = bCount === 1 ? 0 : (bi / (bCount - 1) - 0.5) * (s.boltLen - 150);
          const bx = s.boltAxis === 'x' ? t : s.boltX;
          const bz = s.boltAxis === 'z' ? t : s.boltZ;
          createCylMm(group, 7.5, 7.5, 7, lm.gmsAngle, {
            x: mm(bx),
            z: mm(bz),
            y: mm(fglY - 66.5),
            label: 'M8 GMS Fixing Bolt & Nut (300 c/c, H 5145A Detail X)',
            dimsMm: 'M8 Hex Nut & Washer',
            materialName: 'Hot-Dip Galvanized Mild Steel',
          }, 6);
          createCylMm(group, 4, 4, 55, lm.gmsAngle, {
            x: mm(bx),
            z: mm(bz),
            y: mm(fglY - 100),
            isFooting: true,
            label: 'M8 GMS Anchor Bolt Shank (H 5145A Detail X)',
            dimsMm: 'Ø8 × 55 mm embedded',
            materialName: 'Hot-Dip Galvanized Mild Steel',
          }, 8);
        }
      }

      // Soil mix + 50 mm bark mulch inside 3000×2000 internal pit
      createBoxMm(group, pitL, 250, pitW, lm.soil, {
        y: mm(125),
        label: 'Soil Mix Backfill (3000×2000 internal)',
        dimsMm: `${pitL} × ${pitW} × 250 mm`,
        materialName: 'Soil Mix',
      });
      createBoxMm(group, pitL, 50, pitW, lm.mulch, {
        y: mm(275),
        label: '50 mm Mulch over Soil Mix',
        dimsMm: `${pitL} × ${pitW} × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      // Optional vertical root barrier (600 mm deep along back utility edge)
      if (params.showRootBarrier) {
        createBoxMm(group, pitL + 100, 600, 12, lm.rootBarrier, {
          y: mm(fglY - 300),
          z: mm(-pitW / 2 - 12),
          label: 'Vertical Root Barrier (600 mm deep)',
          dimsMm: `${pitL + 100} × 12 × 600 mm`,
          materialName: 'HDPE Root Barrier (H 5145A)',
        });
      }

      // Indicative tree trunk
      if (params.showTree) {
        createCylMm(group, 100, 120, 1850, lm.bark, {
          y: mm(fglY + 925),
          label: 'Tree Trunk (Indicative)',
          dimsMm: 'Ø200–240 × 1850 mm',
          materialName: 'Tree Trunk',
        });
      }

      // Bolted Tree Guard (Ø500 × 1200 mm above soil) — H 5144A Detail X & H 5145A Section A-A
      if (params.showGuard) {
        const gR = 250;
        const gH = 1200;
        for (const ry of [fglY + 450, fglY + gH - 30]) {
          const ringMat = lm.gmsAngle.clone();
          ringMat.side = THREE.DoubleSide;
          const ring = new THREE.Mesh(
            new THREE.CylinderGeometry(mm(gR), mm(gR), mm(60), 28, 1, true),
            ringMat
          );
          ring.position.set(0, mm(ry), 0);
          tagObject(ring, 'Tree Guard Flat Ring (60×5 mm)', `Ø500 × 60 × 5 mm`, 'M.S. Flat (Bolted in 2 halves)');
          group.add(ring);
        }
        // 4 nos. Ø15 m.s. rods bent to shape around Ø500
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + Math.PI / 4;
          const rx = Math.cos(a) * (gR - 8);
          const rz = Math.sin(a) * (gR - 8);
          createCylMm(group, 7.5, 7.5, gH + 100, lm.gmsAngle, {
            x: mm(rx),
            z: mm(rz),
            y: mm(fglY + (gH + 100) / 2),
            label: 'Ø15 m.s. Rod (4 nos.)',
            dimsMm: 'Ø15 × 1300 mm',
            materialName: 'Mild Steel Rod (H 5145A)',
          });
        }
        // 2 nos. 40×40×4 angle stakes driven into ground
        for (const sx of [-gR - 20, gR + 20]) {
          createBoxMm(group, 40, 1280, 40, lm.stakeSteel, {
            x: mm(sx),
            y: mm(fglY + 540),
            label: '40×40×4 Angle Iron Stake (2 nos.)',
            dimsMm: '40 × 40 × 1280 mm',
            materialName: 'M.S. Angle Iron Stake',
          });
        }
        // Ø25 rubber hose collar + rope ties near trunk
        const hose = new THREE.Mesh(
          new THREE.TorusGeometry(mm(130), mm(12.5), 10, 20),
          lm.rubberHose
        );
        hose.rotation.x = Math.PI / 2;
        hose.position.set(0, mm(fglY + 1050), 0);
        tagObject(hose, 'Ø25 Rubber Garden Hose Cushion', 'Ø25 mm', 'Rubber Hose');
        group.add(hose);
        for (const sx of [-1, 1]) {
          createCylMm(group, 2.5, 2.5, 130, lm.rope, {
            x: mm(sx * 195),
            y: mm(fglY + 1050),
            rz: Math.PI / 2,
            label: 'Ø5 Approved Rope Tie',
            dimsMm: 'Ø5 × 130 mm',
            materialName: 'Ø5 mm Rope',
          });
        }
      }

      return {
        group,
        summary: `H 5144A / H 5145A · 3000×2000 pit · min. 1330 kerb setback`,
        dimensionsMm: {
          length: apronL,
          width: kerbZ + 125 + pitW / 2 + backMargin,
          height: fglY + (params.showTree ? 1850 : 1200),
        },
      };
    },
  },

  // =========================================================================
  // 8. H 5146A — Kerb Planter
  // =========================================================================
  {
    id: 'h5146a',
    drawingNo: 'H 5146A',
    title: 'Kerb Planter',
    category: 'Landscaping & Paving',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S5_BASE}h5146a.pdf`,
    description:
      'Continuous roadside kerb planter (min. 2000 mm wide, 330 mm kerb-to-edge setback) framed by 75×50×5 GMS angles on in-situ concrete footing beside a paving-unit footpath.',
    specs: {
      steel: '75×50×5 GMS Angle Frame (refer to H 5145A Detail X)',
      concrete: 'Grade 20/20 in-situ mass concrete frame footing + road kerb',
      finish: '50 mm Bark Mulch over Soil Mix · H 5114C Paving Unit Footway',
      notes: 'H 5146A: Preferred over isolated tree pits along roadside planting zones.',
    },
    params: [
      {
        key: 'lengthMm',
        label: 'Planter Length',
        type: 'range',
        min: 3000,
        max: 6000,
        step: 500,
        default: 4000,
        unit: 'mm',
      },
      {
        key: 'widthMm',
        label: 'Planter Width (min 2000)',
        type: 'range',
        min: 2000,
        max: 3000,
        step: 200,
        default: 2000,
        unit: 'mm',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const len = Number(params.lengthMm) || 4000;
      const pw = Number(params.widthMm) || 2000;
      const frontStrip = 330;
      const backFw = 1400;
      const fglY = 300;
      const paveH = 60;

      // Soil mix + 50 mm mulch bed
      createBoxMm(group, len, 250, pw, lm.soil, {
        y: mm(125),
        label: 'Continuous Soil Mix Bed',
        dimsMm: `${len} × ${pw} × 250 mm`,
        materialName: 'Soil Mix (H 5146A)',
      });
      createBoxMm(group, len, 50, pw, lm.mulch, {
        y: mm(275),
        label: '50 mm Mulch Layer',
        dimsMm: `${len} × ${pw} × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      // Back real 3D paving-unit footpath (-Z) & front kerb strip (+Z) with border along GMS frames
      const angLeg = 5; // exact 5 mm thickness of 75×50×5 tk. GMS angle (H 5145A Detail X)
      const footW = 205;
      const footH = fglY - paveH; // 240 mm -> rests cleanly on Y = 0
      const bedH = 25;

      addPavingBlockFootwayMm(group, {
        xMinMm: -len / 2,
        xMaxMm: len / 2,
        zMinMm: -pw / 2 - backFw,
        zMaxMm: -pw / 2 - angLeg,
        topYMm: fglY,
        thicknessMm: paveH,
        borderEdges: ['zMax'],
        includeJointSand: false,
        name: 'kerb_planter_back_paving',
        label: 'Paving Unit Footway (60 mm, H 5114C)',
        dimsMm: `${len} × ${backFw - angLeg} × 60 mm`,
      });
      addPavingBlockFootwayMm(group, {
        xMinMm: -len / 2,
        xMaxMm: len / 2,
        zMinMm: pw / 2 + angLeg,
        zMaxMm: pw / 2 + frontStrip,
        topYMm: fglY,
        thicknessMm: paveH,
        borderEdges: ['zMin'],
        includeJointSand: false,
        name: 'kerb_planter_front_paving',
        label: '330 mm Kerb-Side Paving Strip (60 mm, H 5114C)',
        dimsMm: `${len} × ${frontStrip - angLeg} × 60 mm`,
      });

      // Grounded concrete footings + 75×50×5 GMS angle frames per H 5145A Detail 'X' (embedded bottom flange + M8 bolts @ 300 c/c)
      for (const side of [-1, 1]) {
        const edgeZ = side * (pw / 2 + angLeg + footW / 2);
        createBoxMm(group, len, footH, footW, mats.concreteExposed, {
          y: mm(footH / 2),
          z: mm(edgeZ),
          isFooting: true,
          label: 'In-Situ Mass Concrete Frame Footing (205 mm)',
          dimsMm: `${len} × 205 × ${footH} mm`,
          materialName: 'Grade 20/20 Concrete (H 5146A)',
        });
        createBoxMm(group, len, 75, 5, lm.gmsAngle, {
          y: mm(fglY - 37.5),
          z: mm(side * (pw / 2 + 2.5)),
          label: 'GMS Angle Vertical Leg (75×5 mm, H 5145A Detail X)',
          dimsMm: `${len} × 5 × 75 mm`,
          materialName: '75×50×5 GMS Angle (Flush w/ Paving Level)',
        });
        createBoxMm(group, len, 5, 50, lm.gmsAngle, {
          y: mm(fglY - 72.5),
          z: mm(side * (pw / 2 + 25)),
          label: 'GMS Angle Horizontal Leg (50×5 mm, H 5145A Detail X)',
          dimsMm: `${len} × 50 × 5 mm`,
          materialName: '75×50×5 GMS Angle (Embedded in Grade 20/20 Conc.)',
        });
        const bCount = Math.max(2, Math.floor((len - 150) / 300) + 1);
        for (let bi = 0; bi < bCount; bi++) {
          const bx = bCount === 1 ? 0 : (bi / (bCount - 1) - 0.5) * (len - 150);
          createCylMm(group, 7.5, 7.5, 7, lm.gmsAngle, {
            x: mm(bx),
            y: mm(fglY - 66.5),
            z: mm(side * (pw / 2 + 28)),
            label: 'M8 GMS Fixing Bolt & Nut (300 c/c, H 5145A Detail X)',
            dimsMm: 'M8 Hex Nut & Washer',
            materialName: 'Hot-Dip Galvanized Mild Steel',
          }, 6);
          createCylMm(group, 4, 4, 55, lm.gmsAngle, {
            x: mm(bx),
            y: mm(fglY - 100),
            z: mm(side * (pw / 2 + 28)),
            isFooting: true,
            label: 'M8 GMS Anchor Bolt Shank (H 5145A Detail X)',
            dimsMm: 'Ø8 × 55 mm embedded',
            materialName: 'Hot-Dip Galvanized Mild Steel',
          }, 8);
        }
      }

      // Sand-cement bedding + granular sub-base outside the 205 mm frame footings (ZERO floating, ZERO clash)
      const backOuterW = backFw - angLeg - footW;
      const backOuterCZ = -pw / 2 - angLeg - footW - backOuterW / 2;
      createBoxMm(group, len, bedH, backOuterW, lm.sandBed, {
        y: mm(footH - bedH / 2),
        z: mm(backOuterCZ),
        label: '25 mm Sand-Cement Bedding',
        dimsMm: `${len} × ${backOuterW} × 25 mm`,
        materialName: 'Dry Sand-Cement Mix',
      });
      createBoxMm(group, len, footH - bedH, backOuterW, lm.subBase, {
        y: mm((footH - bedH) / 2),
        z: mm(backOuterCZ),
        label: 'Granular Sub-Base beneath Footway',
        dimsMm: `${len} × ${backOuterW} × ${footH - bedH} mm`,
        materialName: 'Granular Sub-Base (Type 1)',
      });
      const frontOuterW = frontStrip - angLeg - footW;
      const frontOuterCZ = pw / 2 + angLeg + footW + frontOuterW / 2;
      createBoxMm(group, len, bedH, frontOuterW, lm.sandBed, {
        y: mm(footH - bedH / 2),
        z: mm(frontOuterCZ),
        label: '25 mm Sand-Cement Bedding (Kerb Strip)',
        dimsMm: `${len} × ${frontOuterW} × 25 mm`,
        materialName: 'Dry Sand-Cement Mix',
      });
      createBoxMm(group, len, footH - bedH, frontOuterW, lm.subBase, {
        y: mm((footH - bedH) / 2),
        z: mm(frontOuterCZ),
        label: 'Granular Sub-Base (Kerb Strip)',
        dimsMm: `${len} × ${frontOuterW} × ${footH - bedH} mm`,
        materialName: 'Granular Sub-Base (Type 1)',
      });

      // K1 Kerb along road edge (+Z) + 45 mm concrete kerb bed down to Y = 0
      addK1KerbRow(group, len, pw / 2 + frontStrip, fglY - 125, lm.kerbConc, '+Z');
      createBoxMm(group, len, 45, 125, mats.mortarBed, {
        y: mm(22.5),
        z: mm(pw / 2 + frontStrip + 62.5),
        isFooting: true,
        label: 'Grade 20/20 Concrete Kerb Bedding',
        dimsMm: `${len} × 125 × 45 mm`,
        materialName: 'Grade 20/20 Concrete',
      });

      // Subtle indicative tree trunk in center
      createCylMm(group, 95, 115, 1750, lm.bark, {
        y: mm(fglY + 875),
        label: 'Roadside Tree (Indicative)',
        dimsMm: 'Ø190–230 × 1750 mm',
        materialName: 'Tree Trunk',
      });

      return {
        group,
        summary: `H 5146A Kerb Planter · ${len}×${pw} mm · 330 mm kerb strip`,
        dimensionsMm: { length: len, width: backFw + pw + frontStrip + 125, height: fglY + 1750 },
      };
    },
  },

  // =========================================================================
  // 9. H 5117A — Tree Tie & Angle Iron Stakes
  // =========================================================================
  {
    id: 'h5117a',
    drawingNo: 'H 5117A',
    title: 'Tree Tie & Angle Iron Stakes',
    category: 'Landscaping & Paving',
    hasOwnPavement: false,
    pdfUrl: `${HYD_S5_BASE}h5117a.pdf`,
    description:
      'Standard tree staking assembly with 2 nos. 40×40×4 painted m.s. angle iron stakes (~1000 mm height), Ø25 rubber garden hose trunk cushions, and Ø5 approved rope ties.',
    specs: {
      steel: '2 nos. 40×40×4 mm M.S. Angle Iron Stakes (Ø8 tie hole)',
      concrete: 'Driven securely into ground (no footing required)',
      finish: 'Primer & finishing coat · Protective cushion cap at top of stakes',
      notes: 'H 5117A: Ø25 rubber garden hose spacer around trunk tied with Ø5 approved rope; remove when established.',
    },
    params: [
      {
        key: 'trunkDiaMm',
        label: 'Trunk Diameter',
        type: 'range',
        min: 70,
        max: 160,
        step: 10,
        default: 100,
        unit: 'mm',
      },
      {
        key: 'stakeOffsetMm',
        label: 'Stake Offset (from CL)',
        type: 'range',
        min: 200,
        max: 340,
        step: 20,
        default: 260,
        unit: 'mm',
      },
    ],
    build(params) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const trunkR = (Number(params.trunkDiaMm) || 100) / 2;
      const offset = Number(params.stakeOffsetMm) || 260;

      // Tree trunk (indicative clear trunk)
      createCylMm(group, trunkR, trunkR + 12, 1350, lm.bark, {
        y: mm(675),
        label: 'Tree Clear Trunk',
        dimsMm: `Ø${trunkR * 2} × 1350 mm`,
        materialName: 'Tree Trunk',
      });

      // 2 nos. 40×40×4 L-angle iron stakes (~1000 mm above ground, rotated 45° with open V facing trunk per H 5117A Plan)
      const s2 = Math.SQRT1_2;
      const legL = 40;
      const legT = 4;
      const cOff = 20 * s2; // 14.14 mm so outer apex sits at -cOff and tips near +cOff
      const angleShape = new THREE.Shape();
      angleShape.moveTo(-cOff, 0);
      angleShape.lineTo(-cOff + legL * s2, legL * s2);
      angleShape.lineTo(-cOff + (legL + legT) * s2, (legL - legT) * s2);
      angleShape.lineTo(-cOff + legT * Math.SQRT2, 0);
      angleShape.lineTo(-cOff + (legL + legT) * s2, -(legL - legT) * s2);
      angleShape.lineTo(-cOff + legL * s2, -legL * s2);
      angleShape.closePath();
      const sGeo = new THREE.ExtrudeGeometry(angleShape, { depth: mm(1120), bevelEnabled: false });
      sGeo.scale(mm(1), mm(1), 1);
      sGeo.rotateX(-Math.PI / 2);

      for (const side of [-1, 1]) {
        const stake = new THREE.Mesh(sGeo, lm.stakeSteel);
        stake.position.set(mm(side * offset), 0, 0);
        // side=-1 (left): apex points -X, open V faces trunk (+X)
        // side=+1 (right): rotated 180° so apex points +X, open V faces trunk (-X)
        if (side === 1) stake.rotation.y = Math.PI;
        stake.castShadow = true;
        stake.receiveShadow = true;
        tagObject(
          stake,
          '40×40×4 M.S. Angle Iron Stake (H 5117A)',
          '40 × 40 × 4 × ~1120 mm',
          'Primed & Painted Mild Steel'
        );
        group.add(stake);

        // Protective cushion cap at top of stake (Note 4), aligned to 45° angle iron
        createBoxMm(group, 48, 22, 48, lm.rubberHose, {
          x: mm(side * (offset + 1.4)),
          y: mm(1120),
          ry: Math.PI / 4,
          label: 'Stake Top Protective Cushion',
          dimsMm: '48 × 48 × 22 mm',
          materialName: 'Rubber Cushion',
        });
      }

      // Helper: straight Ø5 mm rope segment between two mm points
      const addRopeSeg = (p0, p1, radiusMm, label) => {
        const v0 = new THREE.Vector3(mm(p0[0]), mm(p0[1]), mm(p0[2]));
        const v1 = new THREE.Vector3(mm(p1[0]), mm(p1[1]), mm(p1[2]));
        const dir = new THREE.Vector3().subVectors(v1, v0);
        const len = dir.length();
        if (len < 1e-5) return;
        const mid = new THREE.Vector3().addVectors(v0, v1).multiplyScalar(0.5);
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(mm(radiusMm), mm(radiusMm), len, 10),
          lm.rope
        );
        cyl.position.copy(mid);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        tagObject(cyl, label, `Ø${radiusMm * 2} × ${Math.round(len * 1000)} mm`, 'Ø5 mm Approved Rope');
        group.add(cyl);
      };

      // Helper: twist-free planar XZ circular-arc + straight-tail hose tube
      const createHoseLoopGeo = (ptsMm, radiusMm, radSegs = 14) => {
        const r = mm(radiusMm);
        const n = ptsMm.length;
        const positions = [];
        const normals = [];
        const indices = [];

        for (let i = 0; i < n; i++) {
          const pPrev = ptsMm[Math.max(0, i - 1)];
          const pNext = ptsMm[Math.min(n - 1, i + 1)];
          let tx = pNext[0] - pPrev[0];
          let tz = pNext[1] - pPrev[1];
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          // In-plane outward normal perpendicular to tangent (XZ plane), up = +Y
          const nx0 = -tz;
          const nz0 = tx;
          const cx = mm(ptsMm[i][0]);
          const cz = mm(ptsMm[i][1]);

          for (let j = 0; j <= radSegs; j++) {
            const a = (j / radSegs) * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const vx = ca * nx0;
            const vy = sa;
            const vz = ca * nz0;
            positions.push(cx + r * vx, r * vy, cz + r * vz);
            normals.push(vx, vy, vz);
          }
        }

        const stride = radSegs + 1;
        for (let i = 0; i < n - 1; i++) {
          for (let j = 0; j < radSegs; j++) {
            const p00 = i * stride + j;
            const p01 = p00 + 1;
            const p10 = (i + 1) * stride + j;
            const p11 = p10 + 1;
            indices.push(p00, p10, p11, p00, p11, p01);
          }
        }

        // End caps so open hose mouths look cleanly finished around the emerging Ø5 ropes
        const addEndCap = (idx, reverse) => {
          const pA = ptsMm[idx === 0 ? 0 : n - 2];
          const pB = ptsMm[idx === 0 ? 1 : n - 1];
          let tx = pB[0] - pA[0];
          let tz = pB[1] - pA[1];
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl;
          tz /= tl;
          const sign = reverse ? -1 : 1;
          const nx0 = -tz;
          const nz0 = tx;
          const cx = mm(ptsMm[idx][0]);
          const cz = mm(ptsMm[idx][1]);
          const cIdx = positions.length / 3;
          positions.push(cx, 0, cz);
          normals.push(sign * tx, 0, sign * tz);
          const ringStart = cIdx + 1;
          for (let j = 0; j <= radSegs; j++) {
            const a = (j / radSegs) * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            positions.push(cx + r * ca * nx0, r * sa, cz + r * ca * nz0);
            normals.push(sign * tx, 0, sign * tz);
          }
          for (let j = 0; j < radSegs; j++) {
            if (reverse) {
              indices.push(cIdx, ringStart + j, ringStart + j + 1);
            } else {
              indices.push(cIdx, ringStart + j + 1, ringStart + j);
            }
          }
        };
        addEndCap(0, true);
        addEndCap(n - 1, false);

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setIndex(indices);
        return geo;
      };

      // Two opposing half-trunk ties per H 5117A Plan & Elevation (offset heights: 1000 mm left, 920 mm right)
      // Each tie wraps the far half of the trunk with a U-shaped Ø25 rubber hose sleeve, and two Ø5 mm ropes
      // exit both ends of the hose to a knot inside the angle iron stake and pass through its Ø8 mm holes.
      const tieHeights = [
        { side: -1, y: 1000 },
        { side: 1, y: 920 },
      ];
      const hoseR = 12.5;
      const ropeR = 2.5;

      for (const th of tieHeights) {
        const s = th.side; // -1 = left stake (wraps +X half), +1 = right stake (wraps -X half)
        const trunkRAtY = trunkR + 12 * (1 - th.y / 1350);
        const wrapR = trunkRAtY + hoseR;
        const knotDist = offset - 38;
        const knotX = s * knotDist;

        // Exact tangent angle from knot (s * knotDist, 0) to circle of radius wrapR
        const cosA = Math.min(0.95, wrapR / knotDist);
        const sinA = Math.sqrt(1 - cosA * cosA);
        const alpha = Math.acos(cosA);
        const tx = s * wrapR * cosA;
        const tz = wrapR * sinA;

        // Unit tangent directions from tangent points T± toward knot
        const segLen = Math.hypot(knotX - tx, -tz);
        const ux = (knotX - tx) / segLen;
        const uz = -tz / segLen;
        const hoseTailLen = Math.min(75, segLen * 0.42);

        const tailPos = [tx + ux * hoseTailLen, tz + uz * hoseTailLen];
        const tailNeg = [tx + ux * hoseTailLen, -tz - uz * hoseTailLen];

        // Build centerline points: +Z straight tail -> far-half circular arc -> -Z straight tail
        const hosePts = [];
        const tailSegs = 3;
        for (let k = 0; k < tailSegs; k++) {
          const f = k / tailSegs;
          hosePts.push([
            tailPos[0] + (tx - tailPos[0]) * f,
            tailPos[1] + (tz - tailPos[1]) * f,
          ]);
        }
        const arcSegs = 28;
        // s=-1 wraps +X half: phi from (pi - alpha) down to -(pi - alpha)
        // s=+1 wraps -X half: phi from alpha up to (2*pi - alpha)
        const phiStart = s === -1 ? Math.PI - alpha : alpha;
        const phiEnd = s === -1 ? -(Math.PI - alpha) : Math.PI * 2 - alpha;
        for (let k = 0; k <= arcSegs; k++) {
          const phi = phiStart + (phiEnd - phiStart) * (k / arcSegs);
          hosePts.push([wrapR * Math.cos(phi), wrapR * Math.sin(phi)]);
        }
        for (let k = 1; k <= tailSegs; k++) {
          const f = k / tailSegs;
          hosePts.push([
            tx + (tailNeg[0] - tx) * f,
            -tz + (tailNeg[1] + tz) * f,
          ]);
        }

        const hoseMesh = new THREE.Mesh(createHoseLoopGeo(hosePts, hoseR, 14), lm.rubberHose);
        hoseMesh.position.y = mm(th.y);
        hoseMesh.castShadow = true;
        hoseMesh.receiveShadow = true;
        tagObject(
          hoseMesh,
          `Ø25 Rubber Garden Hose Cushion (${s === -1 ? 'Upper' : 'Lower'} Half-Loop)`,
          'Ø25 mm · half-trunk U-loop',
          'Rubber Garden Hose'
        );
        group.add(hoseMesh);

        // Two Ø5 mm approved rope legs emerging from both ends of the hose to the knot
        for (const zSign of [1, -1]) {
          const startX = tx + ux * (hoseTailLen - 12);
          const startZ = zSign * (tz + uz * (hoseTailLen - 12));
          addRopeSeg(
            [startX, th.y, startZ],
            [knotX, th.y, zSign * 4],
            ropeR,
            'Ø5 Approved Rope Tie (H 5117A)'
          );

          // Rope leg from knot through the Ø8 mm hole in the angle iron stake leg
          const holeInX = s * (offset - 2.8);
          const holeOutX = s * (offset + 3.2);
          const holeZ = zSign * 14.1;
          const legOuterZ = zSign * 20.5;
          addRopeSeg(
            [knotX, th.y, zSign * 4],
            [holeInX, th.y, holeZ],
            ropeR,
            'Ø5 Approved Rope Tie (to Stake Hole)'
          );
          addRopeSeg(
            [holeInX, th.y, holeZ],
            [holeOutX, th.y, legOuterZ],
            ropeR,
            'Ø5 Approved Rope Tie (Through Ø8 Hole)'
          );
        }

        // Rope knot cluster inside the stake V + two short loose rope tails (per H 5117A Plan)
        const knotMesh = new THREE.Mesh(
          new THREE.SphereGeometry(mm(11), 12, 10),
          lm.rope
        );
        knotMesh.position.set(mm(knotX), mm(th.y), 0);
        knotMesh.scale.set(1.0, 0.85, 1.15);
        knotMesh.castShadow = true;
        tagObject(knotMesh, 'Ø5 Rope Knot (H 5117A)', 'Knot @ angle iron stake', 'Ø5 mm Approved Rope');
        group.add(knotMesh);

        for (const zSign of [1, -1]) {
          addRopeSeg(
            [knotX, th.y + 2, zSign * 4],
            [knotX + s * 6, th.y + 18, zSign * 19],
            ropeR,
            'Ø5 Rope Knot Tail'
          );
          // Ø8 mm hole marker perpendicular to the ±45° angle iron leg face
          const holeMarker = new THREE.Mesh(
            new THREE.CylinderGeometry(mm(4), mm(4), mm(5.5), 10),
            lm.rubberHose
          );
          holeMarker.position.set(mm(s * (offset - 2.0)), mm(th.y), mm(zSign * 14.1));
          const legNormal = new THREE.Vector3(-s * s2, 0, zSign * s2).normalize();
          holeMarker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), legNormal);
          tagObject(holeMarker, 'Ø8 mm Tie Hole (H 5117A)', 'Ø8 mm dia', 'Drilled Hole');
          group.add(holeMarker);
        }
      }

      return {
        group,
        summary: `H 5117A Tree Tie · 2× 40×40×4 stakes · 2× half-trunk Ø25 hose + twin Ø5 ropes`,
        dimensionsMm: { length: offset * 2 + 56, width: trunkR * 2 + 50, height: 1350 },
      };
    },
  },
];
