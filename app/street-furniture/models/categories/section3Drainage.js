import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createBoxMm, createCylMm, mm } from '../geometryHelpers.js';

const HYD_S3_BASE =
  'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_3/pdf/';

function tagObject(mesh, label, dimsMm, materialName) {
  mesh.userData.label = label;
  mesh.userData.dimsMm = dimsMm;
  mesh.userData.materialName = materialName;
  return mesh;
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

function mergeNonIndexed(geos) {
  const prepared = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    // Keep only position + normal so attributes always match across ExtrudeGeometry & BoxGeometry
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

function getLocalMats() {
  return {
    compound: new THREE.MeshStandardMaterial({
      color: 0x2a2e35,
      roughness: 0.56,
      metalness: 0.16,
      userData: { materialLabel: 'Compound / Composite Material (H 3152 / H 3153A)' },
    }),
    castIronFresh: new THREE.MeshStandardMaterial({
      color: 0x3f464f,
      roughness: 0.46,
      metalness: 0.72,
      userData: { materialLabel: 'Cast Iron EN-GJL-150 (BS EN 1561)' },
    }),
    castIronDark: new THREE.MeshStandardMaterial({
      color: 0x2c3138,
      roughness: 0.55,
      metalness: 0.65,
      userData: { materialLabel: 'Cast Iron EN-GJL-150 Frame (BS EN 1561)' },
    }),
    galvSteel: new THREE.MeshStandardMaterial({
      color: 0xb0b8c2,
      roughness: 0.34,
      metalness: 0.86,
      userData: { materialLabel: 'Hot-Dip Galvanized Mild Steel Grade 43A (BS EN ISO 1461)' },
    }),
    gullyPot: new THREE.MeshStandardMaterial({
      color: 0x9b6442,
      roughness: 0.74,
      metalness: 0.04,
      userData: { materialLabel: 'Gully Former Pot (Vitrified Clay / Precast Concrete / UPVC)' },
    }),
    kerbConc: new THREE.MeshStandardMaterial({
      color: 0xc8cac6,
      roughness: 0.86,
      metalness: 0.02,
      userData: { materialLabel: 'Precast Concrete Kerb Type K1 (Grade 30/20, H 1118A)' },
    }),
    subBase: new THREE.MeshStandardMaterial({
      color: 0x9b8a72,
      roughness: 0.96,
      metalness: 0.02,
      userData: { materialLabel: 'Granular Sub-Base (Type 1)' },
    }),
    jointSealant: new THREE.MeshStandardMaterial({
      color: 0x1b1d20,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      userData: { materialLabel: "Isolation Joint Filler & Sealant (Detail 'D', H 1107)" },
    }),
    boltSteel: new THREE.MeshStandardMaterial({
      color: 0x707780,
      roughness: 0.38,
      metalness: 0.84,
      userData: { materialLabel: 'M5 ISO Black Hex Bolt / Galv. Fastener (H 3129B)' },
    }),
    ssChain: new THREE.MeshStandardMaterial({
      color: 0xd0d7df,
      roughness: 0.24,
      metalness: 0.92,
      userData: { materialLabel: '3 mm Stainless Steel Plug Chain (H 3110B)' },
    }),
    waterDark: new THREE.MeshStandardMaterial({
      color: 0x1a3342,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
      userData: { materialLabel: 'Trap Water Seal (H 3110B)' },
    }),
    seatingPad: new THREE.MeshStandardMaterial({
      color: 0x525a64,
      roughness: 0.48,
      metalness: 0.7,
      userData: { materialLabel: '95×95 mm Seating Plate' },
    }),
  };
}

// ============================================================================
// 2D Shape helpers (mm coordinates, scaled by mm(1) after extrusion)
// ============================================================================
function roundedRectPath(x, y, w, h, rTL, rTR = rTL, rBR = rTL, rBL = rTL) {
  const path = new THREE.Path();
  const x0 = x;
  const x1 = x + w;
  const y0 = y;
  const y1 = y + h;
  path.moveTo(x0 + rBL, y0);
  path.lineTo(x1 - rBR, y0);
  if (rBR > 0) path.absarc(x1 - rBR, y0 + rBR, rBR, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - rTR);
  if (rTR > 0) path.absarc(x1 - rTR, y1 - rTR, rTR, 0, Math.PI / 2, false);
  path.lineTo(x0 + rTL, y1);
  if (rTL > 0) path.absarc(x0 + rTL, y1 - rTL, rTL, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + rBL);
  if (rBL > 0) path.absarc(x0 + rBL, y0 + rBL, rBL, Math.PI, (3 * Math.PI) / 2, false);
  path.closePath();
  return path;
}

function roundedRectShape(x, y, w, h, rTL, rTR = rTL, rBR = rTL, rBL = rTL) {
  const shape = new THREE.Shape();
  const x0 = x;
  const x1 = x + w;
  const y0 = y;
  const y1 = y + h;
  shape.moveTo(x0 + rBL, y0);
  shape.lineTo(x1 - rBR, y0);
  if (rBR > 0) shape.absarc(x1 - rBR, y0 + rBR, rBR, -Math.PI / 2, 0, false);
  shape.lineTo(x1, y1 - rTR);
  if (rTR > 0) shape.absarc(x1 - rTR, y1 - rTR, rTR, 0, Math.PI / 2, false);
  shape.lineTo(x0 + rTL, y1);
  if (rTL > 0) shape.absarc(x0 + rTL, y1 - rTL, rTL, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + rBL);
  if (rBL > 0) shape.absarc(x0 + rBL, y0 + rBL, rBL, Math.PI, (3 * Math.PI) / 2, false);
  shape.closePath();
  return shape;
}

function stadiumHole(cx, cy, L, W, rad) {
  const r = W / 2;
  const halfStraight = Math.max(0.5, L / 2 - r);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const tx = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];

  const path = new THREE.Path();
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const a = -Math.PI / 2 + (i / segs) * Math.PI;
    const [px, py] = tx(halfStraight + Math.cos(a) * r, Math.sin(a) * r);
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI / 2 + (i / segs) * Math.PI;
    const [px, py] = tx(-halfStraight + Math.cos(a) * r, Math.sin(a) * r);
    path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

function clipHalfPlane(poly, a, b, c) {
  if (!poly.length) return [];
  const out = [];
  let prev = poly[poly.length - 1];
  let prevD = a * prev[0] + b * prev[1] + c;
  for (const curr of poly) {
    const currD = a * curr[0] + b * curr[1] + c;
    if (currD >= 0) {
      if (prevD < 0) {
        const t = -prevD / (currD - prevD);
        out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
      }
      out.push(curr);
    } else if (prevD >= 0) {
      const t = -prevD / (currD - prevD);
      out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
    }
    prev = curr;
    prevD = currD;
  }
  return out;
}

function roundedPolyPath(pts, radiusMm) {
  const path = new THREE.Path();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const r = Math.min(radiusMm, l1 * 0.44, l2 * 0.44);
    const p1x = curr[0] + (v1x / l1) * r;
    const p1y = curr[1] + (v1y / l1) * r;
    const p2x = curr[0] + (v2x / l2) * r;
    const p2y = curr[1] + (v2y / l2) * r;
    if (i === 0) path.moveTo(p1x, p1y);
    else path.lineTo(p1x, p1y);
    path.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  path.closePath();
  return path;
}

// Hollow extruded cylindrical pipe (annular cross-section — true open bore!)
function createHollowPipeMm(group, outerRMm, innerRMm, lenMm, mat, opts = {}) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRMm, 0, Math.PI * 2, false);
  const bore = new THREE.Path();
  bore.absarc(0, 0, innerRMm, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: lenMm,
    bevelEnabled: false,
    curveSegments: 28,
  });
  geo.scale(mm(1), mm(1), mm(1));
  geo.translate(0, 0, mm(-lenMm / 2)); // center along local Z
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  tagObject(
    mesh,
    opts.label || `Hollow Pipe (Ø${innerRMm * 2} ID)`,
    opts.dimsMm || `Ø${outerRMm * 2} OD / Ø${innerRMm * 2} ID × ${lenMm} mm`,
    opts.materialName || mat?.userData?.materialLabel || 'UPVC / Clay Pipe'
  );
  group.add(mesh);
  return mesh;
}

// K1 kerb segment profile (H 1118A: 125 wide × 255 tall)
function addK1KerbSeg(group, lenMm, centerXMm, zBackMm, roadTopYMm, kerbMat) {
  if (lenMm <= 0) return;
  const shape = new THREE.Shape();
  shape.moveTo(0, -130);
  shape.lineTo(125, -130);
  shape.lineTo(125, 25);
  shape.lineTo(100, 125);
  shape.lineTo(0, 125);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lenMm, bevelEnabled: false });
  geo.scale(mm(1), mm(1), mm(1));
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, kerbMat);
  mesh.position.set(mm(centerXMm + lenMm / 2), mm(roadTopYMm), mm(zBackMm));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  tagObject(mesh, 'Precast Concrete Kerb Type K1 (H 1118A)', `${lenMm} × 125 × 255 mm`, 'Grade 30/20 Concrete');
  group.add(mesh);
}

// ============================================================================
// Kerb Overflow Weirs: H 3121A (K1-450H) & H 3123B (K1-450V) + H 3129B Bar
// ============================================================================
function addKerbOverflowWeir(group, zBackMm, roadTopYMm, weirType, lm) {
  const wDep = 125;
  const bottomY = roadTopYMm - 150;
  const topY = roadTopYMm + 125;

  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(0, -150);
  cheekShape.lineTo(125, -150);
  cheekShape.lineTo(125, 25);
  cheekShape.lineTo(100, 125);
  cheekShape.lineTo(0, 125);
  cheekShape.closePath();
  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, { depth: 75, bevelEnabled: false });
  cheekGeo.scale(mm(1), mm(1), mm(1));
  cheekGeo.rotateY(-Math.PI / 2);

  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, lm.castIronDark);
    cheek.position.set(mm(sx === -1 ? -260 : 335), mm(roadTopYMm), mm(zBackMm));
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    tagObject(
      cheek,
      `Kerb Overflow Weir Cheek (${weirType === 'k1_h' ? 'K1-450H' : 'K1-450V'})`,
      `75 × ${wDep} × 275 mm`,
      'Cast Iron EN-GJL-150 (BS EN 1561)'
    );
    group.add(cheek);
  }

  // Battered top lintel + integral diamond anti-slip tread studs merged into 1 single cast piece!
  const lintelParts = [];
  const lintelShape = new THREE.Shape();
  lintelShape.moveTo(0, 90);
  lintelShape.lineTo(109, 90);
  lintelShape.lineTo(100, 125);
  lintelShape.lineTo(0, 125);
  lintelShape.closePath();
  const lintelGeo = new THREE.ExtrudeGeometry(lintelShape, { depth: 520, bevelEnabled: false });
  lintelGeo.scale(mm(1), mm(1), mm(1));
  lintelGeo.rotateY(-Math.PI / 2);
  lintelGeo.translate(mm(260), mm(roadTopYMm), mm(zBackMm));
  lintelParts.push(lintelGeo);

  const dShape = new THREE.Shape();
  dShape.moveTo(0, -11);
  dShape.lineTo(18, 0);
  dShape.lineTo(0, 11);
  dShape.lineTo(-18, 0);
  dShape.closePath();
  for (let row = 0; row < 2; row++) {
    const dz = zBackMm + 26 + row * 40;
    for (let c = 0; c < 7; c++) {
      if (row === 0 && c === 3) continue;
      const dx = -210 + c * 70;
      const dg = new THREE.ExtrudeGeometry(dShape, { depth: 3.5, bevelEnabled: false });
      dg.scale(mm(1), mm(1), mm(1));
      dg.rotateX(-Math.PI / 2);
      dg.translate(mm(dx), mm(topY - 0.5), mm(dz));
      lintelParts.push(dg);
    }
  }
  const emblem = new THREE.BoxGeometry(mm(54), mm(4), mm(24));
  emblem.translate(0, mm(topY + 1.5), mm(zBackMm + 26));
  lintelParts.push(emblem);

  const lintelMerged = mergeNonIndexed(lintelParts);
  for (const g of lintelParts) g.dispose();
  const lintel = new THREE.Mesh(lintelMerged, lm.castIronFresh);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  tagObject(lintel, `Weir Lintel w/ Cast Diamond Tread (${weirType === 'k1_h' ? 'K1-450H' : 'K1-450V'})`, '520 × 109 × 35 mm', 'Cast Iron EN-GJL-150');
  group.add(lintel);

  // Back wall & lower sill
  createBoxMm(group, 520, 240, 15, lm.castIronDark, {
    x: 0,
    y: mm(bottomY + 120),
    z: mm(zBackMm + 7.5),
    label: 'Weir Back Wall',
    dimsMm: '520 × 15 × 240 mm',
    materialName: 'Cast Iron EN-GJL-150',
  });
  createBoxMm(group, 520, 150, wDep, lm.castIronDark, {
    x: 0,
    y: mm(bottomY + 75),
    z: mm(zBackMm + wDep / 2),
    label: 'Weir Base Sill',
    dimsMm: '520 × 125 × 150 mm',
    materialName: 'Cast Iron EN-GJL-150',
  });

  if (weirType === 'k1_h') {
    const archShape = new THREE.Shape();
    archShape.moveTo(-260, 0);
    archShape.lineTo(-260, 90);
    archShape.lineTo(-235, 90);
    archShape.absarc(-235, 65, 25, Math.PI / 2, Math.PI, false);
    archShape.closePath();
    for (const sx of [-1, 1]) {
      const fGeo = new THREE.ExtrudeGeometry(archShape, { depth: 26, bevelEnabled: false });
      fGeo.scale(mm(sx), mm(1), mm(1));
      const fMesh = new THREE.Mesh(fGeo, lm.castIronDark);
      fMesh.position.set(0, mm(roadTopYMm), mm(zBackMm + 99));
      group.add(fMesh);
    }

    createBoxMm(group, 504, 15, 10, lm.galvSteel, {
      x: 0,
      y: mm(roadTopYMm + 45),
      z: mm(zBackMm + 114),
      label: 'Horizontal Weir Bar (H 3129B)',
      dimsMm: '504 × 10 × 15 mm',
      materialName: 'Cast Iron / Galvanized Bar (H 3129B)',
    });
    for (const sx of [-1, 1]) {
      createCylMm(group, 5.5, 5.5, 14, lm.boltSteel, {
        x: mm(sx * 246),
        y: mm(roadTopYMm + 45),
        z: mm(zBackMm + 119),
        rx: Math.PI / 2,
        label: 'M5 Hex Bolt & Nut (H 3129B)',
        dimsMm: 'M5 × 35 mm',
        materialName: 'Galvanized / S.S. Bolt',
      });
    }
  } else {
    // H 3123B (K1-450V): Exact 7 vertical slots separated by 6 × 18 mm mullions
    const centers = [-190, -114, -38, 38, 114, 190];
    for (const bx of centers) {
      createBoxMm(group, 18, 90, 28, lm.castIronFresh, {
        x: mm(bx),
        y: mm(roadTopYMm + 45),
        z: mm(zBackMm + 102),
        label: 'Vertical Weir Mullion (K1-450V, H 3123B)',
        dimsMm: '18 × 28 × 90 mm',
        materialName: 'Cast Iron EN-GJL-150',
      });
    }
  }
}

// ============================================================================
// GA1-450 Frame (H 3116A / H 3117A / H 3152)
// ============================================================================
function addGA1Frame(group, zCenterMm, roadTopYMm, frameMat, lm, frameDepthMm, isCompound, isAway) {
  const fL = isCompound ? 680 : 670;
  const fW = isAway ? (isCompound ? 595 : 585) : (isCompound ? 535 : 525);
  const rim = 60;
  const innerL = fL - rim * 2;
  const innerW = isCompound ? 475 : 465;

  const rOut = 30;
  const rIn = 15;
  const outer = roundedRectShape(
    -fL / 2,
    -fW / 2,
    fL,
    fW,
    isAway ? rOut : 4,
    isAway ? rOut : 4,
    rOut,
    rOut
  );
  const innerY0 = isAway ? -innerW / 2 : -fW / 2 + rim;
  const inner = roundedRectPath(
    -innerL / 2,
    innerY0,
    innerL,
    innerW,
    isAway ? rIn : 2,
    isAway ? rIn : 2,
    rIn,
    rIn
  );
  outer.holes.push(inner);

  const fGeo = new THREE.ExtrudeGeometry(outer, {
    depth: frameDepthMm,
    bevelEnabled: true,
    bevelThickness: 2,
    bevelSize: 2,
    bevelSegments: 1,
  });
  fGeo.scale(mm(1), mm(1), mm(1));
  fGeo.rotateX(-Math.PI / 2);
  const fMesh = new THREE.Mesh(fGeo, frameMat);
  fMesh.position.set(0, mm(roadTopYMm - frameDepthMm), mm(zCenterMm));
  fMesh.castShadow = true;
  fMesh.receiveShadow = true;
  tagObject(
    fMesh,
    isCompound
      ? 'GA1-450 Compound Frame (H 3152)'
      : `GA1-450 Cast Iron Frame (${frameDepthMm} mm, ${frameDepthMm > 90 ? 'H 3117A' : 'H 3116A'})`,
    `${fL} × ${fW} × ${frameDepthMm} mm`,
    isCompound ? 'Compound Material' : 'Cast Iron EN-GJL-150'
  );
  group.add(fMesh);

  // 4 × 95×95 seating plates tucked at inner corners
  const seatH = 15;
  const seatY = roadTopYMm - frameDepthMm + 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tri = new THREE.Shape();
    tri.moveTo(0, 0);
    tri.lineTo(sx * -95, 0);
    tri.lineTo(0, sy * -95);
    tri.closePath();
    const tGeo = new THREE.ExtrudeGeometry(tri, { depth: seatH, bevelEnabled: false });
    tGeo.scale(mm(1), mm(1), mm(1));
    tGeo.rotateX(-Math.PI / 2);
    const tMesh = new THREE.Mesh(tGeo, lm.seatingPad);
    tMesh.position.set(
      mm(sx * (innerL / 2)),
      mm(seatY),
      mm(zCenterMm - (sy === 1 ? innerY0 + innerW : innerY0))
    );
    group.add(tMesh);
  }

  if (isCompound) {
    for (const sx of [-1, 1]) {
      for (const zOff of [-140, 0, 140]) {
        createBoxMm(group, 14, frameDepthMm - 20, 20, frameMat, {
          x: mm(sx * (fL / 2 + 4)),
          y: mm(roadTopYMm - frameDepthMm / 2 - 8),
          z: mm(zCenterMm + zOff),
          label: 'Compound Frame Stiffener Rib (H 3152)',
          dimsMm: `14 × 20 × ${frameDepthMm - 20} mm`,
        });
      }
    }
  }
}

// ============================================================================
// GA1-450 Double Triangular Grating — EXACT H 3118C (Single Integral Cast Piece)
// Plan dimensions from H 3118C:
//   517 × 432 mm, 14R outer corners, 3 × 22.5 mm prising-slot recesses
//   Exact diagonal spacing from center:
//     Central continuous slot: 36 mm wide (18R rounded ends)
//     Bars outward each side: 26, 24, 22, 20 mm
//     Slots outward each side: 32, 32, 32, 36 mm outer corner crescent
//   Cast-integral raised H↑K / H↓K corner bosses merged into SAME mesh!
// ============================================================================
function addGA1GratingH3118C(group, zCenterMm, roadTopYMm, grateMat, isCompound) {
  const gL = 517;
  const gW = 432;
  const gH = isCompound ? 100 : 70;
  const halfL = gL / 2;
  const halfW = gW / 2;
  const rOut = 14;
  const rec = 22.5;
  const lugX = 93.5; // (517 - 330)/2
  const lugY = 93.5; // (432 - 245)/2

  // Exact H 3118C outer profile with 3 × 22.5 mm recesses (kerb top, left, right) & 14R corners
  const outer = new THREE.Shape();
  outer.moveTo(-halfL + rOut, -halfW);
  outer.lineTo(halfL - rOut, -halfW);
  outer.quadraticCurveTo(halfL, -halfW, halfL, -halfW + rOut);
  // Right edge (+X) recess (245 wide × 22.5 deep)
  outer.lineTo(halfL, -halfW + lugY);
  outer.quadraticCurveTo(halfL - 10, -halfW + lugY + 2, halfL - rec, -halfW + lugY + 14);
  outer.lineTo(halfL - rec, halfW - lugY - 14);
  outer.quadraticCurveTo(halfL - 10, halfW - lugY - 2, halfL, halfW - lugY);
  outer.lineTo(halfL, halfW - rOut);
  outer.quadraticCurveTo(halfL, halfW, halfL - rOut, halfW);
  // Kerb top edge (+Y in 2D -> -Z in 3D) recess (330 wide × 22.5 deep)
  outer.lineTo(halfL - lugX, halfW);
  outer.quadraticCurveTo(halfL - lugX - 2, halfW - 10, halfL - lugX - 14, halfW - rec);
  outer.lineTo(-halfL + lugX + 14, halfW - rec);
  outer.quadraticCurveTo(-halfL + lugX + 2, halfW - 10, -halfL + lugX, halfW);
  outer.lineTo(-halfL + rOut, halfW);
  outer.quadraticCurveTo(-halfL, halfW, -halfL, halfW - rOut);
  // Left edge (-X) recess (245 wide × 22.5 deep)
  outer.lineTo(-halfL, halfW - lugY);
  outer.quadraticCurveTo(-halfL + 10, halfW - lugY - 2, -halfL + rec, halfW - lugY - 14);
  outer.lineTo(-halfL + rec, -halfW + lugY + 14);
  outer.quadraticCurveTo(-halfL + 10, -halfW + lugY + 2, -halfL, -halfW + lugY);
  outer.lineTo(-halfL, -halfW + rOut);
  outer.quadraticCurveTo(-halfL, -halfW, -halfL + rOut, -halfW);
  outer.closePath();

  // Diagonal orientation unit vectors (bottom-left -> top-right per H 3118C PLAN)
  const diagLen = Math.hypot(gL, gW);
  const ux = gL / diagLen;
  const uy = gW / diagLen;
  const nx = -uy;
  const ny = ux;
  const ang = Math.atan2(uy, ux);

  // Inner curved-corner envelope keeping solid 34–38 mm rim around slots (matches 40R corners in H 3118C)
  const xLim = halfL - 44;
  const yLim = halfW - 44;
  const slotMaxDistFromOrigin = 232; // rounded corner arc clipping for outer slots

  // Exact continuous central slot (36 mm wide -> R18 rounded ends, length ~430 mm)
  outer.holes.push(stadiumHole(0, 0, 428, 36, ang));

  // Exact H 3118C bar & slot progression outward on EACH side from center slot edge (d = 18):
  //   Bar1 = 26 -> Slot1 = 32 (center 18+26+16 = 60)
  //   Bar2 = 24 -> Slot2 = 32 (center 60+16+24+16 = 116)
  //   Bar3 = 22 -> Slot3 = 32 (center 116+16+22+16 = 170)
  //   Bar4 = 20 -> Slot4 = 36 (center 170+16+20+18 = 224)
  const bands = [
    { offset: 60, width: 32, rEnd: 15 },
    { offset: 116, width: 32, rEnd: 15 },
    { offset: 170, width: 32, rEnd: 15 },
    { offset: 224, width: 36, rEnd: 16 },
  ];

  for (const side of [-1, 1]) {
    for (const band of bands) {
      const off = side * band.offset;
      const hw = band.width / 2;
      const halfSpan = 320;
      let poly = [
        [nx * off - ux * halfSpan - nx * hw, ny * off - uy * halfSpan - ny * hw],
        [nx * off + ux * halfSpan - nx * hw, ny * off + uy * halfSpan - ny * hw],
        [nx * off + ux * halfSpan + nx * hw, ny * off + uy * halfSpan + ny * hw],
        [nx * off - ux * halfSpan + nx * hw, ny * off - uy * halfSpan + ny * hw],
      ];
      // Clip to inner rectangle
      poly = clipHalfPlane(poly, 1, 0, xLim);
      poly = clipHalfPlane(poly, -1, 0, xLim);
      poly = clipHalfPlane(poly, 0, 1, yLim);
      poly = clipHalfPlane(poly, 0, -1, yLim);
      // Clip outer corner tips smoothly (approximates the 40R rounded corner envelope in H 3118C!)
      const cornerNx = side * nx;
      const cornerNy = side * ny;
      poly = clipHalfPlane(poly, -cornerNx, -cornerNy, slotMaxDistFromOrigin);
      if (poly.length >= 3) {
        outer.holes.push(roundedPolyPath(poly, band.rEnd));
      }
    }
  }

  // Extrude main grating plate
  const parts = [];
  const plateGeo = new THREE.ExtrudeGeometry(outer, {
    depth: gH,
    bevelEnabled: true,
    bevelThickness: isCompound ? 4 : 2,
    bevelSize: isCompound ? 3 : 1.5,
    bevelSegments: 2,
    curveSegments: 12,
  });
  plateGeo.scale(mm(1), mm(1), mm(1));
  plateGeo.rotateX(-Math.PI / 2);
  parts.push(plateGeo);

  // Integral cast-together raised corner H↑K / H↓K bosses (4 mm proud per H 3118C Note 5) — merged into SAME mesh!
  for (const sSign of [-1, 1]) {
    const bx = sSign * 195;
    const bz = -sSign * 155;
    const boss = new THREE.BoxGeometry(mm(64), mm(4), mm(20));
    boss.rotateY(-ang);
    boss.translate(mm(bx), mm(gH + 2), mm(bz));
    parts.push(boss);

    // Thin cast diagonal split rib cue on top edges flanking the bosses
    const ribL = new THREE.BoxGeometry(mm(44), mm(2), mm(3));
    ribL.rotateY(-ang);
    ribL.translate(mm(sSign * 238), mm(gH + 1), mm(-sSign * 192));
    parts.push(ribL);
  }

  // Merge all cast grating geometry + raised markers into ONE single solid integral mesh!
  const mergedGeo = mergeNonIndexed(parts);
  for (const g of parts) g.dispose();

  const gMesh = new THREE.Mesh(mergedGeo, grateMat);
  gMesh.position.set(0, mm(roadTopYMm - gH - 2), mm(zCenterMm));
  gMesh.castShadow = true;
  gMesh.receiveShadow = true;
  tagObject(
    gMesh,
    isCompound
      ? 'GA1-450 Compound Double Triangular Grating (H 3153A)'
      : 'GA1-450 Cast Iron Double Triangular Grating (H 3118C)',
    `${gL} × ${gW} × ${gH} mm (integral cast markings)`,
    isCompound ? 'Compound Material' : 'Cast Iron EN-GJL-150'
  );
  group.add(gMesh);
}

// ============================================================================
// GA1-450 Mild Steel Welded Grid Grating (H 3158A: 510×425×70, R30 corners)
// ============================================================================
function addGA1MildSteel(group, zCenterMm, roadTopYMm, steelMat, frameMat) {
  const gL = 510;
  const gW = 425;
  const gH = 70;
  const frameOuter = roundedRectShape(-285, -242.5, 570, 485, 36);
  frameOuter.holes.push(roundedRectPath(-257, -214.5, 514, 429, 30));
  const fGeo = new THREE.ExtrudeGeometry(frameOuter, { depth: 82, bevelEnabled: false });
  fGeo.scale(mm(1), mm(1), mm(1));
  fGeo.rotateX(-Math.PI / 2);
  const fMesh = new THREE.Mesh(fGeo, frameMat);
  fMesh.position.set(0, mm(roadTopYMm - 82), mm(zCenterMm));
  fMesh.receiveShadow = true;
  tagObject(fMesh, 'GA1-450 Mild Steel Support Frame', '570 × 485 × 82 mm', 'Galvanized Mild Steel');
  group.add(fMesh);

  const outer = roundedRectShape(-gL / 2, -gW / 2, gL, gW, 30);
  outer.holes.push(roundedRectPath(-gL / 2 + 12, -gW / 2 + 12, gL - 24, gW - 24, 20));
  const pGeo = new THREE.ExtrudeGeometry(outer, { depth: gH, bevelEnabled: false, curveSegments: 14 });
  pGeo.scale(mm(1), mm(1), mm(1));
  pGeo.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(pGeo, steelMat);
  rim.position.set(0, mm(roadTopYMm - gH - 2), mm(zCenterMm));
  rim.castShadow = true;
  rim.receiveShadow = true;
  tagObject(rim, '70×12 Perimeter Flat Bar (R30 corners, H 3158A)', '510 × 425 × 70 mm', 'Galv. Mild Steel Grade 43A');
  group.add(rim);

  for (let i = 0; i < 9; i++) {
    createBoxMm(group, 10, gH, gW - 24, steelMat, {
      x: mm(-200 + i * 50),
      y: mm(roadTopYMm - gH / 2 - 2),
      z: mm(zCenterMm),
      label: '70×10 Flat Bearing Bar (9 nos., H 3158A)',
      dimsMm: `10 × ${gW - 24} × 70 mm`,
    });
  }
  for (let i = 0; i < 9; i++) {
    createBoxMm(group, gL - 24, 10, 10, steelMat, {
      y: mm(roadTopYMm - 7),
      z: mm(zCenterMm - 167.5 + i * 41.875),
      label: '10×10 Square Cross Bar (9 nos., H 3158A)',
      dimsMm: `${gL - 24} × 10 × 10 mm`,
    });
  }
}

// ============================================================================
// GA2-325 Rectangular Cast Iron Grating & Frame (H 3119A & H 3120A)
// ============================================================================
function addGA2Rectangular(group, zCenterMm, roadTopYMm, lm) {
  const gL = 447;
  const gW = 325;
  const gH = 60;

  const fOuter = roundedRectShape(-255, -200, 510, 400, 4, 4, 60, 60);
  fOuter.holes.push(roundedRectPath(-225, -164, 450, 328, 15, 15, 30, 30));
  const fGeo = new THREE.ExtrudeGeometry(fOuter, { depth: 75, bevelEnabled: true, bevelThickness: 2, bevelSize: 2, bevelSegments: 1 });
  fGeo.scale(mm(1), mm(1), mm(1));
  fGeo.rotateX(-Math.PI / 2);
  const fMesh = new THREE.Mesh(fGeo, lm.castIronDark);
  fMesh.position.set(0, mm(roadTopYMm - 75), mm(zCenterMm));
  fMesh.castShadow = true;
  fMesh.receiveShadow = true;
  tagObject(fMesh, 'GA2-325 Cast Iron Frame (H 3120A)', '600 × 400 × 75 mm', 'Cast Iron EN-GJL-150');
  group.add(fMesh);

  createBoxMm(group, 600, 20, 400, lm.castIronDark, {
    y: mm(roadTopYMm - 65),
    z: mm(zCenterMm),
    label: 'Frame Base Flange (600 mm, H 3120A)',
    dimsMm: '600 × 400 × 20 mm',
  });

  const gOuter = roundedRectShape(-gL / 2, -gW / 2, gL, gW, 6, 6, 18, 18);
  for (let i = -3; i <= 3; i++) {
    gOuter.holes.push(stadiumHole(i * 44, 0, 265, 30, Math.PI / 2));
  }
  const gGeo = new THREE.ExtrudeGeometry(gOuter, {
    depth: gH,
    bevelEnabled: true,
    bevelThickness: 2,
    bevelSize: 1.5,
    bevelSegments: 2,
    curveSegments: 10,
  });
  gGeo.scale(mm(1), mm(1), mm(1));
  gGeo.rotateX(-Math.PI / 2);
  const gMesh = new THREE.Mesh(gGeo, lm.castIronFresh);
  gMesh.position.set(0, mm(roadTopYMm - gH - 2), mm(zCenterMm));
  gMesh.castShadow = true;
  gMesh.receiveShadow = true;
  tagObject(gMesh, 'GA2-325 Rectangular Cast Iron Grating (H 3119A)', '447 × 325 × 60/75 mm', 'Cast Iron EN-GJL-150');
  group.add(gMesh);
}

export const SECTION3_DRAINAGE_MODELS = [
  {
    id: 'h3107a',
    drawingNo: 'H 3104C – H 3129B',
    title: 'Road Gully, Grating & Kerb Overflow Weir',
    category: 'Drainage',
    hasOwnPavement: true,
    pdfUrl: `${HYD_S3_BASE}h3107a.pdf`,
    description:
      'Complete Hong Kong HyD road gully assembly covering Untrapped In-Situ (H 3107A/H 3108A), Gully Former pots (H 3109B/H 3110B), GA1-450 / GA2-325 gratings (cast iron, compound, mild steel), and K1 kerb overflow weirs.',
    specs: {
      steel: 'Cast Iron EN-GJL-150 (BS EN 1561) · Compound (H 3152/53A) · GMS Grade 43A (H 3158A)',
      concrete: 'Grade 20/20 surround & base (solid cast around Ø450 gully former pot, or 150 mm in-situ walls)',
      finish: 'Use Concrete slider to X-ray concrete surround, closed-bottom pot, trapped seal & hollow outlet pipe',
      notes: 'H 3108A includes full 20 mm isolation joint (Detail D, H 1107) on the rigid pavement slab.',
    },
    params: [
      {
        key: 'gullyType',
        label: 'Gully Chamber Type',
        type: 'select',
        default: 'insitu_flex',
        options: [
          { value: 'insitu_flex', label: 'Untrapped In-Situ — Flexible (H 3107A)' },
          { value: 'insitu_rigid', label: 'Untrapped In-Situ — Rigid (H 3108A)' },
          { value: 'former_untrapped', label: 'Untrapped w/ Gully Former (H 3109B)' },
          { value: 'former_trapped', label: 'Trapped w/ Gully Former (H 3110B)' },
        ],
      },
      {
        key: 'gratingType',
        label: 'Grating Type',
        type: 'select',
        default: 'ga1_ci',
        options: [
          { value: 'ga1_ci', label: 'GA1-450 Cast Iron Double Tri. (H 3116A/17A/18C)' },
          { value: 'ga1_compound', label: 'GA1-450 Compound Material (H 3152/53A)' },
          { value: 'ga1_ms', label: 'GA1-450 Mild Steel Grid (H 3158A)' },
          { value: 'ga2_325', label: 'GA2-325 Cast Iron Rect. (H 3119A/20A)' },
        ],
      },
      {
        key: 'frameDepth',
        label: 'Frame Depth (GA1-450 CI)',
        type: 'select',
        default: 'shallow',
        showWhen: (p) => p.gratingType === 'ga1_ci',
        options: [
          { value: 'shallow', label: 'Shallow Frame — 85 mm (H 3116A)' },
          { value: 'deep', label: 'Deep Frame — 100 mm (H 3117A)' },
        ],
      },
      {
        key: 'weirType',
        label: 'Kerb Overflow Weir',
        type: 'select',
        default: 'k1_h',
        options: [
          { value: 'k1_h', label: 'K1-450H Horizontal Slot (H 3121A)' },
          { value: 'k1_v', label: 'K1-450V Vertical Slots (H 3123B)' },
          { value: 'none', label: 'No Weir (K1 Kerb + Corbel Detail X)' },
        ],
      },
      {
        key: 'placement',
        label: 'Grating Position',
        type: 'select',
        default: 'adjacent',
        options: [
          { value: 'adjacent', label: 'Adjacent to Kerb' },
          { value: 'away', label: 'Away from Kerb' },
        ],
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLocalMats();
      const gType = params.gullyType;
      const grType = params.gratingType;
      const weir = params.weirType;
      const isAway = params.placement === 'away';
      const isFormer = gType === 'former_untrapped' || gType === 'former_trapped';
      const isTrapped = gType === 'former_trapped';
      const isRigid = gType === 'insitu_rigid';
      const frameDepth = params.frameDepth === 'deep' ? 100 : grType === 'ga1_compound' ? 110 : grType === 'ga2_325' ? 75 : 85;

      const baseH = 150;
      // In-situ (H 3107A/08A): 400 sump below invert + Ø225 pipe + 150 collar + 85 frame = 860 mm
      // Former (H 3109B/10B): 25 pot bottom + 900 Min. clear pot + 150 backfill rendering + 85 frame = 1160 mm
      const chamberDepth = isFormer ? 1160 : 860;
      const roadTopY = baseH + chamberDepth;
      const kerbBackZ = 0;
      const kerbFrontZ = 125;
      const sceneL = 2200;
      const fwW = 900;
      const cwW = 1250;

      const gratingW = grType === 'ga2_325' ? 400 : (isAway ? (grType === 'ga1_compound' ? 595 : 585) : (grType === 'ga1_compound' ? 535 : 525));
      const grateZ = kerbFrontZ + (isAway ? gratingW / 2 + 160 : gratingW / 2);

      // 1. Footway paving units (H 5114C herringbone, 1:1 true block scale)
      createBoxMm(group, sceneL, 60, fwW, makeScaledPavingMat(mats.blockPaving, sceneL, fwW), {
        y: mm(roadTopY + 125 - 30),
        z: mm(-fwW / 2),
        label: 'Paving Unit Footway (H 5114C)',
        dimsMm: `${sceneL} × ${fwW} × 60 mm`,
        materialName: 'Precast Concrete Paving Units',
      });
      createBoxMm(group, sceneL, 185, fwW, lm.subBase, {
        y: mm(roadTopY + 125 - 60 - 92.5),
        z: mm(-fwW / 2),
        label: 'Footway Bedding & Sub-Base',
        dimsMm: `${sceneL} × ${fwW} × 185 mm`,
        materialName: 'Sand-Cement Bed & Sub-Base',
      });

      // 2. K1 Kerb row left & right of weir (or continuous + Detail X corbel)
      if (weir === 'none') {
        addK1KerbSeg(group, sceneL, 0, kerbBackZ, roadTopY, lm.kerbConc);
        const cShape = new THREE.Shape();
        cShape.moveTo(0, -250);
        cShape.lineTo(125, 0);
        cShape.lineTo(0, 0);
        cShape.closePath();
        const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 670, bevelEnabled: false });
        cGeo.scale(mm(1), mm(1), mm(1));
        cGeo.rotateY(-Math.PI / 2);
        const corbel = new THREE.Mesh(cGeo, mats.concreteExposed);
        corbel.position.set(mm(335), mm(roadTopY - 125), mm(kerbBackZ));
        tagObject(corbel, "Concrete Corbel (Detail 'X', H 3107A)", '670 × 125 × 250 mm', 'Grade 20/20 Concrete');
        group.add(corbel);
      } else {
        const weirLen = 670;
        const sideKerb = (sceneL - weirLen) / 2;
        addK1KerbSeg(group, sideKerb, -(weirLen / 2 + sideKerb / 2), kerbBackZ, roadTopY, lm.kerbConc);
        addK1KerbSeg(group, sideKerb, weirLen / 2 + sideKerb / 2, kerbBackZ, roadTopY, lm.kerbConc);
        addKerbOverflowWeir(group, kerbBackZ, roadTopY, weir, lm);
      }

      // 3. Carriageway strips framing exact gully opening
      const roadMat = isRigid ? mats.concreteExposed : mats.asphalt;
      const roadLabel = isRigid ? 'Rigid Concrete Pavement Slab (H 3108A)' : 'Flexible Bituminous Pavement';
      const cutL = grType === 'ga2_325' ? 510 : (grType === 'ga1_compound' ? 680 : (grType === 'ga1_ms' ? 570 : 670));
      const cutFrontZ = grateZ + gratingW / 2;
      const cutBackZ = grateZ - gratingW / 2;
      const surfT = isRigid ? 200 : 120;

      const sideRoadL = (sceneL - cutL) / 2;
      for (const sx of [-1, 1]) {
        createBoxMm(group, sideRoadL, surfT, cwW, roadMat, {
          x: mm(sx * (cutL / 2 + sideRoadL / 2)),
          y: mm(roadTopY - surfT / 2),
          z: mm(kerbFrontZ + cwW / 2),
          label: roadLabel,
          dimsMm: `${sideRoadL} × ${cwW} × ${surfT} mm`,
        });
      }
      const frontRoadW = kerbFrontZ + cwW - cutFrontZ;
      if (frontRoadW > 10) {
        createBoxMm(group, cutL, surfT, frontRoadW, roadMat, {
          y: mm(roadTopY - surfT / 2),
          z: mm(cutFrontZ + frontRoadW / 2),
          label: roadLabel,
          dimsMm: `${cutL} × ${frontRoadW} × ${surfT} mm`,
        });
      }
      const backRoadW = cutBackZ - kerbFrontZ;
      if (backRoadW > 10) {
        createBoxMm(group, cutL, surfT, backRoadW, roadMat, {
          y: mm(roadTopY - surfT / 2),
          z: mm(kerbFrontZ + backRoadW / 2),
          label: roadLabel,
          dimsMm: `${cutL} × ${backRoadW} × ${surfT} mm`,
        });
      }

      // 4. Concrete gully surround (pierced for hollow outlet pipe — ZERO concrete blocking the bore!)
      const wallT = 150;
      const innerL = 520;
      const innerW = isFormer ? 520 : 565;
      const outerL = innerL + wallT * 2;
      const outerW = innerW + wallT * 2;
      const chamberCenterZ = grateZ;
      const wallTopY = roadTopY - frameDepth;
      const wallH = wallTopY - baseH;
      const potOuterR = 245;
      const potInnerR = 225;
      const slopeRad = 0.1; // min. 1:10 fall

      // Outlet pipe dimensions (starts flush at chamber/pot inner face!)
      const innerR = isFormer ? 75 : 112.5;
      const outerR = innerR + 14;
      const pipeLen = isFormer ? 720 : 620;
      // H 3107A/08A: invert exactly 400 mm above base slab top (pipeYStart = baseH + 400 + 112.5)
      // H 3109B: crown ~225 mm below grating underside (inside Min. 150–310 range)
      // H 3110B: trapped outlet invert at baseH + 545 mm (flush with water seal, Min. 85 mm trap hood)
      const pipeYStart = isFormer ? (isTrapped ? baseH + 620 : wallTopY - 300) : baseH + 400 + innerR;
      const pipeZStart = isFormer ? chamberCenterZ + potInnerR : chamberCenterZ + innerW / 2;
      const pipeZMid = pipeZStart + (pipeLen / 2) * Math.cos(slopeRad);
      const pipeYMid = pipeYStart - (pipeLen / 2) * Math.sin(slopeRad);

      // Hole center Y at the wall mid-plane (tracks exact 1:10 pipe centerline!)
      const holeOffsetAt = (zWorld) => pipeYStart - (zWorld - pipeZStart) * Math.tan(slopeRad);

      // Helper: Extrude a vertical wall slab along +Z with a clean circular bore for the outlet pipe
      const addPiercedWallZ = (wMm, yBotMm, yTopMm, zStartMm, zDepthMm, holeRMm, label) => {
        const hMm = yTopMm - yBotMm;
        const zMid = zStartMm + zDepthMm / 2;
        const holeY = holeOffsetAt(zMid) - yBotMm;
        const wShape = new THREE.Shape();
        wShape.moveTo(-wMm / 2, 0);
        wShape.lineTo(wMm / 2, 0);
        wShape.lineTo(wMm / 2, hMm);
        wShape.lineTo(-wMm / 2, hMm);
        wShape.closePath();
        if (holeRMm > 0 && holeY - holeRMm > 4 && holeY + holeRMm < hMm - 4) {
          const hole = new THREE.Path();
          hole.absarc(0, holeY, holeRMm, 0, Math.PI * 2, true);
          wShape.holes.push(hole);
        }
        const geo = new THREE.ExtrudeGeometry(wShape, {
          depth: zDepthMm,
          bevelEnabled: false,
          curveSegments: 28,
        });
        geo.scale(mm(1), mm(1), mm(1));
        const mesh = new THREE.Mesh(geo, mats.concreteExposed);
        mesh.position.set(0, mm(yBotMm), mm(zStartMm));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tagObject(mesh, label, `${wMm} × ${zDepthMm} × ${hMm} mm (Ø${holeRMm * 2} bore)`, 'Grade 20/20 Concrete');
        group.add(mesh);
      };

      // Base slab
      createBoxMm(group, outerL, baseH, outerW, mats.concreteExposed, {
        y: mm(baseH / 2),
        z: mm(chamberCenterZ),
        isFooting: true,
        label: 'Grade 20/20 Gully Base Slab (150 mm)',
        dimsMm: `${outerL} × ${outerW} × ${baseH} mm`,
        materialName: 'Grade 20/20 Concrete',
      });

      if (isFormer) {
        // H 3109B / H 3110B: SOLID concrete surround filling EVERY void around the circular Ø490 pot OD,
        // with a clean circular Ø178 bore punched straight through the front zone so the pipe is 100% OPEN!
        const surrFrontZ = chamberCenterZ + outerW / 2;
        const notchHalfX = Math.max(10, outerR - 2);
        const yCutLocal = Math.sqrt(Math.max(0, potOuterR * potOuterR - notchHalfX * notchHalfX));
        const pipeCutZ = chamberCenterZ + yCutLocal; // meets front pierced wall just inside outerR width (no concrete in bore!)
        const aNotch = Math.asin(Math.min(0.99, notchHalfX / potOuterR));

        // A) Single closed U-shaped contour around rear/sides of Ø490 pot OD (NO hole touching boundary!)
        const rearSurrShape = new THREE.Shape();
        rearSurrShape.moveTo(-outerL / 2, -outerW / 2);
        rearSurrShape.lineTo(outerL / 2, -outerW / 2);
        rearSurrShape.lineTo(outerL / 2, yCutLocal);
        rearSurrShape.lineTo(Math.sin(aNotch) * potOuterR, yCutLocal);
        rearSurrShape.absarc(0, 0, potOuterR, Math.PI / 2 - aNotch, Math.PI / 2 + aNotch, true);
        rearSurrShape.lineTo(-outerL / 2, yCutLocal);
        rearSurrShape.closePath();

        const rearGeo = new THREE.ExtrudeGeometry(rearSurrShape, {
          depth: wallH,
          bevelEnabled: false,
          curveSegments: 32,
        });
        rearGeo.scale(mm(1), mm(1), mm(1));
        rearGeo.rotateX(-Math.PI / 2);
        rearGeo.rotateY(Math.PI); // Now 2D +Y maps to 3D +Z!
        const rearSurr = new THREE.Mesh(rearGeo, mats.concreteExposed);
        rearSurr.position.set(0, mm(baseH), mm(chamberCenterZ));
        rearSurr.castShadow = true;
        rearSurr.receiveShadow = true;
        tagObject(
          rearSurr,
          'Solid Concrete Surround (H 3109B/10B)',
          `${outerL} × ${outerW} × ${wallH} mm (solid to Ø490 pot OD)`,
          'Grade 20/20 Concrete'
        );
        group.add(rearSurr);

        // B) Front pierced concrete wall zone (from pipeCutZ to surrFrontZ) with clean Ø178 bore for the outlet pipe!
        addPiercedWallZ(
          outerL,
          baseH,
          wallTopY,
          pipeCutZ,
          surrFrontZ - pipeCutZ,
          outerR,
          'Concrete Surround Front Wall (Pierced for Ø150 Outlet)'
        );

        // True closed-bottom gully former POT (25 mm solid bottom disc + 3 annular bands leaving front Ø150 port OPEN!)
        createCylMm(group, potOuterR, potOuterR, 25, lm.gullyPot, {
          y: mm(baseH + 12.5),
          z: mm(chamberCenterZ),
          label: 'Gully Former Pot Bottom (25 mm thick)',
          dimsMm: `Ø${potOuterR * 2} × 25 mm`,
          materialName: 'Vitrified Clay / Precast Conc. / UPVC',
        });

        const portBotY = pipeYStart - innerR;
        const portTopY = pipeYStart + innerR;
        const addPotRing = (y0, y1, openFront = false) => {
          const h = y1 - y0;
          if (h <= 1) return;
          if (!openFront) {
            const ps = new THREE.Shape();
            ps.absarc(0, 0, potOuterR, 0, Math.PI * 2, false);
            const ph = new THREE.Path();
            ph.absarc(0, 0, potInnerR, 0, Math.PI * 2, true);
            ps.holes.push(ph);
            const pg = new THREE.ExtrudeGeometry(ps, { depth: h, bevelEnabled: false, curveSegments: 28 });
            pg.scale(mm(1), mm(1), mm(1));
            pg.rotateX(-Math.PI / 2);
            const pm = new THREE.Mesh(pg, lm.gullyPot);
            pm.position.set(0, mm(y0), mm(chamberCenterZ));
            pm.castShadow = true;
            tagObject(
              pm,
              `${isTrapped ? 'Trapped' : 'Untrapped'} Gully Former Pot (Ø450 ID, closed bottom)`,
              `Ø450 ID × ${wallH} mm`,
              'Vitrified Clay / Precast Conc. / UPVC'
            );
            group.add(pm);
          } else {
            // Annular C-shaped band leaving the front (+Z) Ø150 outlet port completely OPEN!
            const halfAng = Math.asin(Math.min(0.95, innerR / potInnerR));
            const aStart = Math.PI / 2 + halfAng; // counter-clockwise from +X (+Y = +Z after rotateX+rotateY)
            const aEnd = (5 * Math.PI) / 2 - halfAng;
            const cs = new THREE.Shape();
            cs.absarc(0, 0, potOuterR, aStart, aEnd, false);
            cs.lineTo(Math.cos(aEnd) * potInnerR, Math.sin(aEnd) * potInnerR);
            cs.absarc(0, 0, potInnerR, aEnd, aStart, true);
            cs.closePath();
            const cg = new THREE.ExtrudeGeometry(cs, { depth: h, bevelEnabled: false, curveSegments: 28 });
            cg.scale(mm(1), mm(1), mm(1));
            cg.rotateX(-Math.PI / 2);
            cg.rotateY(Math.PI); // Now 2D +Y maps to 3D +Z!
            const cm = new THREE.Mesh(cg, lm.gullyPot);
            cm.position.set(0, mm(y0), mm(chamberCenterZ));
            cm.castShadow = true;
            tagObject(
              cm,
              'Gully Former Pot Wall (Pierced Ø150 Outlet Port)',
              `Ø450 ID × ${h} mm`,
              'Vitrified Clay / Precast Conc. / UPVC'
            );
            group.add(cm);
          }
        };

        const potTopY = wallTopY - 150; // exact Min. 900 mm inner depth (baseH+25 .. baseH+925), leaving 150 mm backfill rendering collar!
        addPotRing(baseH + 25, portBotY, false);
        addPotRing(portBotY, portTopY, true);
        addPotRing(portTopY, potTopY, false);

        // 150 mm cement-mortar backfill rendering collar between pot rim and grating frame (H 3109B / H 3110B Sec. B-B)
        const collarShape = new THREE.Shape();
        collarShape.absarc(0, 0, potOuterR, 0, Math.PI * 2, false);
        const collarHole = new THREE.Path();
        collarHole.absarc(0, 0, potInnerR, 0, Math.PI * 2, true);
        collarShape.holes.push(collarHole);
        const collarGeo = new THREE.ExtrudeGeometry(collarShape, { depth: wallTopY - potTopY, bevelEnabled: false, curveSegments: 28 });
        collarGeo.scale(mm(1), mm(1), mm(1));
        collarGeo.rotateX(-Math.PI / 2);
        const collarMesh = new THREE.Mesh(collarGeo, mats.mortarBed || mats.concreteExposed);
        collarMesh.position.set(0, mm(potTopY), mm(chamberCenterZ));
        collarMesh.receiveShadow = true;
        tagObject(
          collarMesh,
          'Backfill Rendering Collar (150 mm, H 3109B/10B)',
          `Ø${potInnerR * 2} ID × ${wallTopY - potTopY} mm`,
          '1:3 Cement-Sand Rendering'
        );
        group.add(collarMesh);

        // Terracotta spigot/socket collar joining pot wall directly to the hollow Ø150 outlet pipe!
        createHollowPipeMm(group, outerR + 12, innerR, 42, lm.gullyPot, {
          x: 0,
          y: mm(pipeYStart - 21 * Math.sin(slopeRad)),
          z: mm(chamberCenterZ + potOuterR + 4),
          rx: slopeRad,
          label: 'Outlet Socket Connection Collar (H 3109B/10B)',
          dimsMm: `Ø${(outerR + 12) * 2} OD / Ø${innerR * 2} ID × 42 mm`,
          materialName: 'Vitrified Clay / Precast Conc. / UPVC',
        });

        if (isTrapped) {
          // Water seal level flush with outlet pipe invert (portBotY = baseH + 545 mm)
          createCylMm(group, potInnerR - 2, potInnerR - 2, 14, lm.waterDark, {
            y: mm(portBotY - 7),
            z: mm(chamberCenterZ),
            label: 'Water Seal Level (Flush w/ Invert, H 3110B)',
            dimsMm: `Ø446 mm @ ${portBotY - baseH} mm above base`,
          });
          // Submerged trap baffle/hood enclosing the outlet mouth (extends 110 mm below water seal ≥ Min. 85 mm!)
          const hoodBotY = portBotY - 110;
          const hoodTopY = portTopY + 12;
          const hoodH = hoodTopY - hoodBotY;
          const hoodW = 210;
          createBoxMm(group, hoodW, hoodH, 16, lm.gullyPot, {
            x: 0,
            y: mm(hoodBotY + hoodH / 2),
            z: mm(chamberCenterZ + potInnerR - 68),
            label: 'Submerged Trap Hood / Baffle (110 mm Seal ≥ Min. 85, H 3110B)',
            dimsMm: `${hoodW} × 16 × ${hoodH} mm`,
            materialName: 'Vitrified Clay / Precast Conc. / UPVC',
          });
          createBoxMm(group, hoodW, 16, 70, lm.gullyPot, {
            x: 0,
            y: mm(hoodTopY - 8),
            z: mm(chamberCenterZ + potInnerR - 35),
            label: 'Trap Hood Top Cap (H 3110B)',
            dimsMm: `${hoodW} × 70 × 16 mm`,
            materialName: 'Vitrified Clay / Precast Conc. / UPVC',
          });
          // Removable stopper plug & 3 mm S.S. chain above water line near rodding eye
          createCylMm(group, 46, 42, 36, lm.gullyPot, {
            x: 0,
            y: mm(portTopY + 65),
            z: mm(chamberCenterZ + potInnerR - 24),
            rx: Math.PI / 2 - 0.1,
            label: 'Removable Stopper Plug (H 3110B)',
            dimsMm: 'Ø92 × 36 mm',
          });
          createCylMm(group, 3, 3, 210, lm.ssChain, {
            x: 0,
            y: mm(portTopY + 180),
            z: mm(chamberCenterZ + potInnerR - 14),
            label: '3 mm S.S. Plug Chain (H 3110B Note 2)',
            dimsMm: 'Ø3 × 210 mm',
          });
        }
      } else {
        // H 3107A / H 3108A: In-situ rectangular chamber (rear, left, right solid walls + PIERCED front wall!)
        createBoxMm(group, outerL, wallH, wallT, mats.concreteExposed, {
          y: mm(baseH + wallH / 2),
          z: mm(chamberCenterZ - innerW / 2 - wallT / 2),
          label: '150 mm Concrete Gully Wall (Rear)',
          dimsMm: `${outerL} × ${wallT} × ${wallH} mm`,
        });
        addPiercedWallZ(
          outerL,
          baseH,
          wallTopY,
          chamberCenterZ + innerW / 2,
          wallT,
          outerR,
          '150 mm Concrete Gully Wall (Front, Pierced Ø225)'
        );
        createBoxMm(group, wallT, wallH, innerW, mats.concreteExposed, {
          x: mm(-(innerL / 2 + wallT / 2)),
          y: mm(baseH + wallH / 2),
          z: mm(chamberCenterZ),
          label: '150 mm Concrete Gully Wall (Left)',
          dimsMm: `${wallT} × ${innerW} × ${wallH} mm`,
        });
        createBoxMm(group, wallT, wallH, innerW, mats.concreteExposed, {
          x: mm(innerL / 2 + wallT / 2),
          y: mm(baseH + wallH / 2),
          z: mm(chamberCenterZ),
          label: '150 mm Concrete Gully Wall (Right)',
          dimsMm: `${wallT} × ${innerW} × ${wallH} mm`,
        });
      }

      // 5. Rigid pavement ISOLATION JOINT on top surface — pure straight lines + 150×150 45° chamfers (H 3108A / H 3110B / Detail 'D' H 1107)
      if (isRigid || isTrapped) {
        const jL = outerL + 300; // 300 mm from inner face (= 150 mm past outer concrete wall) on both sides
        const jBackZ = kerbFrontZ; // terminates flush against kerb line
        const jFrontZ = chamberCenterZ + outerW / 2 + 150;
        const jD = jFrontZ - jBackZ;
        const hw = jL / 2;
        const c = 150; // 150×150 mm straight 45° corner chamfer
        const t = 22; // 22 mm sealing groove width
        const k = t * (Math.SQRT2 - 1); // exact perpendicular offset for 45° chamfer lines

        // Single closed U-shaped polygon (100% straight segments, zero curves; 2D +Y maps to 3D +Z after rotateX+rotateY)
        const jShape = new THREE.Shape();
        jShape.moveTo(-hw, 0);
        jShape.lineTo(-hw, jD - c);
        jShape.lineTo(-hw + c, jD);
        jShape.lineTo(hw - c, jD);
        jShape.lineTo(hw, jD - c);
        jShape.lineTo(hw, 0);
        jShape.lineTo(hw - t, 0);
        jShape.lineTo(hw - t, jD - c - k);
        jShape.lineTo(hw - c - k, jD - t);
        jShape.lineTo(-hw + c + k, jD - t);
        jShape.lineTo(-hw + t, jD - c - k);
        jShape.lineTo(-hw + t, 0);
        jShape.closePath();

        const jGeo = new THREE.ExtrudeGeometry(jShape, { depth: 24, bevelEnabled: false });
        jGeo.scale(mm(1), mm(1), mm(1));
        jGeo.rotateX(-Math.PI / 2);
        jGeo.rotateY(Math.PI); // Now 2D +Y -> 3D +Z (road side), y=0 -> kerb line
        const jointRing = new THREE.Mesh(jGeo, lm.jointSealant);
        jointRing.position.set(0, mm(roadTopY - 22), mm(jBackZ));
        tagObject(
          jointRing,
          "Isolation Joint Sealing Groove (Detail 'D', H 1107)",
          `${jL} × ${jD} mm (straight 150×150 chamfers, 22 mm wide)`,
          'Bituminous Filler & Sealant'
        );
        group.add(jointRing);
      }

      // 6. HOLLOW Outlet Drainage Pipe connected straight into chamber / gully former pot @ 1:10 fall!
      createHollowPipeMm(group, outerR, innerR, pipeLen, mats.pvcDuct, {
        x: 0,
        y: mm(pipeYMid),
        z: mm(pipeZMid),
        rx: slopeRad,
        label: `Hollow Outlet Pipe (Ø${innerR * 2} ID, Min. 1:10 Fall)`,
        dimsMm: `Ø${outerR * 2} OD / Ø${innerR * 2} ID × ${pipeLen} mm`,
        materialName: 'UPVC / Clay Carrier Pipe',
      });

      // 7. CAD-accurate Grating & Frame centered in opening (offset -30 mm toward kerb when adjacent)
      const gratingZ = isAway ? grateZ : grateZ - 30;
      if (grType === 'ga1_ci') {
        addGA1Frame(group, grateZ, roadTopY, lm.castIronDark, lm, frameDepth, false, isAway);
        addGA1GratingH3118C(group, gratingZ, roadTopY, lm.castIronFresh, false);
      } else if (grType === 'ga1_compound') {
        addGA1Frame(group, grateZ, roadTopY, lm.compound, lm, 110, true, isAway);
        addGA1GratingH3118C(group, gratingZ, roadTopY, lm.compound, true);
      } else if (grType === 'ga1_ms') {
        addGA1MildSteel(group, grateZ, roadTopY, lm.galvSteel, lm.castIronDark);
      } else {
        addGA2Rectangular(group, grateZ, roadTopY, lm);
      }

      const gLabel =
        gType === 'insitu_flex' ? 'H 3107A' : gType === 'insitu_rigid' ? 'H 3108A' : gType === 'former_untrapped' ? 'H 3109B' : 'H 3110B';
      return {
        group,
        summary: `${gLabel} · ${grType.toUpperCase()} · Weir: ${weir === 'none' ? 'None' : weir.toUpperCase()}`,
        dimensionsMm: { length: sceneL, width: fwW + cwW + 125, height: roadTopY + 125 },
      };
    },
  },
];
