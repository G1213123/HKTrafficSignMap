import * as THREE from 'three';
import { mm } from './geometryHelpers.js';

function hash2(a, b) {
  let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const _tmpColor = new THREE.Color();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _ab = new THREE.Vector3();

function computeBoxUv(v, nx, ny, nz, uvScale, uOff, vOff) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ay >= ax && ay >= az) {
    return [v[0] * uvScale + uOff, v[2] * uvScale + vOff];
  }
  if (ax >= ay && ax >= az) {
    return [v[2] * uvScale + uOff, v[1] * uvScale + vOff];
  }
  return [v[0] * uvScale + uOff, v[1] * uvScale + vOff];
}

function pushTri(pos, norm, col, uv, p0, p1, p2, rLin, gLin, bLin, uvScale = 2.2, uOff = 0, vOff = 0) {
  _vA.set(p0[0], p0[1], p0[2]);
  _vB.set(p1[0], p1[1], p1[2]);
  _vC.set(p2[0], p2[1], p2[2]);
  _cb.subVectors(_vC, _vB);
  _ab.subVectors(_vA, _vB);
  _cb.cross(_ab).normalize();
  const nx = _cb.x;
  const ny = _cb.y;
  const nz = _cb.z;

  const verts = [p0, p1, p2];
  for (let i = 0; i < 3; i++) {
    const v = verts[i];
    pos.push(v[0], v[1], v[2]);
    norm.push(nx, ny, nz);
    col.push(rLin, gLin, bLin);
    if (uv) {
      const [u, vv] = computeBoxUv(v, nx, ny, nz, uvScale, uOff, vOff);
      uv.push(u, vv);
    }
  }
}

function pushQuad(pos, norm, col, p0, p1, p2, p3, rLin, gLin, bLin, uv = null, uvScale = 2.2, uOff = 0, vOff = 0) {
  _vA.set(p0[0], p0[1], p0[2]);
  _vB.set(p1[0], p1[1], p1[2]);
  _vC.set(p2[0], p2[1], p2[2]);
  _cb.subVectors(_vC, _vB);
  _ab.subVectors(_vA, _vB);
  _cb.cross(_ab).normalize();
  const nx = _cb.x;
  const ny = _cb.y;
  const nz = _cb.z;

  const verts = [p0, p1, p2, p0, p2, p3];
  for (let i = 0; i < 6; i++) {
    const v = verts[i];
    pos.push(v[0], v[1], v[2]);
    norm.push(nx, ny, nz);
    col.push(rLin, gLin, bLin);
    if (uv) {
      const [u, vv] = computeBoxUv(v, nx, ny, nz, uvScale, uOff, vOff);
      uv.push(u, vv);
    }
  }
}

function finalizeVertexColoredGeo(pos, norm, col, uv = null) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uv && uv.length > 0) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function tagMesh(mesh, label, dimsMm, materialName) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.label = label;
  mesh.userData.dimsMm = dimsMm;
  mesh.userData.materialName = materialName;
  return mesh;
}

// ============================================================================
// PROCEDURAL NATURAL HONG KONG GRANITE & MORTAR TEXTURE SETS (SSR-SAFE)
// ============================================================================

let _graniteTextures = null;
let _mortarTextures = null;

function getNaturalGraniteTextures() {
  if (_graniteTextures) return _graniteTextures;
  if (typeof document === 'undefined') return null;

  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  // Neutral high-value base so per-stone vertex colors carry quarry hue cleanly
  cCtx.fillStyle = '#cfcbc4';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  // Deterministic PRNG for repeatable seamless granite crystals
  let seed = 24192;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Helper to draw seamlessly wrapped across 512x512 tile edges
  const wrapDraw = (ctx, x, y, r, drawFn) => {
    for (let dx = -1; dx <= 1; dx++) {
      const wx = x + dx * size;
      if (wx + r < 0 || wx - r > size) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const wy = y + dy * size;
        if (wy + r < 0 || wy - r > size) continue;
        drawFn(ctx, wx, wy);
      }
    }
  };

  // Layer 1: Subtle natural granite mineral clouding & weathered iron-buff patches
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 28 + rand() * 72;
    const warm = rand() > 0.45;
    const alpha = 0.045 + rand() * 0.06;
    const fill = warm ? `rgba(162, 144, 118, ${alpha})` : `rgba(110, 114, 118, ${alpha})`;
    wrapDraw(cCtx, x, y, rad, (ctx, wx, wy) => {
      const g = ctx.createRadialGradient(wx, wy, 2, wx, wy, rad);
      g.addColorStop(0, fill);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, wy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
    const bVal = Math.round(112 + rand() * 34);
    wrapDraw(bCtx, x, y, rad, (ctx, wx, wy) => {
      const g = ctx.createRadialGradient(wx, wy, 2, wx, wy, rad);
      g.addColorStop(0, `rgba(${bVal},${bVal},${bVal},0.16)`);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, wy, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Layer 2: Coarse mineral crystal clusters (quartz, orthoclase feldspar, plagioclase)
  for (let i = 0; i < 7500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2.0 + rand() * 5.2;
    const h = 1.6 + rand() * 4.4;
    const ang = rand() * Math.PI;
    const pick = rand();

    let colStr;
    let bumpVal;
    let roughVal;
    if (pick < 0.28) {
      // Translucent pale quartz crystal
      const v = Math.round(220 + rand() * 28);
      colStr = `rgba(${v},${v - 2},${v - 6},0.55)`;
      bumpVal = Math.round(145 + rand() * 55);
      roughVal = Math.round(145 + rand() * 40); // slight mineral sparkle
    } else if (pick < 0.56) {
      // Hong Kong pinkish-buff feldspar grain
      const v = Math.round(196 + rand() * 26);
      colStr = `rgba(${v},${v - 9},${v - 21},0.52)`;
      bumpVal = Math.round(125 + rand() * 45);
      roughVal = Math.round(195 + rand() * 35);
    } else if (pick < 0.80) {
      // Medium cool grey matrix grain
      const v = Math.round(142 + rand() * 36);
      colStr = `rgba(${v},${v},${v + 2},0.48)`;
      bumpVal = Math.round(88 + rand() * 45);
      roughVal = Math.round(215 + rand() * 30);
    } else {
      // Dark biotite mica & hornblende specks (signature natural granite salt-and-pepper)
      const v = Math.round(40 + rand() * 46);
      colStr = `rgba(${v},${v + 1},${v + 3},0.72)`;
      bumpVal = Math.round(52 + rand() * 42);
      roughVal = Math.round(135 + rand() * 50); // biotite glint
    }

    const drawCrystal = (ctx, wx, wy, style) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(ang);
      ctx.fillStyle = style;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    };
    const rBound = Math.max(w, h);
    wrapDraw(cCtx, x, y, rBound, (ctx, wx, wy) => drawCrystal(ctx, wx, wy, colStr));
    wrapDraw(bCtx, x, y, rBound, (ctx, wx, wy) => drawCrystal(ctx, wx, wy, `rgba(${bumpVal},${bumpVal},${bumpVal},0.42)`));
    wrapDraw(rCtx, x, y, rBound, (ctx, wx, wy) => drawCrystal(ctx, wx, wy, `rgba(${roughVal},${roughVal},${roughVal},0.45)`));
  }

  // Layer 3: Fine granite salt-and-pepper micro-speckle (dark biotite + bright quartz flecks)
  for (let i = 0; i < 16000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const t = rand();
    if (t < 0.34) {
      const v = Math.round(26 + rand() * 38);
      cCtx.fillStyle = `rgba(${v},${v},${v + 2},0.68)`;
      bCtx.fillStyle = `rgba(62,62,62,0.45)`;
    } else if (t < 0.68) {
      const v = Math.round(225 + rand() * 26);
      cCtx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.52)`;
      bCtx.fillStyle = `rgba(196,196,196,0.42)`;
    } else {
      const v = Math.round(138 + rand() * 42);
      cCtx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.45)`;
      bCtx.fillStyle = `rgba(115,115,115,0.35)`;
    }
    cCtx.fillRect(x, y, s, s);
    bCtx.fillRect(x, y, s, s);
  }

  // Layer 4: Subtle fractured cleavage lines / chisel marks in bump & albedo
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 38;
    const ang = (rand() - 0.5) * 0.45 + (rand() > 0.5 ? 0 : Math.PI * 0.5);
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    cCtx.strokeStyle = rand() > 0.5 ? 'rgba(65,62,58,0.12)' : 'rgba(245,242,235,0.11)';
    cCtx.lineWidth = 1 + rand() * 1.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x2, y2);
    cCtx.stroke();

    bCtx.strokeStyle = rand() > 0.5 ? 'rgba(55,55,55,0.22)' : 'rgba(205,205,205,0.22)';
    bCtx.lineWidth = 1.5 + rand() * 2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  _graniteTextures = {
    map: configure(colCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false),
  };
  return _graniteTextures;
}

function getGraniteMortarTextures() {
  if (_mortarTextures) return _mortarTextures;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');
  ctx.fillStyle = '#6f6c64';
  ctx.fillRect(0, 0, size, size);

  let seed = 8831;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.round(78 + rand() * 58);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 7},0.55)`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  _mortarTextures = { map };
  return _mortarTextures;
}

function createNaturalGraniteMaterial(materialName, bumpScale = 0.014, roughness = 0.88) {
  const tex = getNaturalGraniteTextures();
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: tex?.map || null,
    bumpMap: tex?.bumpMap || null,
    bumpScale,
    roughnessMap: tex?.roughnessMap || null,
    roughness,
    metalness: 0.04,
    userData: { materialLabel: materialName },
  });
}

function createMortarMaterial(materialName = '1:3 Cement-Sand Mortar') {
  const tex = getGraniteMortarTextures();
  return new THREE.MeshStandardMaterial({
    map: tex?.map || null,
    color: tex ? 0xffffff : 0x6f6c64,
    roughness: 0.98,
    metalness: 0.0,
    userData: { materialLabel: materialName },
  });
}

/**
 * Extrudes a 2D profile specified in exact world (Z, Y) millimeter coordinates
 * symmetrically along X in [-lenMm/2, +lenMm/2]. No coordinate sign flips!
 */
export function createExtrudedZYProfileMm(
  parent,
  ptsZYMm,
  lenMm,
  material,
  { name = '', label = '', dimsMm = '', materialName = '', isFooting = false } = {}
) {
  const shape = new THREE.Shape();
  shape.moveTo(mm(ptsZYMm[0][0]), mm(ptsZYMm[0][1]));
  for (let i = 1; i < ptsZYMm.length; i++) {
    shape.lineTo(mm(ptsZYMm[i][0]), mm(ptsZYMm[i][1]));
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(lenMm),
    bevelEnabled: false,
  });
  // rotateY(-PI/2): (x, y, z) -> (-z, y, +x), so shape X becomes world +Z!
  geo.rotateY(-Math.PI / 2);
  geo.translate(mm(lenMm / 2), 0, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = !isFooting;
  mesh.receiveShadow = true;
  if (isFooting) mesh.userData.isFooting = true;
  if (name) mesh.name = name;
  mesh.userData.label = label || name || 'Element';
  mesh.userData.dimsMm = dimsMm || '';
  mesh.userData.materialName = materialName || material?.userData?.materialLabel || 'Standard HyD Material';
  parent.add(mesh);
  return mesh;
}

/**
 * Appends a single top-chamfered paving block [x0..x1] x [z0..z1] with optional crossfall slope.
 * Top surface at z is yTopBase + (z - zSlopeRef) * slopeYPerZ.
 */
function appendChamferedPaver(
  pos,
  norm,
  col,
  x0Mm,
  x1Mm,
  z0Mm,
  z1Mm,
  thkMm,
  chamferMm,
  yTopBaseMm,
  zSlopeRefMm,
  slopeYPerZ,
  rgb
) {
  const wMm = x1Mm - x0Mm;
  const dMm = z1Mm - z0Mm;
  if (wMm < 8 || dMm < 8) return;

  const ch = Math.min(chamferMm, wMm * 0.28, dMm * 0.28, thkMm * 0.25);

  const yTop = (z) => yTopBaseMm + (z - zSlopeRefMm) * slopeYPerZ;
  const x0 = mm(x0Mm);
  const x1 = mm(x1Mm);
  const z0 = mm(z0Mm);
  const z1 = mm(z1Mm);
  const xi0 = mm(x0Mm + ch);
  const xi1 = mm(x1Mm - ch);
  const zi0 = mm(z0Mm + ch);
  const zi1 = mm(z1Mm - ch);

  const yb0 = mm(yTop(z0Mm) - thkMm);
  const yb1 = mm(yTop(z1Mm) - thkMm);
  const ym0 = mm(yTop(z0Mm) - ch);
  const ym1 = mm(yTop(z1Mm) - ch);
  const yt0 = mm(yTop(z0Mm + ch));
  const yt1 = mm(yTop(z1Mm - ch));

  _tmpColor.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  const rL = _tmpColor.r;
  const gL = _tmpColor.g;
  const bL = _tmpColor.b;

  const b00 = [x0, yb0, z0];
  const b10 = [x1, yb0, z0];
  const b11 = [x1, yb1, z1];
  const b01 = [x0, yb1, z1];
  const m00 = [x0, ym0, z0];
  const m10 = [x1, ym0, z0];
  const m11 = [x1, ym1, z1];
  const m01 = [x0, ym1, z1];
  const t00 = [xi0, yt0, zi0];
  const t10 = [xi1, yt0, zi0];
  const t11 = [xi1, yt1, zi1];
  const t01 = [xi0, yt1, zi1];

  pushQuad(pos, norm, col, b00, b10, b11, b01, rL, gL, bL); // Bottom (-Y)
  pushQuad(pos, norm, col, t01, t11, t10, t00, rL, gL, bL); // Top (+Y)
  pushQuad(pos, norm, col, b01, b11, m11, m01, rL, gL, bL); // +Z
  pushQuad(pos, norm, col, b10, b00, m00, m10, rL, gL, bL); // -Z
  pushQuad(pos, norm, col, b11, b10, m10, m11, rL, gL, bL); // +X
  pushQuad(pos, norm, col, b00, b01, m01, m00, rL, gL, bL); // -X
  pushQuad(pos, norm, col, m01, m11, t11, t01, rL, gL, bL); // +Z bevel
  pushQuad(pos, norm, col, m10, m00, t00, t10, rL, gL, bL); // -Z bevel
  pushQuad(pos, norm, col, m11, m10, t10, t11, rL, gL, bL); // +X bevel
  pushQuad(pos, norm, col, m00, m01, t01, t00, rL, gL, bL); // -X bevel
}

/**
 * Builds a real 3D concrete paving block footway (H 5114C 200x100mm blocks in 90° herringbone
 * or stretcher bond, with chamfered top edges, per-block tone variation, and recessed joint sand).
 */
export function addPavingBlockFootwayMm(
  parent,
  {
    xMinMm,
    xMaxMm,
    zMinMm,
    zMaxMm,
    topYMm,
    thicknessMm = 60,
    zSlopeRefMm = 0,
    slopeYPerZ = 0,
    pattern = 'herringbone',
    baseRgb = [148, 151, 156],
    jointGapMm = 2.5,
    chamferMm = 4.5,
    borderEdges = [],
    includeJointSand = true,
    name = 'paving_block_footway',
    label = '60 mm Concrete Paving Units (H 5114C)',
    dimsMm = '',
    materialName = 'Precast Concrete Paving Units (200×100 mm, 90° Herringbone)',
  }
) {
  const pos = [];
  const norm = [];
  const col = [];
  const halfGap = jointGapMm / 2;
  const mod = 100;

  let inX0 = xMinMm;
  let inX1 = xMaxMm;
  let inZ0 = zMinMm;
  let inZ1 = zMaxMm;
  const hasBorder = (edge) => borderEdges.includes(edge);

  // Rearrange border course width (100..199.9 mm soldier course when remainder exists)
  // so the inner herringbone/stretcher field spans an exact multiple of 100 mm and
  // NO cut paver is ever narrower than half length (100 mm nominal).
  const modRem = (v) => {
    const r = ((v % mod) + mod) % mod;
    return r < 1 || mod - r < 1 ? 0 : r;
  };

  if (zMaxMm - zMinMm > 260) {
    const remZ = modRem(zMaxMm - zMinMm);
    if (hasBorder('zMin') && hasBorder('zMax')) {
      inZ0 += mod + remZ;
      inZ1 -= mod;
    } else if (hasBorder('zMin')) {
      inZ0 += mod + remZ;
    } else if (hasBorder('zMax')) {
      inZ1 -= mod + remZ;
    }
  }
  if (xMaxMm - xMinMm > 260) {
    const remX = modRem(xMaxMm - xMinMm);
    if (hasBorder('xMin') && hasBorder('xMax')) {
      inX0 += mod + remX;
      inX1 -= mod;
    } else if (hasBorder('xMin')) {
      inX0 += mod + remX;
    } else if (hasBorder('xMax')) {
      inX1 -= mod + remX;
    }
  }

  const blockColor = (seedA, seedB) => {
    const h1 = hash2(seedA, seedB);
    const h2 = hash2(seedB + 17, seedA - 31);
    const lum = Math.round((h1 - 0.5) * 24);
    const warm = Math.round((h2 - 0.5) * 6);
    return [
      Math.min(242, Math.max(40, baseRgb[0] + lum + warm)),
      Math.min(242, Math.max(40, baseRgb[1] + lum)),
      Math.min(242, Math.max(40, baseRgb[2] + lum - warm)),
    ];
  };

  const emitClippedBlock = (bx0, bx1, bz0, bz1, clipX0, clipX1, clipZ0, clipZ1, seedA, seedB) => {
    const cx0 = Math.max(bx0, clipX0);
    const cx1 = Math.min(bx1, clipX1);
    const cz0 = Math.max(bz0, clipZ0);
    const cz1 = Math.min(bz1, clipZ1);
    if (cx1 - cx0 < 12 || cz1 - cz0 < 12) return;

    const gx0 = cx0 > xMinMm + 0.5 ? cx0 + halfGap : cx0 + 0.5;
    const gx1 = cx1 < xMaxMm - 0.5 ? cx1 - halfGap : cx1 - 0.5;
    const gz0 = cz0 > zMinMm + 0.5 ? cz0 + halfGap : cz0 + 0.5;
    const gz1 = cz1 < zMaxMm - 0.5 ? cz1 - halfGap : cz1 - 0.5;

    appendChamferedPaver(
      pos,
      norm,
      col,
      gx0,
      gx1,
      gz0,
      gz1,
      thicknessMm,
      chamferMm,
      topYMm,
      zSlopeRefMm,
      slopeYPerZ,
      blockColor(seedA, seedB)
    );
  };

  const emitHorizontalBorder = (z0, z1, rowSeed) => {
    // Use 100 mm-wide soldier blocks whenever the border absorbs a remainder (>105 mm),
    // or classic 200 mm-wide header/stretcher blocks at standard 100 mm width.
    const stepX = z1 - z0 > 105 ? mod : mod * 2;
    const cols = Math.ceil((xMaxMm - xMinMm) / stepX);
    for (let c = 0; c < cols; c++) {
      const bx0 = xMinMm + c * stepX;
      emitClippedBlock(bx0, bx0 + stepX, z0, z1, xMinMm, xMaxMm, z0, z1, c * 19 + 3, rowSeed);
    }
  };
  const emitVerticalBorder = (x0, x1, colSeed) => {
    const stepZ = x1 - x0 > 105 ? mod : mod * 2;
    const rows = Math.ceil((inZ1 - inZ0) / stepZ);
    for (let r = 0; r < rows; r++) {
      const bz0 = inZ0 + r * stepZ;
      emitClippedBlock(x0, x1, bz0, bz0 + stepZ, x0, x1, inZ0, inZ1, colSeed, r * 19 + 7);
    }
  };
  if (inZ0 > zMinMm) emitHorizontalBorder(zMinMm, inZ0, 911);
  if (inZ1 < zMaxMm) emitHorizontalBorder(inZ1, zMaxMm, 977);
  if (inX0 > xMinMm) emitVerticalBorder(xMinMm, inX0, 823);
  if (inX1 < xMaxMm) emitVerticalBorder(inX1, xMaxMm, 887);

  // Anchor the inner paving grid cleanly to (inX0, inZ0) so border joints never create slivers
  const originX = inX0;
  const originZ = inZ0;
  const nCols = Math.ceil((inX1 - originX) / mod);
  const nRows = Math.ceil((inZ1 - originZ) / mod);

  if (pattern === 'stretcher') {
    for (let r = 0; r < nRows; r++) {
      const xShift = (r & 1) !== 0 ? mod : 0;
      const bz0 = originZ + r * mod;
      const cStart = xShift > 0 ? -1 : 0;
      for (let c = cStart; c < Math.ceil((inX1 - originX - xShift) / (mod * 2)) + 1; c++) {
        const bx0 = originX + c * mod * 2 + xShift;
        emitClippedBlock(bx0, bx0 + mod * 2, bz0, bz0 + mod, inX0, inX1, inZ0, inZ1, c * 13 + 7, r * 29 + 3);
      }
    }
  } else {
    for (let r = -2; r <= nRows + 1; r++) {
      for (let c = -2; c <= nCols + 1; c++) {
        const m = ((c + r) % 4 + 4) % 4;
        if (m === 0) {
          emitClippedBlock(
            originX + c * mod,
            originX + (c + 2) * mod,
            originZ + r * mod,
            originZ + (r + 1) * mod,
            inX0,
            inX1,
            inZ0,
            inZ1,
            c * 17 + 5,
            r * 31 + 11
          );
        } else if (m === 2) {
          emitClippedBlock(
            originX + c * mod,
            originX + (c + 1) * mod,
            originZ + r * mod,
            originZ + (r + 2) * mod,
            inX0,
            inX1,
            inZ0,
            inZ1,
            c * 23 + 19,
            r * 37 + 13
          );
        }
      }
    }
  }

  const lenMm = Math.round(xMaxMm - xMinMm);
  const widMm = Math.round(zMaxMm - zMinMm);
  const geo = finalizeVertexColoredGeo(pos, norm, col);
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    userData: { materialLabel: materialName },
  });
  const mesh = new THREE.Mesh(geo, paverMat);
  mesh.name = name;
  tagMesh(mesh, label, dimsMm || `${lenMm} × ${widMm} × ${thicknessMm} mm`, materialName);
  parent.add(mesh);

  if (includeJointSand) {
    const sandRecess = Math.min(chamferMm + 2.5, thicknessMm * 0.25);
    const sandInset = 1.5;
    const sandPts = [
      [zMinMm + sandInset, topYMm + (zMinMm + sandInset - zSlopeRefMm) * slopeYPerZ - thicknessMm],
      [zMaxMm - sandInset, topYMm + (zMaxMm - sandInset - zSlopeRefMm) * slopeYPerZ - thicknessMm],
      [zMaxMm - sandInset, topYMm + (zMaxMm - sandInset - zSlopeRefMm) * slopeYPerZ - sandRecess],
      [zMinMm + sandInset, topYMm + (zMinMm + sandInset - zSlopeRefMm) * slopeYPerZ - sandRecess],
    ];
    const sandShape = new THREE.Shape();
    sandShape.moveTo(mm(sandPts[0][0]), mm(sandPts[0][1]));
    for (let i = 1; i < 4; i++) sandShape.lineTo(mm(sandPts[i][0]), mm(sandPts[i][1]));
    sandShape.closePath();
    const sandLen = Math.max(10, lenMm - sandInset * 2);
    const sandGeo = new THREE.ExtrudeGeometry(sandShape, { depth: mm(sandLen), bevelEnabled: false });
    sandGeo.rotateY(-Math.PI / 2);
    sandGeo.translate(mm((xMinMm + xMaxMm) / 2 + sandLen / 2), 0, 0);
    const jointSandMat = new THREE.MeshStandardMaterial({
      color: 0x484b4f,
      roughness: 0.98,
      metalness: 0.0,
      userData: { materialLabel: 'Fine Jointing Sand (H 5114C)' },
    });
    const sandMesh = new THREE.Mesh(sandGeo, jointSandMat);
    sandMesh.receiveShadow = true;
    sandMesh.castShadow = false;
    sandMesh.name = `${name}_joint_sand`;
    sandMesh.userData.label = 'Fine Jointing Sand';
    sandMesh.userData.dimsMm = `${lenMm} × ${widMm} × ${Math.round(thicknessMm - sandRecess)} mm`;
    sandMesh.userData.materialName = 'Fine Silica Jointing Sand (2–3 mm joints)';
    parent.add(sandMesh);
  }

  return mesh;
}

// ============================================================================
// REAL 3D NATURAL HONG KONG GRANITE MASONRY BUILDERS (G.S. Clause 24.192)
// ============================================================================

// Authentic light-to-medium Hong Kong natural granite palette (pale quartz, warm feldspar buff, soft light grey — no dark grey)
const GRANITE_PALETTE = [
  [196, 190, 178], // pale warm HK granite
  [186, 182, 174], // light neutral silver-buff granite
  [192, 179, 162], // warm pinkish-buff feldspar granite
  [178, 175, 168], // soft light-grey quartz granite
  [188, 180, 167], // classic dressed HK granite
  [182, 172, 156], // light golden-buff granite
  [198, 193, 185], // bright pale quartz-rich granite
];

function pickGraniteRgb(courseIdx, blockIdx) {
  const h1 = hash2(courseIdx * 43 + 7, blockIdx * 19 + 13);
  const h2 = hash2(blockIdx * 31 + 5, courseIdx * 29 + 11);
  const h3 = hash2(courseIdx * 71 + blockIdx * 11, blockIdx * 17 + 3);
  const base = GRANITE_PALETTE[Math.floor(h1 * GRANITE_PALETTE.length) % GRANITE_PALETTE.length];
  const lum = Math.round((h2 - 0.5) * 14);
  const tint = Math.round((h3 - 0.5) * 8);
  return [
    Math.min(216, Math.max(162, base[0] + lum + tint)),
    Math.min(212, Math.max(158, base[1] + lum)),
    Math.min(208, Math.max(148, base[2] + lum - tint)),
  ];
}

/**
 * Evaluates a rich, non-uniform, per-stone randomized rock-cleavage height profile
 * across normalized stone face coordinates (tx, ty) in [0, 1].
 * Combines a per-stone tilted cleavage plane, off-center granite boss/lump,
 * secondary random hollow/chip, and high-frequency per-vertex unevenness so no
 * two stones share a repetitive horizontal pillow ridge.
 */
function sampleGraniteSurfaceReliefMm(tx, ty, ix, iy, nx, ny, courseIdx, blockIdx, maxReliefMm) {
  const isEdgeX = ix === 0 || ix === nx;
  const isEdgeY = iy === 0 || iy === ny;
  const isBorder = isEdgeX || isEdgeY;
  const stoneKey = courseIdx * 193 + blockIdx * 59 + 17;

  if (isBorder) {
    // Irregular hand-pitched perimeter margin sitting recessed near the mortar line
    const edgeWave = (hash2(stoneKey + ix * 17, iy * 31 + blockIdx) - 0.5) * 6.5;
    return -4.5 + edgeWave;
  }

  // Per-stone randomized quarry character (some flatter split blocks, some bold chunky bosses)
  const stoneBoldness = 0.52 + hash2(stoneKey, 7) * 0.92;
  const tiltX = (hash2(stoneKey, 13) - 0.5) * 1.15;
  const tiltY = (hash2(stoneKey, 29) - 0.5) * 1.15;

  // Off-center primary granite lump + secondary random boss/hollow
  const peakX = 0.18 + hash2(stoneKey, 43) * 0.64;
  const peakY = 0.18 + hash2(stoneKey, 61) * 0.64;
  const dPeak = Math.hypot((tx - peakX) * 1.15, (ty - peakY) * 1.35);
  const primaryLump = Math.max(0, 1 - dPeak * 1.25);

  const secX = 0.15 + hash2(stoneKey, 79) * 0.70;
  const secY = 0.15 + hash2(stoneKey, 97) * 0.70;
  const secSign = hash2(stoneKey, 113) > 0.48 ? 1 : -0.75; // random secondary ridge or chipped hollow
  const dSec = Math.hypot((tx - secX) * 1.5, (ty - secY) * 1.6);
  const secondaryFeat = secSign * Math.max(0, 1 - dSec * 1.55) * 0.55;

  // Smooth edge falloff only very close to the perimeter so center stays varied, not domed
  const edgeFade = Math.min(1, Math.sin(tx * Math.PI) * 1.55) * Math.min(1, Math.sin(ty * Math.PI) * 1.55);

  // Per-vertex irregular fracture / spall unevenness
  const vNoise = (hash2(stoneKey + ix * 41 + iy * 13, iy * 89 + ix * 23) - 0.45) * 0.95;

  // Tilted cleavage plane contribution
  const plane = (tx - 0.5) * tiltX + (ty - 0.5) * tiltY;

  const combined = (0.38 + primaryLump * 0.62 + secondaryFeat + plane * 0.48 + vNoise * 0.55) * edgeFade * stoneBoldness;
  return Math.max(-1.5, Math.min(maxReliefMm * 1.55, combined * maxReliefMm));
}

/**
 * Appends a single rock-faced / hand-dressed natural granite block [x0..x1] x [y0..y1] x [z0..z1].
 * The exposed front face (+Z) is subdivided into an irregular cleaved granite facet grid with
 * per-stone asymmetric cleavage planes, off-center bosses/hollows, and random per-vertex unevenness.
 */
function appendRockFacedGraniteBlock(
  pos,
  norm,
  col,
  uv,
  x0Mm,
  x1Mm,
  y0Mm,
  y1Mm,
  z0Mm,
  z1Mm,
  {
    courseIdx = 0,
    blockIdx = 0,
    marginMm = 8,
    maxReliefMm = 12,
    rgb = [150, 146, 138],
  }
) {
  const wMm = x1Mm - x0Mm;
  const hMm = y1Mm - y0Mm;
  const dMm = z1Mm - z0Mm;
  if (wMm < 18 || hMm < 18 || dMm < 18) return;

  const uvScale = 2.4; // ~415 mm granite crystal tile repeat
  const uOff = hash2(courseIdx * 89 + blockIdx * 13, 41) * 3.7;
  const vOff = hash2(blockIdx * 67 + courseIdx * 23, 97) * 3.7;
  const stoneKey = courseIdx * 193 + blockIdx * 59 + 17;

  _tmpColor.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  const rL = _tmpColor.r;
  const gL = _tmpColor.g;
  const bL = _tmpColor.b;

  const mg = Math.min(marginMm, wMm * 0.16, hMm * 0.18);
  const zBack = mm(z0Mm);
  const zShoulder = mm(z1Mm - Math.min(7, dMm * 0.12));

  // Denser irregular grid (4–6 cols × 3–4 rows) breaks up uniform horizontal ridges completely
  const nx = wMm > 340 ? 6 : wMm > 240 ? 5 : 4;
  const ny = hMm > 118 ? 4 : 3;
  const cellW = wMm / nx;
  const cellH = hMm / ny;
  const grid = [];

  for (let iy = 0; iy <= ny; iy++) {
    const row = [];
    const ty = iy / ny;
    for (let ix = 0; ix <= nx; ix++) {
      const tx = ix / nx;
      const isEdgeX = ix === 0 || ix === nx;
      const isEdgeY = iy === 0 || iy === ny;

      let pxMm = x0Mm + tx * wMm;
      let pyMm = y0Mm + ty * hMm;

      // Strong in-plane vertex jitter so facet lines run organically at random angles (never neat rows)
      if (!isEdgeX) {
        pxMm += (hash2(stoneKey + ix * 37, iy * 71 + 3) - 0.5) * cellW * 0.58;
      } else {
        // Subtle hand-chiseled irregularity along left/right stone edges
        pxMm += (ix === 0 ? 1 : -1) * hash2(stoneKey + iy * 19, ix * 53 + 7) * Math.min(4.5, mg * 0.55);
      }
      if (!isEdgeY) {
        pyMm += (hash2(stoneKey + iy * 43, ix * 67 + 11) - 0.5) * cellH * 0.58;
      } else {
        // Subtle hand-chiseled irregularity along top/bottom mortar edges
        pyMm += (iy === 0 ? 1 : -1) * hash2(stoneKey + ix * 23, iy * 47 + 5) * Math.min(4.0, mg * 0.5);
      }

      const relMm = sampleGraniteSurfaceReliefMm(tx, ty, ix, iy, nx, ny, courseIdx, blockIdx, maxReliefMm);
      const pzMm = z1Mm + relMm;

      row.push([mm(pxMm), mm(pyMm), mm(pzMm)]);
    }
    grid.push(row);
  }

  // Emit faceted rock-faced front surface (+Z)
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const p00 = grid[iy][ix];
      const p10 = grid[iy][ix + 1];
      const p11 = grid[iy + 1][ix + 1];
      const p01 = grid[iy + 1][ix];
      // Alternate diagonal cleavage direction deterministically so facets look naturally fractured
      const flipDiag = hash2(courseIdx * 47 + ix, blockIdx * 83 + iy) > 0.5;
      if (flipDiag) {
        pushTri(pos, norm, col, uv, p00, p10, p11, rL, gL, bL, uvScale, uOff, vOff);
        pushTri(pos, norm, col, uv, p00, p11, p01, rL, gL, bL, uvScale, uOff, vOff);
      } else {
        pushTri(pos, norm, col, uv, p00, p10, p01, rL, gL, bL, uvScale, uOff, vOff);
        pushTri(pos, norm, col, uv, p10, p11, p01, rL, gL, bL, uvScale, uOff, vOff);
      }
    }
  }

  // Back flat quad (-Z) + 4 side rim quads connecting back corners cleanly to front perimeter vertices
  const b00 = [mm(x0Mm), mm(y0Mm), zBack];
  const b10 = [mm(x1Mm), mm(y0Mm), zBack];
  const b11 = [mm(x1Mm), mm(y1Mm), zBack];
  const b01 = [mm(x0Mm), mm(y1Mm), zBack];

  // Back face (-Z)
  pushQuad(pos, norm, col, b10, b00, b01, b11, rL, gL, bL, uv, uvScale, uOff, vOff);

  // Connect outer ring of rock-faced front perimeter back to rectangular shoulder & back plane
  const sRowBot = [];
  const sRowTop = [];
  for (let ix = 0; ix <= nx; ix++) {
    const t = ix / nx;
    const x = mm(x0Mm + t * wMm);
    sRowBot.push([x, mm(y0Mm), zShoulder]);
    sRowTop.push([x, mm(y1Mm), zShoulder]);
  }
  const sColLeft = [];
  const sColRight = [];
  for (let iy = 0; iy <= ny; iy++) {
    const t = iy / ny;
    const y = mm(y0Mm + t * hMm);
    sColLeft.push([mm(x0Mm), y, zShoulder]);
    sColRight.push([mm(x1Mm), y, zShoulder]);
  }

  // 4 outer stone body sides (back to shoulder)
  pushQuad(pos, norm, col, sRowTop[0], sRowTop[nx], b11, b01, rL, gL, bL, uv, uvScale, uOff, vOff); // +Y top
  pushQuad(pos, norm, col, b00, b10, sRowBot[nx], sRowBot[0], rL, gL, bL, uv, uvScale, uOff, vOff); // -Y bottom
  pushQuad(pos, norm, col, sColRight[0], b10, b11, sColRight[ny], rL, gL, bL, uv, uvScale, uOff, vOff); // +X right
  pushQuad(pos, norm, col, b00, sColLeft[0], sColLeft[ny], b01, rL, gL, bL, uv, uvScale, uOff, vOff); // -X left

  // Pitch bevels linking shoulder perimeter to rock-faced perimeter ring (watertight!)
  for (let ix = 0; ix < nx; ix++) {
    // Bottom pitch bevel
    pushQuad(pos, norm, col, sRowBot[ix], sRowBot[ix + 1], grid[0][ix + 1], grid[0][ix], rL, gL, bL, uv, uvScale, uOff, vOff);
    // Top pitch bevel
    pushQuad(pos, norm, col, grid[ny][ix], grid[ny][ix + 1], sRowTop[ix + 1], sRowTop[ix], rL, gL, bL, uv, uvScale, uOff, vOff);
  }
  for (let iy = 0; iy < ny; iy++) {
    // Right pitch bevel (+X)
    pushQuad(pos, norm, col, sColRight[iy], sColRight[iy + 1], grid[iy + 1][nx], grid[iy][nx], rL, gL, bL, uv, uvScale, uOff, vOff);
    // Left pitch bevel (-X)
    pushQuad(pos, norm, col, grid[iy][0], grid[iy + 1][0], sColLeft[iy + 1], sColLeft[iy], rL, gL, bL, uv, uvScale, uOff, vOff);
  }
}

/**
 * Splits a horizontal wall length [-lenMm/2, +lenMm/2] into natural staggered granite block spans.
 */
function splitCourseSpans(lenMm, courseIdx, minBlockMm = 190, maxBlockMm = 430, jointMm = 11) {
  const halfL = lenMm / 2;
  const spans = [];
  const staggerFracs = [1.0, 0.48, 0.74, 0.36, 0.85, 0.58];
  const firstFrac = staggerFracs[courseIdx % staggerFracs.length];
  let cur = -halfL;
  let idx = 0;
  while (cur < halfL - 5) {
    const h = hash2(courseIdx * 97 + 13, idx * 53 + 7);
    let w = minBlockMm + h * (maxBlockMm - minBlockMm);
    if (idx === 0) w = Math.max(135, w * firstFrac);
    const remaining = halfL - cur;
    if (remaining < minBlockMm * 1.15) {
      spans.push([cur, halfL, idx]);
      break;
    }
    if (remaining - w < minBlockMm * 0.7) {
      w = remaining / 2;
    }
    const next = Math.min(halfL, cur + w);
    spans.push([cur, next - jointMm, idx]);
    cur = next;
    idx++;
  }
  return spans;
}

/**
 * Computes natural slightly varied course heights summing exactly to totalH.
 */
function computeVariedCourseBounds(yBotMm, yTopMm, courseTargetMm) {
  const totalH = yTopMm - yBotMm;
  const numCourses = Math.max(2, Math.round(totalH / courseTargetMm));
  const weights = [];
  let sumW = 0;
  for (let c = 0; c < numCourses; c++) {
    // Natural stone courses slightly heavier near bottom, varied ±14%
    const bottomBias = 1.08 - (c / Math.max(1, numCourses - 1)) * 0.14;
    const jit = 0.90 + hash2(c * 41 + 19, numCourses * 13) * 0.22;
    const w = bottomBias * jit;
    weights.push(w);
    sumW += w;
  }
  const bounds = [];
  let curY = yBotMm;
  for (let c = 0; c < numCourses; c++) {
    const h = (weights[c] / sumW) * totalH;
    const nextY = c === numCourses - 1 ? yTopMm : curY + h;
    bounds.push([curY, nextY]);
    curY = nextY;
  }
  return bounds;
}

/**
 * Builds a real 3D coursed natural granite masonry wall (or facing) with rock-faced split
 * granite blocks, crystalline granite textures + bump/roughness maps, and recessed gritty mortar.
 */
export function addCoursedStoneWallMm(
  parent,
  {
    lenMm,
    yBotMm,
    yTopMm,
    zBackMm,
    zFrontMm,
    courseTargetMm = 122,
    jointMm = 11,
    mortarRecessFrontMm = 14,
    mortarRecessBackMm = 0,
    maxReliefMm = 11,
    name = 'stone_masonry_wall',
    label = 'Natural Granite Stone Masonry Wall (G.S. Clause 24.192)',
    dimsMm = '',
    materialName = 'Natural Rock-Faced Granite Units + 1:3 Cement Mortar',
  }
) {
  const totalH = yTopMm - yBotMm;
  const depthMm = zFrontMm - zBackMm;
  const courseBounds = computeVariedCourseBounds(yBotMm, yTopMm, courseTargetMm);
  const numCourses = courseBounds.length;

  const pos = [];
  const norm = [];
  const col = [];
  const uv = [];

  for (let c = 0; c < numCourses; c++) {
    const [rawY0, rawY1] = courseBounds[c];
    const cy0 = rawY0 + (c === 0 ? 0 : jointMm * 0.5);
    const cy1 = rawY1 - (c === numCourses - 1 ? 0 : jointMm * 0.5);
    const spans = splitCourseSpans(lenMm, c, 195, 430, jointMm);

    for (const [sx0, sx1, bIdx] of spans) {
      const rgb = pickGraniteRgb(c, bIdx);
      const stoneRelief = maxReliefMm * (0.65 + hash2(c * 23 + bIdx, bIdx * 41 + 5) * 0.55);
      appendRockFacedGraniteBlock(pos, norm, col, uv, sx0, sx1, cy0, cy1, zBackMm, zFrontMm, {
        courseIdx: c,
        blockIdx: bIdx,
        marginMm: 8,
        maxReliefMm: stoneRelief,
        rgb,
      });
    }
  }

  const geo = finalizeVertexColoredGeo(pos, norm, col, uv);
  const stoneMat = createNaturalGraniteMaterial(materialName, 0.015, 0.88);
  const stoneMesh = new THREE.Mesh(geo, stoneMat);
  stoneMesh.name = name;
  tagMesh(
    stoneMesh,
    label,
    dimsMm || `${Math.round(lenMm)} × ${Math.round(depthMm)} × ${Math.round(totalH)} mm (${numCourses} courses)`,
    materialName
  );
  parent.add(stoneMesh);

  // Recessed gritty 1:3 cement-sand mortar core/bed
  const mZBack = zBackMm + mortarRecessBackMm;
  const mZFront = Math.max(mZBack + 12, zFrontMm - mortarRecessFrontMm);
  const mDepth = mZFront - mZBack;
  const mortarMat = createMortarMaterial('1:3 Cement-Sand Mortar');
  const mGeo = new THREE.BoxGeometry(mm(lenMm - 4), mm(totalH - 2), mm(mDepth));
  const mMesh = new THREE.Mesh(mGeo, mortarMat);
  mMesh.position.set(0, mm((yBotMm + yTopMm) / 2), mm((mZBack + mZFront) / 2));
  mMesh.name = `${name}_mortar`;
  tagMesh(
    mMesh,
    '1:3 Cement Mortar Bed & Recessed Joints',
    `${Math.round(lenMm)} × ${Math.round(mDepth)} × ${Math.round(totalH)} mm`,
    '1:3 Cement-Sand Mortar'
  );
  parent.add(mMesh);

  return stoneMesh;
}

/**
 * Builds real 3D individual dressed natural granite coping blocks with chamfered edges,
 * crystalline granite textures, per-stone UV offsets, and recessed mortar joints.
 */
export function addStoneCopingUnitsMm(
  parent,
  {
    lenMm,
    yBotMm,
    heightMm = 60,
    zBackMm,
    zFrontMm,
    frontChamferMm = 8,
    topChamferMm = 6,
    unitTargetMm = 460,
    jointMm = 10,
    name = 'stone_coping',
    label = 'Dressed Natural Granite Coping Units',
    materialName = 'Dressed Natural Granite Coping (G.S. Clause 24.192)',
  }
) {
  const count = Math.max(2, Math.round(lenMm / unitTargetMm));
  const step = lenMm / count;
  const pos = [];
  const norm = [];
  const col = [];
  const uv = [];
  const uvScale = 2.4;

  const y0 = yBotMm;
  const y1 = yBotMm + heightMm;
  const fCh = Math.min(frontChamferMm, heightMm * 0.45, (zFrontMm - zBackMm) * 0.25);
  const tCh = Math.min(topChamferMm, heightMm * 0.25, (zFrontMm - zBackMm) * 0.2);

  for (let i = 0; i < count; i++) {
    const ux0 = -lenMm / 2 + i * step + (i === 0 ? 0 : jointMm * 0.5);
    const ux1 = -lenMm / 2 + (i + 1) * step - (i === count - 1 ? 0 : jointMm * 0.5);
    const rgb = pickGraniteRgb(11, i);
    _tmpColor.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    const rL = _tmpColor.r;
    const gL = _tmpColor.g;
    const bL = _tmpColor.b;
    const uOff = hash2(i * 59 + 11, 23) * 3.1;
    const vOff = hash2(i * 37 + 7, 61) * 3.1;

    const x0 = mm(ux0);
    const x1 = mm(ux1);
    const xi0 = mm(ux0 + tCh);
    const xi1 = mm(ux1 - tCh);
    const zb = mm(zBackMm);
    const zf = mm(zFrontMm);
    const zbi = mm(zBackMm + tCh);
    const zfi = mm(zFrontMm - fCh);

    const yb = mm(y0);
    // Subtle hand-set natural coping variation (±2 mm height & front overhang unevenness)
    const hVar = (hash2(i * 41 + 19, 73) - 0.5) * 4.0;
    const fVar = (hash2(i * 29 + 13, 89) - 0.5) * 4.5;
    const yt = mm(y1 + hVar);
    const ymf = mm(y1 + hVar - fCh);
    const ymb = mm(y1 + hVar - tCh);
    const zfVar = mm(zFrontMm + fVar);
    const zfiVar = mm(zFrontMm + fVar - fCh);

    const b00 = [x0, yb, zb];
    const b10 = [x1, yb, zb];
    const b11 = [x1, yb, zfVar];
    const b01 = [x0, yb, zfVar];
    const m00 = [x0, ymb, zb];
    const m10 = [x1, ymb, zb];
    const m11 = [x1, ymf, zfVar];
    const m01 = [x0, ymf, zfVar];
    const t00 = [xi0, yt, zbi];
    const t10 = [xi1, yt, zbi];
    const t11 = [xi1, yt, zfiVar];
    const t01 = [xi0, yt, zfiVar];

    pushQuad(pos, norm, col, b00, b10, b11, b01, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, t01, t11, t10, t00, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, b01, b11, m11, m01, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, b10, b00, m00, m10, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, b11, b10, m10, m11, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, b00, b01, m01, m00, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, m01, m11, t11, t01, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, m10, m00, t00, t10, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, m11, m10, t10, t11, rL, gL, bL, uv, uvScale, uOff, vOff);
    pushQuad(pos, norm, col, m00, m01, t01, t00, rL, gL, bL, uv, uvScale, uOff, vOff);
  }

  const geo = finalizeVertexColoredGeo(pos, norm, col, uv);
  const mat = createNaturalGraniteMaterial(materialName, 0.011, 0.84);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  tagMesh(
    mesh,
    label,
    `${Math.round(lenMm)} × ${Math.round(zFrontMm - zBackMm)} × ${Math.round(heightMm)} mm (${count} units)`,
    materialName
  );
  parent.add(mesh);

  const mGeo = new THREE.BoxGeometry(mm(lenMm - 6), mm(heightMm - 12), mm(zFrontMm - zBackMm - 20));
  const mortarMat = createMortarMaterial('1:3 Cement Mortar Joint');
  const mMesh = new THREE.Mesh(mGeo, mortarMat);
  mMesh.position.set(0, mm(yBotMm + (heightMm - 12) / 2), mm((zBackMm + zFrontMm) / 2));
  mMesh.name = `${name}_mortar`;
  tagMesh(mMesh, 'Coping Mortar Joint', `${Math.round(lenMm)} × ${Math.round(heightMm - 12)} mm`, '1:3 Cement Mortar');
  parent.add(mMesh);

  return mesh;
}

/**
 * Builds real 3D battered/sloping rock-faced natural granite facing courses along a linear batter
 * from (zBackBot, yBot) -> (zBackTop, yTop) with horizontal stone thickness thicknessZMm
 * projecting toward +Z, plus a recessed gritty mortar bed on the concrete backing.
 */
export function addSlopingStoneFacingMm(
  parent,
  {
    lenMm,
    yBotMm,
    yTopMm,
    zBackBotMm,
    zBackTopMm,
    thicknessZMm = 100,
    courseCount = 4,
    jointMm = 11,
    name = 'sloping_stone_facing',
    label = 'Sloped Natural Granite Facing (100 mm, H 5103C)',
    materialName = 'Natural Rock-Faced Granite Units (G.S. Clause 24.192)',
  }
) {
  const totalH = yTopMm - yBotMm;
  const courseBounds = computeVariedCourseBounds(yBotMm, yTopMm, totalH / courseCount);
  const actualCourses = courseBounds.length;
  const zBackAt = (y) => zBackBotMm + ((y - yBotMm) / totalH) * (zBackTopMm - zBackBotMm);

  const dzSlope = zBackTopMm - zBackBotMm;
  const dySlope = totalH;
  const slopeLen = Math.hypot(dzSlope, dySlope);
  const nZ = dySlope / slopeLen; // +Z outward
  const nY = -dzSlope / slopeLen; // +Y upward

  const pos = [];
  const norm = [];
  const col = [];
  const uv = [];
  const uvScale = 2.4;

  for (let c = 0; c < actualCourses; c++) {
    const [rawY0, rawY1] = courseBounds[c];
    const cy0 = rawY0 + (c === 0 ? 0 : jointMm * 0.5);
    const cy1 = rawY1 - (c === actualCourses - 1 ? 0 : jointMm * 0.5);
    const zb0 = zBackAt(cy0);
    const zb1 = zBackAt(cy1);
    const zf0 = zb0 + thicknessZMm;
    const zf1 = zb1 + thicknessZMm;
    const spans = splitCourseSpans(lenMm, c + 3, 200, 410, jointMm);

    for (const [sx0, sx1, bIdx] of spans) {
      const rgb = pickGraniteRgb(c + 5, bIdx);
      _tmpColor.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
      const rL = _tmpColor.r;
      const gL = _tmpColor.g;
      const bL = _tmpColor.b;
      const uOff = hash2((c + 5) * 73 + bIdx * 13, 31) * 3.5;
      const vOff = hash2(bIdx * 59 + (c + 5) * 17, 79) * 3.5;

      const wMm = sx1 - sx0;
      const hMm = cy1 - cy0;
      const nx = wMm > 330 ? 6 : wMm > 230 ? 5 : 4;
      const ny = hMm > 110 ? 4 : 3;
      const cellW = wMm / nx;
      const cellH = hMm / ny;
      const maxRel = 8.5 + hash2(c * 31 + bIdx, bIdx * 17 + 9) * 5.5;
      const stoneKey = (c + 5) * 193 + bIdx * 59 + 17;

      // Build organic multi-row asymmetric rock-faced grid along the sloped outer face
      const grid = [];
      for (let iy = 0; iy <= ny; iy++) {
        const row = [];
        const ty = iy / ny;
        for (let ix = 0; ix <= nx; ix++) {
          const tx = ix / nx;
          const isEdgeX = ix === 0 || ix === nx;
          const isEdgeY = iy === 0 || iy === ny;

          let px = sx0 + tx * wMm;
          let pyBase = cy0 + ty * hMm;
          if (!isEdgeX) {
            px += (hash2(stoneKey + ix * 37, iy * 71 + 3) - 0.5) * cellW * 0.58;
          } else {
            px += (ix === 0 ? 1 : -1) * hash2(stoneKey + iy * 19, ix * 53 + 7) * 4.0;
          }
          if (!isEdgeY) {
            pyBase += (hash2(stoneKey + iy * 43, ix * 67 + 11) - 0.5) * cellH * 0.58;
          } else {
            pyBase += (iy === 0 ? 1 : -1) * hash2(stoneKey + ix * 23, iy * 47 + 5) * 3.5;
          }

          const pzBase = zBackAt(pyBase) + thicknessZMm;
          const rel = sampleGraniteSurfaceReliefMm(tx, ty, ix, iy, nx, ny, c + 5, bIdx, maxRel);

          row.push([mm(px), mm(pyBase + rel * nY), mm(pzBase + rel * nZ)]);
        }
        grid.push(row);
      }

      // Emit faceted sloped rock face
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const p00 = grid[iy][ix];
          const p10 = grid[iy][ix + 1];
          const p11 = grid[iy + 1][ix + 1];
          const p01 = grid[iy + 1][ix];
          const flip = hash2(c * 53 + ix, bIdx * 71 + iy) > 0.5;
          if (flip) {
            pushTri(pos, norm, col, uv, p00, p10, p11, rL, gL, bL, uvScale, uOff, vOff);
            pushTri(pos, norm, col, uv, p00, p11, p01, rL, gL, bL, uvScale, uOff, vOff);
          } else {
            pushTri(pos, norm, col, uv, p00, p10, p01, rL, gL, bL, uvScale, uOff, vOff);
            pushTri(pos, norm, col, uv, p10, p11, p01, rL, gL, bL, uvScale, uOff, vOff);
          }
        }
      }

      // Back quad & shoulder perimeter
      const b00 = [mm(sx0), mm(cy0), mm(zb0)];
      const b10 = [mm(sx1), mm(cy0), mm(zb0)];
      const b11 = [mm(sx1), mm(cy1), mm(zb1)];
      const b01 = [mm(sx0), mm(cy1), mm(zb1)];

      const sRowBot = [];
      const sRowTop = [];
      for (let ix = 0; ix <= nx; ix++) {
        const x = mm(sx0 + (ix / nx) * wMm);
        sRowBot.push([x, mm(cy0), mm(zf0 - 6)]);
        sRowTop.push([x, mm(cy1), mm(zf1 - 6)]);
      }
      const sColLeft = [];
      const sColRight = [];
      for (let iy = 0; iy <= ny; iy++) {
        const y = cy0 + (iy / ny) * hMm;
        const z = zBackAt(y) + thicknessZMm - 6;
        sColLeft.push([mm(sx0), mm(y), mm(z)]);
        sColRight.push([mm(sx1), mm(y), mm(z)]);
      }

      // Back (-Z) & 4 outer stone body sides
      pushQuad(pos, norm, col, b10, b00, b01, b11, rL, gL, bL, uv, uvScale, uOff, vOff);
      pushQuad(pos, norm, col, sRowTop[0], sRowTop[nx], b11, b01, rL, gL, bL, uv, uvScale, uOff, vOff);
      pushQuad(pos, norm, col, b00, b10, sRowBot[nx], sRowBot[0], rL, gL, bL, uv, uvScale, uOff, vOff);
      pushQuad(pos, norm, col, sColRight[0], b10, b11, sColRight[ny], rL, gL, bL, uv, uvScale, uOff, vOff);
      pushQuad(pos, norm, col, b00, sColLeft[0], sColLeft[ny], b01, rL, gL, bL, uv, uvScale, uOff, vOff);

      // Perimeter pitch bevels connecting shoulder to rock-faced grid
      for (let ix = 0; ix < nx; ix++) {
        pushQuad(pos, norm, col, sRowBot[ix], sRowBot[ix + 1], grid[0][ix + 1], grid[0][ix], rL, gL, bL, uv, uvScale, uOff, vOff);
        pushQuad(pos, norm, col, grid[ny][ix], grid[ny][ix + 1], sRowTop[ix + 1], sRowTop[ix], rL, gL, bL, uv, uvScale, uOff, vOff);
      }
      for (let iy = 0; iy < ny; iy++) {
        pushQuad(pos, norm, col, sColRight[iy], sColRight[iy + 1], grid[iy + 1][nx], grid[iy][nx], rL, gL, bL, uv, uvScale, uOff, vOff);
        pushQuad(pos, norm, col, grid[iy][0], grid[iy + 1][0], sColLeft[iy + 1], sColLeft[iy], rL, gL, bL, uv, uvScale, uOff, vOff);
      }
    }
  }

  const geo = finalizeVertexColoredGeo(pos, norm, col, uv);
  const mat = createNaturalGraniteMaterial(materialName, 0.015, 0.88);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  tagMesh(mesh, label, `${Math.round(lenMm)} × ${thicknessZMm} mm (${actualCourses} courses)`, materialName);
  parent.add(mesh);

  const bedZ = Math.max(18, thicknessZMm - 16);
  const mortarMat = createMortarMaterial('1:3 Cement-Sand Mortar');
  createExtrudedZYProfileMm(
    parent,
    [
      [zBackBotMm, yBotMm],
      [zBackBotMm + bedZ, yBotMm],
      [zBackTopMm + bedZ, yTopMm],
      [zBackTopMm, yTopMm],
    ],
    lenMm - 4,
    mortarMat,
    {
      name: `${name}_mortar`,
      label: '1:3 Cement Mortar Bed & Joints',
      dimsMm: `${Math.round(lenMm)} × ${bedZ} mm`,
      materialName: '1:3 Cement-Sand Mortar',
    }
  );

  return mesh;
}
