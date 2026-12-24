import * as THREE from 'three';
import { createBoxMm, createCylMm, mm } from '../geometryHelpers.js';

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

// --- Helper: Build H 5101B Type 'A' interlocking paving block (225×112.5, 10mm offset zig-zag) ---
function createTypeABlockGeo(thicknessMm) {
  // Exact envelope from H 5101B: 225 length + ±10 end teeth, 112.5 width + 10 zig-zag amplitude
  const pts = [
    [-112.5, -56.25],
    [-56.25, -46.25],
    [0, -56.25],
    [56.25, -46.25],
    [112.5, -56.25],
    [122.5, -28.1],
    [112.5, 0],
    [122.5, 28.1],
    [112.5, 56.25],
    [56.25, 46.25],
    [0, 56.25],
    [-56.25, 46.25],
    [-112.5, 56.25],
    [-102.5, 28.1],
    [-112.5, 0],
    [-102.5, -28.1],
  ];
  const shape = new THREE.Shape();
  shape.moveTo(mm(pts[0][0]), mm(pts[0][1]));
  for (let i = 1; i < pts.length; i++) shape.lineTo(mm(pts[i][0]), mm(pts[i][1]));
  shape.closePath();

  const bevel = thicknessMm >= 80 ? 5 : 4;
  const bodyH = Math.max(10, thicknessMm - bevel);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(bodyH),
    bevelEnabled: true,
    bevelThickness: mm(bevel),
    bevelSize: mm(bevel),
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  // Shift bottom cleanly to y = 0
  geo.translate(0, -geo.boundingBox.min.y, 0);
  // Keep top within thicknessMm
  geo.computeBoundingBox();
  const scaleY = mm(thicknessMm) / geo.boundingBox.max.y;
  geo.scale(1, scaleY, 1);
  return geo;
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
          { value: 'stretcher', label: 'Stretcher Bond' },
          { value: 'stack', label: 'Stack Bond' },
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

      // Lay sample patch on 30mm sand-cement bed
      const pat = params.pattern;
      const bedSize = 900;
      const unitW = bWid;
      if (pat === 'herringbone' && (uType === 'type_a' || uType === 'type_b')) {
        const step = unitW;
        const n = 4;
        const placed = new Set();
        for (let r = -n; r <= n; r++) {
          for (let c = -n; c <= n; c++) {
            const m = ((c + r) % 4 + 4) % 4;
            if (m === 0 && !placed.has(`h${c}_${r}`)) {
              placed.add(`h${c}_${r}`);
              const cx = (c + 1) * step;
              const cz = (r + 0.5) * step;
              if (Math.abs(cx) < bedSize / 2 - step * 0.4 && Math.abs(cz) < bedSize / 2 - step * 0.4) {
                placeUnit(cx, cz, 0, (r + c) % 2 === 0);
              }
            } else if (m === 2 && !placed.has(`v${c}_${r}`)) {
              placed.add(`v${c}_${r}`);
              const cx = (c + 0.5) * step;
              const cz = (r + 1) * step;
              if (Math.abs(cx) < bedSize / 2 - step * 0.4 && Math.abs(cz) < bedSize / 2 - step * 0.4) {
                placeUnit(cx, cz, Math.PI / 2, (r + c) % 2 !== 0);
              }
            }
          }
        }
      } else if (pat === 'basket' && (uType === 'type_a' || uType === 'type_b')) {
        const cell = bLen;
        for (let r = -1; r <= 1; r++) {
          for (let c = -1; c <= 1; c++) {
            const cx = c * cell;
            const cz = r * cell;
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
        const cols = Math.max(2, Math.floor(bedSize / bLen));
        const rows = Math.max(2, Math.floor(bedSize / bWid));
        for (let r = 0; r < rows; r++) {
          const xOff = pat === 'stretcher' && r % 2 === 1 ? bLen * 0.5 : 0;
          for (let c = 0; c < cols; c++) {
            const x = (c - (cols - 1) / 2) * bLen + xOff;
            const z = (r - (rows - 1) / 2) * bWid;
            if (Math.abs(x) <= bedSize / 2) {
              placeUnit(x, z, 0, (r + c) % 2 === 1);
            }
          }
        }
      }

      // 30mm sand-cement bed underneath
      createBoxMm(group, bedSize + 40, 30, bedSize + 40, lm.sandBed, {
        y: mm(15),
        name: 'sand_bed',
        label: '30 mm Sand-Cement Bedding (85% Sand / 15% Cement)',
        dimsMm: `${bedSize + 40} × ${bedSize + 40} × 30 mm`,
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
      finish: 'High-contrast Yellow, Terracotta Red or Grey (Wet Pendulum ≥45–60)',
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
        key: 'colour',
        label: 'Colour',
        type: 'select',
        default: 'yellow',
        options: Object.entries(TACTILE_COLORS).map(([v, c]) => ({ value: v, label: c.label })),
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
      const tc = TACTILE_COLORS[params.colour] || TACTILE_COLORS.yellow;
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
        const wallH = expH + embed;
        // Footing
        createBoxMm(group, len, 150, 350, mats.concreteExposed, {
          y: mm(75),
          z: mm(0),
          isFooting: true,
          label: 'Grade 30/20 Concrete Footing',
          dimsMm: `${len} × 350 × 150 mm`,
          materialName: 'Grade 30/20 Concrete',
        });
        // Stone dwarf wall 200 wide
        createBoxMm(group, len, wallH, 200, lm.stone, {
          y: mm(150 + wallH / 2),
          z: mm(0),
          label: 'Stone Dwarf Wall (H 5103C)',
          dimsMm: `${len} × 200 × ${wallH} mm`,
          materialName: 'Stone (G.S. Clause 24.192)',
        });
        // Top stone coping (200 wide × 100 thick overhanging slightly? PDF shows 100 top course step)
        createBoxMm(group, len, 55, 220, lm.stone, {
          y: mm(150 + wallH + 27.5),
          z: mm(0),
          label: 'Stone Wall Coping Course',
          dimsMm: `${len} × 220 × 55 mm`,
          materialName: 'Dressed Stone Coping',
        });
        // Footway paving strip in front (+Z)
        createBoxMm(group, len, 60, 900, makeScaledPavingMat(mats.blockPaving, len, 900), {
          y: mm(150 + embed - 30),
          z: mm(100 + 450),
          label: 'Adjacent Paving Unit Footway',
          dimsMm: `${len} × 900 × 60 mm`,
          materialName: 'Precast Concrete Paving Units (H 5114C)',
        });
        // Soil mix & compacted CDG behind (-Z)
        const bedDepth = expH;
        createBoxMm(group, len, 150, 1100, lm.cdg, {
          y: mm(150 + embed - 75),
          z: mm(-100 - 550),
          label: 'Compacted CDG',
          dimsMm: `${len} × 1100 × 150 mm`,
          materialName: 'Compacted CDG',
        });
        createBoxMm(group, len, Math.max(200, bedDepth - 50), 1100, lm.soil, {
          y: mm(150 + embed + (bedDepth - 50) / 2),
          z: mm(-100 - 550),
          label: 'Soil Mix',
          dimsMm: `${len} × 1100 × ${bedDepth - 50} mm`,
          materialName: 'Soil Mix',
        });
        createBoxMm(group, len, 50, 1100, lm.mulch, {
          y: mm(150 + embed + bedDepth - 25),
          z: mm(-100 - 550),
          label: '50 mm Mulch Layer',
          dimsMm: `${len} × 1100 × 50 mm`,
          materialName: '50 mm Organic Mulch',
        });
        return {
          group,
          summary: `H 5103C Vertical Stone Wall · 200 wide · ${expH} mm exposed`,
          dimensionsMm: { length: len, width: 2200, height: 150 + wallH + 55 },
        };
      }

      // Sloping Stone Wall (725 mm horizontal projection)
      const slopeShape = new THREE.Shape();
      // Shape in (Z, Y) mapped along X length
      slopeShape.moveTo(0, 0);
      slopeShape.lineTo(725, 0);
      slopeShape.lineTo(725, 180);
      slopeShape.lineTo(150, 575);
      slopeShape.lineTo(0, 575);
      slopeShape.closePath();
      const baseGeo = new THREE.ExtrudeGeometry(slopeShape, { depth: mm(len), bevelEnabled: false });
      baseGeo.scale(mm(1), mm(1), 1);
      baseGeo.rotateY(Math.PI / 2);
      const baseMesh = new THREE.Mesh(baseGeo, mats.concreteExposed);
      baseMesh.position.set(mm(-len / 2), 0, mm(0));
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      tagObject(baseMesh, 'Grade 30/20 Concrete Sloping Backing', `${len} × 725 × 575 mm`, 'Grade 30/20 Concrete');
      group.add(baseMesh);

      // Sloped 100mm stone facing along the batter
      const facingShape = new THREE.Shape();
      facingShape.moveTo(725, 180);
      facingShape.lineTo(800, 180);
      facingShape.lineTo(220, 575);
      facingShape.lineTo(150, 575);
      facingShape.closePath();
      const faceGeo = new THREE.ExtrudeGeometry(facingShape, { depth: mm(len), bevelEnabled: false });
      faceGeo.scale(mm(1), mm(1), 1);
      faceGeo.rotateY(Math.PI / 2);
      const faceMesh = new THREE.Mesh(faceGeo, lm.stone);
      faceMesh.position.set(mm(-len / 2), 0, 0);
      faceMesh.castShadow = true;
      faceMesh.receiveShadow = true;
      tagObject(faceMesh, 'Sloped Stone Facing (100 mm, H 5103C)', `${len} × 100 mm`, 'Stone (G.S. Clause 24.192)');
      group.add(faceMesh);

      // H 1118 Kerb along carriageway toe (facing -Z)
      addK1KerbRow(group, len, -800, 130, lm.kerbConc, '-Z');

      // Back soil & CDG bed (400mm soil over 175mm CDG)
      createBoxMm(group, len, 175, 1000, lm.cdg, {
        y: mm(87.5),
        z: mm(500),
        label: '175 mm Compacted CDG',
        dimsMm: `${len} × 1000 × 175 mm`,
        materialName: 'Compacted CDG',
      });
      createBoxMm(group, len, 350, 1000, lm.soil, {
        y: mm(175 + 175),
        z: mm(500),
        label: 'Soil Mix (400 mm bed)',
        dimsMm: `${len} × 1000 × 350 mm`,
        materialName: 'Soil Mix',
      });
      createBoxMm(group, len, 50, 1000, lm.mulch, {
        y: mm(550),
        z: mm(500),
        label: '50 mm Mulch',
        dimsMm: `${len} × 1000 × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      return {
        group,
        summary: `H 5103C Sloping Stone Wall · 725 mm batter · 400 mm soil bed`,
        dimensionsMm: { length: len, width: 1925, height: 575 },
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
      const stemH = expH + bury;
      const isSlope = params.variant === 'sloping';
      const footW = isSlope ? 1000 : 700;

      // Build RC profile in (x = Z, y = Y), extruded along wall length X
      const shape = new THREE.Shape();
      if (!isSlope) {
        shape.moveTo(0, 0);
        shape.lineTo(footW, 0);
        shape.lineTo(footW, footH);
        shape.lineTo(250, footH);
        shape.lineTo(250, footH + stemH);
        shape.lineTo(25, footH + stemH);
        shape.lineTo(0, footH + stemH - 25);
        shape.closePath();
      } else {
        const batterDx = Math.round(stemH * Math.tan((25 * Math.PI) / 180));
        shape.moveTo(0, 0);
        shape.lineTo(footW, 0);
        shape.lineTo(footW, footH);
        shape.lineTo(footW - 50, footH);
        shape.lineTo(footW - 50, footH + stemH);
        shape.lineTo(footW - 50 - 225, footH + stemH);
        shape.lineTo(footW - 50 - 250, footH + stemH - 25);
        shape.lineTo(Math.max(40, footW - 50 - 250 - batterDx), footH);
        shape.lineTo(0, footH);
        shape.closePath();
      }
      const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(len), bevelEnabled: false });
      geo.scale(mm(1), mm(1), 1);
      geo.rotateY(Math.PI / 2);
      const wall = new THREE.Mesh(geo, mats.concreteExposed);
      wall.position.set(mm(-len / 2), 0, mm(footW / 2));
      wall.castShadow = true;
      wall.receiveShadow = true;
      tagObject(
        wall,
        `RC Dwarf Wall (${isSlope ? 'Sloping 25°' : 'Vertical'}, H 5104B)`,
        `${len} × ${footW} × ${footH + stemH} mm`,
        'Grade 30/20 Concrete'
      );
      group.add(wall);

      // T12 @ 200 c/c reinforcement cage (40 mm cover)
      const bars = Math.max(2, Math.floor((len - 120) / 200));
      for (let i = 0; i <= bars; i++) {
        const x = -len / 2 + 60 + (i / bars) * (len - 120);
        // Bottom footing bar along Z
        createBoxMm(group, 12, 12, footW - 100, lm.rebar, {
          x: mm(x),
          y: mm(46),
          z: mm(0),
          label: 'T12 @ 200 c/c Footing Bar',
          dimsMm: `Ø12 × ${footW - 100} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
        // Vertical stem bars (back & front)
        const backZ = isSlope ? -footW / 2 + 95 : footW / 2 - 205;
        createCylMm(group, 6, 6, stemH + footH - 120, lm.rebar, {
          x: mm(x),
          y: mm(40 + (stemH + footH - 120) / 2),
          z: mm(backZ),
          label: 'T12 @ 200 c/c Vertical Starter Bar',
          dimsMm: `Ø12 × ${stemH + footH - 120} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
      }
      // Horizontal distribution bars
      for (const hy of [40, 260, footH + stemH * 0.4, footH + stemH - 70]) {
        const zBar = isSlope ? -footW / 2 + 95 : footW / 2 - 205;
        createCylMm(group, 6, 6, len - 100, lm.rebar, {
          x: 0,
          y: mm(hy),
          z: mm(zBar),
          rz: Math.PI / 2,
          label: 'T12 @ 200 c/c Distribution Bar',
          dimsMm: `Ø12 × ${len - 100} mm`,
          materialName: 'High-Yield Steel (T12)',
        });
      }

      // Adjacent paving unit strip & planter soil
      createBoxMm(group, len, 60, 750, makeScaledPavingMat(mats.blockPaving, len, 750), {
        y: mm(footH + bury - 30),
        z: mm(footW / 2 + 375),
        label: 'Adjacent Paving Unit Footway',
        dimsMm: `${len} × 750 × 60 mm`,
        materialName: 'Precast Concrete Paving Units (H 5114C)',
      });
      createBoxMm(group, len, expH - 50, 900, lm.soil, {
        y: mm(footH + bury + (expH - 50) / 2),
        z: mm(-footW / 2 - 450),
        label: 'Soil Mix',
        dimsMm: `${len} × 900 × ${expH - 50} mm`,
        materialName: 'Soil Mix',
      });
      createBoxMm(group, len, 50, 900, lm.mulch, {
        y: mm(footH + bury + expH - 25),
        z: mm(-footW / 2 - 450),
        label: '50 mm Mulch',
        dimsMm: `${len} × 900 × 50 mm`,
        materialName: '50 mm Organic Mulch',
      });

      return {
        group,
        summary: `H 5104B ${isSlope ? 'Sloping 25°' : 'Vertical'} RC Wall · T12@200 c/c · ${footW}×300 footing`,
        dimensionsMm: { length: len, width: footW + 1650, height: footH + stemH },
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
    category: 'Landscaping & Paving',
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
      const topY = subH + baseH + bedH + paverH;

      // Footway paving units (H 5114C herringbone, 1:1 true block scale)
      createBoxMm(group, len, paverH, fwW, makeScaledPavingMat(mats.blockPaving, len, fwW), {
        y: mm(topY - paverH / 2),
        z: mm(-fwW / 2),
        label: '60 mm Concrete Paving Units (H 5114C)',
        dimsMm: `${len} × ${fwW} × 60 mm`,
        materialName: 'Precast Concrete Paving Units (90° Herringbone)',
      });
      // Sand-cement bedding (20–30 mm -> 25 mm)
      createBoxMm(group, len, bedH, fwW, lm.sandBed, {
        y: mm(topY - paverH - bedH / 2),
        z: mm(-fwW / 2),
        label: '25 mm Sand-Cement Bedding (85% / 15%)',
        dimsMm: `${len} × ${fwW} × 25 mm`,
        materialName: 'Dry Sand-Cement Mix',
      });

      // Shorten base behind kerb backing (150 mm) so zero z-fighting occurs at the cutaway face
      const clearBaseW = fwW - 150;
      const clearBaseZ = -150 - clearBaseW / 2;
      if (v === 'h5125d') {
        createBoxMm(group, len, baseH, clearBaseW, lm.bitBase, {
          y: mm(subH + baseH / 2),
          z: mm(clearBaseZ),
          label: '100 mm Bituminous Road Base (H 5125D)',
          dimsMm: `${len} × ${clearBaseW} × 100 mm`,
          materialName: 'Bituminous Road Base',
        });
        createBoxMm(group, len, subH, fwW + 125, lm.subBase, {
          y: mm(subH / 2),
          z: mm((-fwW + 125) / 2),
          label: '225 mm Granular Sub-Base (H 5125D)',
          dimsMm: `${len} × ${fwW + 125} × 225 mm`,
          materialName: 'Granular Sub-Base (Type 1)',
        });
      } else if (v === 'h5126c') {
        createBoxMm(group, len, baseH, clearBaseW, mats.concreteExposed, {
          y: mm(baseH / 2),
          z: mm(clearBaseZ),
          label: '75 mm Grade 20/20 Concrete Slab (H 5126C)',
          dimsMm: `${len} × ${clearBaseW} × 75 mm`,
          materialName: 'Grade 20/20 Unreinforced Concrete',
        });
      } else {
        // H 5136A: Geogrid layer cleanly visible directly beneath bedding
        const grid = new THREE.Mesh(
          new THREE.PlaneGeometry(mm(len + 60), mm(fwW + 40)),
          lm.geogrid
        );
        grid.rotation.x = -Math.PI / 2;
        grid.position.set(0, mm(subH + 2), mm(-fwW / 2));
        tagObject(
          grid,
          'Geogrid (≥50 kN/m, 25.4×25.4 mm max)',
          `${len} × ${fwW} mm`,
          'Polymer Geogrid (H 5136A)'
        );
        group.add(grid);
        createBoxMm(group, len, subH, fwW + 125, lm.subBase, {
          y: mm(subH / 2),
          z: mm((-fwW + 125) / 2),
          label: '150 mm Granular Sub-Base (H 5136A)',
          dimsMm: `${len} × ${fwW + 125} × 150 mm`,
          materialName: 'Granular Sub-Base (Type 1)',
        });
      }

      // K1 kerb at z = 0..125 with concrete backing (cleanly non-overlapping with base/sub-base)
      const roadTopY = topY - 125;
      const backingH = Math.max(100, topY - paverH - bedH - subH);
      addK1KerbRow(group, len, 0, roadTopY, lm.kerbConc, '+Z');
      createBoxMm(group, len, backingH, 150, mats.mortarBed, {
        y: mm(subH + backingH / 2),
        z: mm(-75),
        label: 'Grade 20/20 Concrete Kerb Backing',
        dimsMm: `${len} × 150 × ${backingH} mm`,
        materialName: 'Grade 20/20 Concrete',
      });

      // Short carriageway apron on front (+Z)
      createBoxMm(group, len, 40, cwW, mats.asphalt, {
        y: mm(roadTopY - 20),
        z: mm(125 + cwW / 2),
        label: 'Carriageway Wearing Course',
        dimsMm: `${len} × ${cwW} × 40 mm`,
        materialName: 'Bituminous Wearing Course',
      });
      createBoxMm(group, len, Math.max(100, roadTopY - 40), cwW, lm.subBase, {
        y: mm(Math.max(50, (roadTopY - 40) / 2)),
        z: mm(125 + cwW / 2),
        label: 'Carriageway Sub-Base',
        dimsMm: `${len} × ${cwW} × ${Math.max(100, roadTopY - 40)} mm`,
        materialName: 'Granular Sub-Base',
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
      const stemTopY = blindH + baseH + wallH;

      // 75 mm Grade 7/20 blinding
      createBoxMm(group, len, blindH, 760, mats.mortarBed, {
        y: mm(blindH / 2),
        isFooting: true,
        label: '75 mm Grade 7/20 Blinding',
        dimsMm: `${len} × 760 × 75 mm`,
        materialName: 'Grade 7/20 Blinding Concrete',
      });
      // L-shaped RC retaining base + stem (700 base × 200 thick, stem 150 top widening to back)
      createBoxMm(group, len, baseH, 700, mats.concreteExposed, {
        y: mm(blindH + baseH / 2),
        isFooting: true,
        label: 'RC Base Slab (700 × 200 mm, Grade 30/20)',
        dimsMm: `${len} × 700 × 200 mm`,
        materialName: 'Grade 30/20 Concrete',
      });
      createBoxMm(group, len, wallH, 160, mats.concreteExposed, {
        y: mm(blindH + baseH + wallH / 2),
        z: mm(110),
        label: 'RC Planter Stem (H 5142)',
        dimsMm: `${len} × 160 × ${wallH} mm`,
        materialName: 'Grade 30/20 Concrete',
      });

      // 100 mm Stone facing on front (+Z) + chamfered coping
      createBoxMm(group, len, wallH - 30, 100, lm.stone, {
        y: mm(blindH + baseH + (wallH - 30) / 2),
        z: mm(190 + 50),
        label: '100 mm Stone Facing (1:3 Mortar)',
        dimsMm: `${len} × 100 × ${wallH - 30} mm`,
        materialName: 'Stone Facing (G.S. Clause 24.192)',
      });
      createBoxMm(group, len, 60, 290, lm.stone, {
        y: mm(stemTopY + 30),
        z: mm(160),
        label: 'Stone Coping (25×25 chamfer)',
        dimsMm: `${len} × 290 × 60 mm`,
        materialName: 'Dressed Stone Coping',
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

      // Ø50 weepholes @ 1200 c/c (1:15 fall)
      const holeCount = Math.max(1, Math.floor(len / 1200));
      for (let i = 0; i < holeCount; i++) {
        const x = (i - (holeCount - 1) / 2) * 1200;
        createCylMm(group, 25, 25, 290, mats.pvcDuct, {
          x: mm(x),
          y: mm(blindH + baseH + 90),
          z: mm(170),
          rx: Math.PI / 2 - 0.066,
          label: 'Ø50 Weephole @ 1200 c/c (1:15 fall)',
          dimsMm: 'Ø50 × 290 mm',
          materialName: 'UPVC Weephole Pipe',
        });
      }

      // Back drainage filter (300 mm granular 20–25) & soil mix (min 600 mm)
      createBoxMm(group, len, 320, 300, lm.granularFilter, {
        y: mm(blindH + baseH + 160),
        z: mm(-120),
        label: '300 mm Granular Filter (20–25 mm)',
        dimsMm: `${len} × 300 × 320 mm`,
        materialName: 'Granular Filter in Geotextile',
      });
      createBoxMm(group, len, wallH - 320, 620, lm.soil, {
        y: mm(blindH + baseH + 320 + (wallH - 320) / 2),
        z: mm(-280),
        label: 'Planter Soil Mix (≥600 mm wide)',
        dimsMm: `${len} × 620 × ${wallH - 320} mm`,
        materialName: 'Soil Mix',
      });
      // Shotcreted slope rising at 50° behind planter from footing level
      const slopeShape = new THREE.Shape();
      slopeShape.moveTo(0, 0);
      slopeShape.lineTo(140, 0);
      slopeShape.lineTo(1250, 1490);
      slopeShape.lineTo(1110, 1490);
      slopeShape.closePath();
      const sGeo = new THREE.ExtrudeGeometry(slopeShape, { depth: mm(len), bevelEnabled: false });
      sGeo.scale(mm(1), mm(1), 1);
      sGeo.rotateY(Math.PI / 2);
      const slope = new THREE.Mesh(sGeo, lm.shotcrete);
      slope.position.set(mm(-len / 2), mm(blindH + baseH), mm(-240));
      slope.castShadow = true;
      slope.receiveShadow = true;
      tagObject(slope, 'Existing Shotcreted Slope (≤50°)', `${len} mm long`, 'Shotcrete');
      group.add(slope);

      // Front paving + optional covered U-channel
      if (params.showChannel) {
        createBoxMm(group, len, 180, 260, mats.concreteExposed, {
          y: mm(blindH + 90),
          z: mm(440),
          label: 'Covered U-Channel (where specified)',
          dimsMm: `${len} × 260 × 180 mm`,
          materialName: 'Precast Concrete U-Channel',
        });
      }
      createBoxMm(group, len, 60, 700, makeScaledPavingMat(mats.blockPaving, len, 700), {
        y: mm(blindH + baseH - 30),
        z: mm(params.showChannel ? 920 : 640),
        label: 'Paving Unit Footway',
        dimsMm: `${len} × 700 × 60 mm`,
        materialName: 'Precast Concrete Paving Units (H 5114C)',
      });

      return {
        group,
        summary: `H 5142 Toe Wall Planter · ${wallH} mm high · Ø50 weepholes · C283 mesh`,
        dimensionsMm: { length: len, width: 2600, height: stemTopY + 640 },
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

      // Surrounding paving-unit footpath (4 strips leaving exact 3000×2000 opening, true 1:1 block scale)
      const paveH = 60;
      createBoxMm(group, apronL, paveH, backMargin, makeScaledPavingMat(mats.blockPaving, apronL, backMargin), {
        y: mm(fglY - paveH / 2),
        z: mm(-pitW / 2 - backMargin / 2),
        label: 'Paving Unit Footway (H 5114C)',
        dimsMm: `${apronL} × ${backMargin} × 60 mm`,
        materialName: 'Precast Concrete Paving Units',
      });
      createBoxMm(group, apronL, paveH, frontMargin, makeScaledPavingMat(mats.blockPaving, apronL, frontMargin), {
        y: mm(fglY - paveH / 2),
        z: mm(pitW / 2 + frontMargin / 2),
        label: 'Paving Unit Strip (Kerb Side)',
        dimsMm: `${apronL} × ${frontMargin} × 60 mm`,
        materialName: 'Precast Concrete Paving Units',
      });
      const sideL = (apronL - pitL) / 2;
      const sideMat = makeScaledPavingMat(mats.blockPaving, sideL, pitW);
      for (const side of [-1, 1]) {
        createBoxMm(group, sideL, paveH, pitW, sideMat, {
          y: mm(fglY - paveH / 2),
          x: mm(side * (pitL / 2 + sideL / 2)),
          label: 'Paving Unit Footway (H 5114C)',
          dimsMm: `${sideL} × ${pitW} × 60 mm`,
          materialName: 'Precast Concrete Paving Units',
        });
      }

      // K1 Kerb along road edge (+Z)
      addK1KerbRow(group, apronL, kerbZ, fglY - 125, lm.kerbConc, '+Z');

      // 4 sides of in-situ Grade 20/20 mass concrete frame footing (205 mm wide) + GMS 75×50×5 angle edging
      const footH = 220;
      const frameSides = [
        { x: 0, z: -pitW / 2 - footW / 2, l: pitL + footW * 2, w: footW },
        { x: 0, z: pitW / 2 + footW / 2, l: pitL + footW * 2, w: footW },
        { x: -pitL / 2 - footW / 2, z: 0, l: footW, w: pitW },
        { x: pitL / 2 + footW / 2, z: 0, l: footW, w: pitW },
      ];
      for (const s of frameSides) {
        createBoxMm(group, s.l, footH, s.w, mats.concreteExposed, {
          x: mm(s.x),
          z: mm(s.z),
          y: mm(fglY - paveH - footH / 2),
          isFooting: true,
          label: 'In-Situ Mass Concrete Frame Footing (205 mm)',
          dimsMm: `${s.l} × ${s.w} × ${footH} mm`,
          materialName: 'Grade 20/20 Concrete (H 5145A)',
        });
      }
      // GMS 75×50×5 angle frame inner rim (vertical leg + visible 50 mm horizontal cap flange per Detail X)
      const angSides = [
        { x: 0, z: -pitW / 2 - 4, l: pitL + 16, w: 8, fx: 0, fz: -pitW / 2 - 25, fl: pitL + 100, fw: 50 },
        { x: 0, z: pitW / 2 + 4, l: pitL + 16, w: 8, fx: 0, fz: pitW / 2 + 25, fl: pitL + 100, fw: 50 },
        { x: -pitL / 2 - 4, z: 0, l: 8, w: pitW, fx: -pitL / 2 - 25, fz: 0, fl: 50, fw: pitW },
        { x: pitL / 2 + 4, z: 0, l: 8, w: pitW, fx: pitL / 2 + 25, fz: 0, fl: 50, fw: pitW },
      ];
      for (const s of angSides) {
        createBoxMm(group, s.l, 75, s.w, lm.gmsAngle, {
          x: mm(s.x),
          z: mm(s.z),
          y: mm(fglY - 37.5),
          label: 'GMS Angle Frame (75×50×5 mm, Detail X)',
          dimsMm: `${s.l} × ${s.w} × 75 mm`,
          materialName: 'GMS Angle + M8 Bolts @ 300 c/c',
        });
        createBoxMm(group, s.fl, 8, s.fw, lm.gmsAngle, {
          x: mm(s.fx),
          z: mm(s.fz),
          y: mm(fglY + 4),
          label: 'GMS Angle Flange Lip (50×5 mm, Detail X)',
          dimsMm: `${s.fl} × ${s.fw} × 5 mm`,
          materialName: 'GMS Angle + M8 Bolts @ 300 c/c',
        });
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

      // Back paving-unit footpath (-Z) & front kerb strip (+Z) at true 1:1 block scale
      createBoxMm(group, len, paveH, backFw, makeScaledPavingMat(mats.blockPaving, len, backFw), {
        y: mm(fglY - paveH / 2),
        z: mm(-pw / 2 - backFw / 2),
        label: 'Paving Unit Footway (H 5114C)',
        dimsMm: `${len} × ${backFw} × 60 mm`,
        materialName: 'Precast Concrete Paving Units',
      });
      createBoxMm(group, len, paveH, frontStrip, makeScaledPavingMat(mats.blockPaving, len, frontStrip), {
        y: mm(fglY - paveH / 2),
        z: mm(pw / 2 + frontStrip / 2),
        label: '330 mm Kerb-Side Paving Strip',
        dimsMm: `${len} × 330 × 60 mm`,
        materialName: 'Precast Concrete Paving Units',
      });

      // Concrete footings + 75×50×5 GMS angle frames (vertical leg + visible 50 mm flange) along both edges
      for (const side of [-1, 1]) {
        const edgeZ = side * (pw / 2 + 102.5);
        createBoxMm(group, len, 220, 205, mats.concreteExposed, {
          y: mm(fglY - paveH - 110),
          z: mm(edgeZ),
          isFooting: true,
          label: 'In-Situ Mass Concrete Frame Footing',
          dimsMm: `${len} × 205 × 220 mm`,
          materialName: 'Grade 20/20 Concrete (H 5146A)',
        });
        createBoxMm(group, len, 75, 8, lm.gmsAngle, {
          y: mm(fglY - 37.5),
          z: mm(side * (pw / 2 + 4)),
          label: 'GMS Angle Frame (75×50×5 mm)',
          dimsMm: `${len} × 8 × 75 mm`,
          materialName: 'GMS Angle (H 5145A Detail X)',
        });
        createBoxMm(group, len, 8, 50, lm.gmsAngle, {
          y: mm(fglY + 4),
          z: mm(side * (pw / 2 + 25)),
          label: 'GMS Angle Flange Lip (50×5 mm)',
          dimsMm: `${len} × 50 × 5 mm`,
          materialName: 'GMS Angle (H 5145A Detail X)',
        });
      }

      // K1 Kerb along road edge (+Z)
      addK1KerbRow(group, len, pw / 2 + frontStrip, fglY - 125, lm.kerbConc, '+Z');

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

      // 2 nos. 40×40×4 L-angle iron stakes (~1000 mm above ground, 250 mm extra stub)
      const angleShape = new THREE.Shape();
      angleShape.moveTo(0, 0);
      angleShape.lineTo(40, 0);
      angleShape.lineTo(40, 4);
      angleShape.lineTo(4, 4);
      angleShape.lineTo(4, 40);
      angleShape.lineTo(0, 40);
      angleShape.closePath();
      const sGeo = new THREE.ExtrudeGeometry(angleShape, { depth: mm(1120), bevelEnabled: false });
      sGeo.scale(mm(1), mm(1), 1);
      sGeo.rotateX(-Math.PI / 2);

      for (const side of [-1, 1]) {
        const stake = new THREE.Mesh(sGeo, lm.stakeSteel);
        stake.position.set(mm(side * offset - 20), 0, mm(-20));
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

        // Protective cushion cap at top of stake (Note 4)
        createBoxMm(group, 46, 22, 46, lm.rubberHose, {
          x: mm(side * offset),
          y: mm(1120),
          label: 'Stake Top Protective Cushion',
          dimsMm: '46 × 46 × 22 mm',
          materialName: 'Rubber Cushion',
        });
      }

      // Two Ø25 rubber hose collars + Ø5 rope ties at ~930 mm & ~1000 mm (offset heights per elevation)
      const tieHeights = [
        { side: -1, y: 1000 },
        { side: 1, y: 920 },
      ];
      for (const th of tieHeights) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(mm(trunkR + 12.5), mm(12.5), 10, 22),
          lm.rubberHose
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.set(0, mm(th.y), 0);
        tagObject(collar, 'Ø25 Rubber Garden Hose Cushion', `Ø25 mm`, 'Rubber Garden Hose');
        group.add(collar);

        const span = offset - trunkR - 12;
        createCylMm(group, 2.5, 2.5, span, lm.rope, {
          x: mm(th.side * (trunkR + 12 + span / 2)),
          y: mm(th.y),
          rz: Math.PI / 2,
          label: 'Ø5 Approved Rope Tie (H 5117A)',
          dimsMm: `Ø5 × ${Math.round(span)} mm`,
          materialName: 'Ø5 mm Approved Rope',
        });
      }

      return {
        group,
        summary: `H 5117A Tree Tie · 2× 40×40×4 stakes · Ø25 hose + Ø5 rope`,
        dimensionsMm: { length: offset * 2 + 40, width: trunkR * 2 + 50, height: 1350 },
      };
    },
  },
];
