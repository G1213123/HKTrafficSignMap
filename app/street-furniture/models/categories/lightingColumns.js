import * as THREE from 'three';
import { createBoxMm, createCylMm, mm } from '../geometryHelpers.js';

const HYD_LD_BASE =
  'https://www.hyd.gov.hk/en/technical_references/standard_drawings/ltg_standard_drawings/doc/';

// Official dimensions from HLDSDGE01-CL0002J (Jun 2018), CL0014D (Aug 2014), CL0003D (May 2007), CL0008C (Feb 2006), CL0009A (Jul 2005)
const COLUMN_SPECS = {
  '4.0': {
    heightMm: 4000,
    baseOdMm: 165,
    shaftOdMm: 76,
    surroundDiaMm: 350,
    plantingDepthMm: 900, // 0.8–1.0 m
    doorSillMm: 750,
    doorHeightMm: 700,
    doorWidthMm: 110,
    baseLenMm: 1655,
    maxProjM: 1.0,
    socketOdMm: 160,
    socketIdMm: 150,
    socketBlockDepthMm: 1000,
    adaptor: { a: 57, b: 97, c: 200, d: 120, e: 80, type: 'Type I' },
    guardCollarIdMm: 82,
    flange: { a: 400, b: 300, pcd: 424, slotW: 30, slotL: 50 },
    armOdMm: 48,
    lanternScale: 0.78,
    labelText: 'AF1234',
  },
  '5.1': {
    heightMm: 5100,
    baseOdMm: 165,
    shaftOdMm: 76,
    surroundDiaMm: 350,
    plantingDepthMm: 900, // 0.8–1.0 m
    doorSillMm: 750,
    doorHeightMm: 700,
    doorWidthMm: 110,
    baseLenMm: 1655,
    maxProjM: 1.5,
    socketOdMm: 160,
    socketIdMm: 150,
    socketBlockDepthMm: 1000,
    adaptor: { a: 57, b: 97, c: 200, d: 120, e: 80, type: 'Type I' },
    guardCollarIdMm: 82,
    flange: { a: 400, b: 300, pcd: 424, slotW: 30, slotL: 50 },
    armOdMm: 48,
    lanternScale: 0.84,
    labelText: 'AF1234',
  },
  '8.0': {
    heightMm: 8000,
    baseOdMm: 194,
    shaftOdMm: 114,
    surroundDiaMm: 420,
    plantingDepthMm: 1300, // 1.2–1.4 m
    doorSillMm: 900,
    doorHeightMm: 1000,
    doorWidthMm: 140,
    baseLenMm: 2085,
    maxProjM: 2.0,
    socketOdMm: 216,
    socketIdMm: 206,
    socketBlockDepthMm: 1000,
    adaptor: { a: 65, b: 140, c: 450, d: 170, e: 118, type: 'Type II' },
    guardCollarIdMm: 120,
    flange: { a: 400, b: 300, pcd: 424, slotW: 30, slotL: 50 },
    armOdMm: 60,
    lanternScale: 1.0,
    labelText: 'AF1234',
  },
  '10.0': {
    heightMm: 10000,
    baseOdMm: 219,
    shaftOdMm: 114,
    surroundDiaMm: 420,
    plantingDepthMm: 1550, // 1.4–1.7 m
    doorSillMm: 900,
    doorHeightMm: 1000,
    doorWidthMm: 140,
    baseLenMm: 2285,
    maxProjM: 2.0,
    socketOdMm: 216,
    socketIdMm: 206,
    socketBlockDepthMm: 1000,
    adaptor: { a: 65, b: 140, c: 450, d: 170, e: 118, type: 'Type II' },
    guardCollarIdMm: 120,
    flange: { a: 400, b: 300, pcd: 424, slotW: 30, slotL: 50 },
    armOdMm: 60,
    lanternScale: 1.08,
    labelText: 'AF1234',
  },
  '12.0': {
    heightMm: 12000,
    baseOdMm: 219,
    shaftOdMm: 140,
    surroundDiaMm: 520,
    plantingDepthMm: 1750, // 1.5–2.0 m
    doorSillMm: 900,
    doorHeightMm: 1000,
    doorWidthMm: 140,
    baseLenMm: 2485,
    maxProjM: 2.0,
    socketOdMm: 239,
    socketIdMm: 229,
    socketBlockDepthMm: 1200,
    adaptor: { a: 65, b: 140, c: 450, d: 170, e: 144, type: 'Type III' },
    guardCollarIdMm: 146,
    flange: { a: 400, b: 300, pcd: 424, slotW: 30, slotL: 50 },
    armOdMm: 60,
    lanternScale: 1.15,
    labelText: 'AF1234',
  },
};

function tagObject(mesh, label, dimsMm, materialName) {
  mesh.userData.label = label;
  mesh.userData.dimsMm = dimsMm;
  mesh.userData.materialName = materialName;
  return mesh;
}

function getLightingMats() {
  return {
    columnPaint: new THREE.MeshStandardMaterial({
      color: 0x9aa5af,
      roughness: 0.44,
      metalness: 0.56,
      userData: { materialLabel: 'Hot-Dip Galvanized Steel · Light Grey Finish' },
    }),
    columnDoor: new THREE.MeshStandardMaterial({
      color: 0x8f9aa5,
      roughness: 0.46,
      metalness: 0.54,
      userData: { materialLabel: 'Curved M.S. Door Panel (HLDSDGE01-CL0014D)' },
    }),
    gapDark: new THREE.MeshStandardMaterial({
      color: 0x20262c,
      roughness: 0.85,
      metalness: 0.15,
      userData: { materialLabel: '1 mm Door Shadow Gap / Cable Slot Recess' },
    }),
    galvSteel: new THREE.MeshStandardMaterial({
      color: 0xb6bec6,
      roughness: 0.34,
      metalness: 0.84,
      userData: { materialLabel: 'Hot-Dip Galvanized Grade 43 Steel (BS EN ISO 1461)' },
    }),
    ssFastener: new THREE.MeshStandardMaterial({
      color: 0xd6dde4,
      roughness: 0.24,
      metalness: 0.92,
      userData: { materialLabel: 'Stainless Steel Locking Hardware (CL0016/17)' },
    }),
    rubberPad: new THREE.MeshStandardMaterial({
      color: 0x1e2024,
      roughness: 0.9,
      metalness: 0.04,
      userData: { materialLabel: '3 × 30 mm Rubber Liner Pad (CL0008C)' },
    }),
    lanternBody: new THREE.MeshStandardMaterial({
      color: 0x4b535c,
      roughness: 0.4,
      metalness: 0.62,
      userData: { materialLabel: 'Die-Cast Aluminium LED Road Lantern (Representative)' },
    }),
    lanternHeatsink: new THREE.MeshStandardMaterial({
      color: 0x3b424a,
      roughness: 0.48,
      metalness: 0.65,
      userData: { materialLabel: 'Die-Cast Aluminium Cooling Ribs' },
    }),
    lanternLens: new THREE.MeshStandardMaterial({
      color: 0xfff7e2,
      emissive: 0xffe4aa,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.05,
      userData: { materialLabel: 'Flat Tempered Glass LED Optic Lens' },
    }),
    slotDark: new THREE.MeshStandardMaterial({
      color: 0x14171a,
      roughness: 0.92,
      metalness: 0.05,
      userData: { materialLabel: '150 × 75 mm Cable Entry Slot' },
    }),
  };
}

function makeColumnNumberTexture(text) {
  if (typeof document === 'undefined') return null;
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5f6f7';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c9ced4';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = '#111417';
  ctx.font = 'bold 58px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = text.split('');
  const topPad = 50;
  const step = (h - topPad * 2) / Math.max(1, chars.length - 1);
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, w / 2, topPad + idx * step);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeLetterBadgeTexture(letter) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5f6f7';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#111417';
  ctx.font = 'bold 46px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createArcPatchMm(parent, radiusMm, halfAngleRad, heightMm, mat, opts = {}) {
  const geo = new THREE.CylinderGeometry(
    mm(radiusMm),
    mm(radiusMm),
    mm(heightMm),
    18,
    1,
    true,
    -halfAngleRad,
    halfAngleRad * 2
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  if (opts.ry) mesh.rotation.y = opts.ry;
  mesh.castShadow = !!opts.castShadow;
  mesh.receiveShadow = true;
  tagObject(mesh, opts.label || 'Column Patch', opts.dimsMm || '', opts.materialName || mat?.userData?.materialLabel || '');
  parent.add(mesh);
  return mesh;
}

function addColumnDoor(group, spec, lm) {
  const rBase = spec.baseOdMm / 2;
  const halfAng = Math.min(0.95, (spec.doorWidthMm / 2) / rBase);
  const doorCenterY = spec.doorSillMm + spec.doorHeightMm / 2;

  // Dark 1 mm shadow-gap backing border (2 mm taller/wider so crisp outline shows all around)
  createArcPatchMm(group, rBase + 1.2, halfAng + 0.035, spec.doorHeightMm + 10, lm.gapDark, {
    y: mm(doorCenterY),
    label: 'Door Aperture 1 mm Watershed Gap (CL0014D)',
    dimsMm: `${spec.doorWidthMm} × ${spec.doorHeightMm} mm`,
    materialName: 'Weather Seal / Shadow Gap',
  });

  // Curved steel door panel (proud +2.2 mm off base shaft)
  createArcPatchMm(group, rBase + 2.4, halfAng, spec.doorHeightMm, lm.columnDoor, {
    y: mm(doorCenterY),
    castShadow: true,
    label: 'Lighting Column Access Door (CL0014D)',
    dimsMm: `${spec.doorWidthMm} × ${spec.doorHeightMm} mm @ E=${spec.doorSillMm} mm`,
    materialName: 'Curved M.S. Door Panel',
  });

  // Top anchoring screw (Ø12 mm hole, 15 mm below top edge per CL0014D)
  const topScrewY = spec.doorSillMm + spec.doorHeightMm - 15;
  createCylMm(group, 6.5, 6.5, 6, lm.ssFastener, {
    y: mm(topScrewY),
    z: mm(rBase + 4),
    rx: Math.PI / 2,
    label: 'Top Anchoring Screw (Ø12 mm, CL0014D / CL0020B)',
    dimsMm: 'Ø13 × 6 mm',
  }, 12);

  // Bottom recessed guard plate + stainless steel triangular-headed locking screw (40 mm above bottom edge, CL0014D + CL0016)
  const lockY = spec.doorSillMm + 40;
  createCylMm(group, 19, 19, 5, lm.gapDark, {
    y: mm(lockY),
    z: mm(rBase + 3),
    rx: Math.PI / 2,
    label: 'Guard Plate Recess (Ø25 hole, CL0016)',
    dimsMm: 'Ø38 × 5 mm',
  }, 18);
  createCylMm(group, 9, 9, 7, lm.ssFastener, {
    y: mm(lockY),
    z: mm(rBase + 4.5),
    rx: Math.PI / 2,
    label: 'Triangular-Headed Locking Screw (CL0016 / CL0017)',
    dimsMm: 'M12 Triangular Head S.S.',
  }, 3);
}

function addNumberLabel(group, spec, armType) {
  const tex = makeColumnNumberTexture(spec.labelText);
  if (!tex) return;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.55,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    userData: { materialLabel: 'Stencil Painted Numbering on White Coat (CL0001H)' },
  });
  const isBaseZone = 2000 < spec.baseLenMm;
  const rAtLabel = (isBaseZone ? spec.baseOdMm : spec.shaftOdMm) / 2;
  const labelH = 380;
  const labelW = 68;
  const halfAng = Math.min(0.65, (labelW / 2) / rAtLabel);

  // Per CL0001H: positioned at ~2.0 m height facing driving direction (30° off lateral axis)
  createArcPatchMm(group, rAtLabel + 1.4, halfAng, labelH, mat, {
    y: mm(2000),
    ry: Math.PI / 2 - Math.PI / 6,
    label: 'Public Lighting Column Numbering (CL0001H)',
    dimsMm: `AF1234 · 38 mm Arial Vertical @ 2.0 m H`,
    materialName: 'Black Stencil on White Backing Coat',
  });

  if (armType === 'double') {
    createArcPatchMm(group, rAtLabel + 1.4, halfAng, labelH, mat, {
      y: mm(2000),
      ry: -Math.PI / 2 - Math.PI / 6,
      label: 'Public Lighting Column Numbering — Opp. Side (CL0001H)',
      dimsMm: `AF1234 · 38 mm Arial Vertical @ 2.0 m H`,
      materialName: 'Black Stencil on White Backing Coat',
    });
    // Small 'A' and 'B' lantern designation tags 76 mm tall above numbering (CL0001H Note 2)
    for (const [ltr, ry] of [['A', 0], ['B', Math.PI]]) {
      const bTex = makeLetterBadgeTexture(ltr);
      if (!bTex) continue;
      const bMat = new THREE.MeshStandardMaterial({
        map: bTex,
        roughness: 0.55,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      createArcPatchMm(group, rAtLabel + 1.4, Math.min(0.5, 28 / rAtLabel), 64, bMat, {
        y: mm(2260),
        ry,
        label: `Lantern Designation '${ltr}' (CL0001H)`,
        dimsMm: '38 mm Arial',
      });
    }
  }
}

function addAntiClimbingGuard(group, spec, lm) {
  // Per HLDSDGE01-CL0008C: collar ØD (82/120/146 mm), 30 mm tall, 5 mm thick, 3×30 rubber pad,
  // 2 × M10 S.S. bolted split lugs, 10 × Ø10 mm spikes (250 mm horiz + 50 mm bent down 45°)
  const guardY = Math.max(spec.baseLenMm + 200, 2350);
  const innerR = spec.guardCollarIdMm / 2;
  const outerR = innerR + 5;

  // Inner 3×30 mm rubber liner pad
  const padGeo = new THREE.CylinderGeometry(mm(innerR), mm(innerR), mm(30), 28, 1, true);
  const padMesh = new THREE.Mesh(padGeo, lm.rubberPad);
  padMesh.position.y = mm(guardY);
  tagObject(padMesh, '3 × 30 mm Rubber Liner Pad (CL0008C)', `Ø${spec.guardCollarIdMm} × 30 mm`, 'Rubber');
  group.add(padMesh);

  // Split galvanized collar (two 174° arcs leaving 5 mm clamp gap on ±Z)
  const collarShape = new THREE.Shape();
  collarShape.absarc(0, 0, outerR, 0.08, Math.PI - 0.08, false);
  collarShape.absarc(0, 0, innerR, Math.PI - 0.08, 0.08, true);
  collarShape.closePath();
  const collarGeo = new THREE.ExtrudeGeometry(collarShape, { depth: 30, bevelEnabled: false, curveSegments: 24 });
  collarGeo.scale(mm(1), mm(1), mm(1));
  collarGeo.rotateX(-Math.PI / 2);

  for (const rotY of [0, Math.PI]) {
    const half = new THREE.Mesh(collarGeo, lm.galvSteel);
    half.position.y = mm(guardY - 15);
    half.rotation.y = rotY;
    half.castShadow = true;
    tagObject(half, 'Anti-Climbing Guard Collar Half (CL0008C)', `Ø${spec.guardCollarIdMm} ID × 30 × 5 mm`, 'Hot-Dip Galv. M.S.');
    group.add(half);
  }

  // Clamp lug ears + M10 S.S. bolts at ±X (angle 0 and PI)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      createBoxMm(group, 25, 30, 5, lm.galvSteel, {
        x: mm(sx * (outerR + 12)),
        y: mm(guardY),
        z: mm(sz * 5),
        label: 'Guard Collar Clamp Lug (CL0008C)',
        dimsMm: '25 × 30 × 5 mm',
      });
    }
    createCylMm(group, 5, 5, 28, lm.ssFastener, {
      x: mm(sx * (outerR + 14)),
      y: mm(guardY),
      rx: Math.PI / 2,
      label: 'M10 S.S. Clamp Bolt & Nut (CL0008C)',
      dimsMm: 'M10 × 28 mm',
    }, 6);
  }

  // 10 radial spikes spaced every 30°, skipping 0° and 180° where bolted lugs sit
  const spikeAnglesDeg = [30, 60, 90, 120, 150, 210, 240, 270, 300, 330];
  const horizLen = 250;
  const bendLen = 50;
  const dx = bendLen * Math.cos(Math.PI / 4);
  const dy = -bendLen * Math.sin(Math.PI / 4);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(mm(outerR - 1), 0, 0),
    new THREE.Vector3(mm(outerR + horizLen), 0, 0),
    new THREE.Vector3(mm(outerR + horizLen + dx), mm(dy), 0),
  ]);
  const spikeGeo = new THREE.TubeGeometry(curve, 14, mm(5), 8, false);
  const tipGeo = new THREE.ConeGeometry(mm(5), mm(22), 8);
  tipGeo.rotateZ((-3 * Math.PI) / 4);

  for (const deg of spikeAnglesDeg) {
    const spikeGrp = new THREE.Group();
    spikeGrp.position.y = mm(guardY);
    spikeGrp.rotation.y = (deg * Math.PI) / 180;
    const body = new THREE.Mesh(spikeGeo, lm.galvSteel);
    body.castShadow = true;
    tagObject(body, 'Anti-Climbing Spike Ø10 (CL0008C)', 'Ø10 × 250 + 50 mm @ 45°', 'Hot-Dip Galv. M.S.');
    spikeGrp.add(body);
    const tip = new THREE.Mesh(tipGeo, lm.galvSteel);
    tip.position.set(mm(outerR + horizLen + dx + 7), mm(dy - 7), 0);
    tip.castShadow = true;
    spikeGrp.add(tip);
    group.add(spikeGrp);
  }
}

function addBracketAndLantern(group, spec, armType, projM, tiltDeg, lm) {
  const topY = spec.heightMm;
  const rShaft = spec.shaftOdMm / 2;

  if (armType === 'post_top') {
    const ad = spec.adaptor;
    // HLDSDGE01-CL0009A sleeve adaptor
    createCylMm(group, ad.e / 2 + 5, ad.e / 2 + 5, ad.c, lm.galvSteel, {
      y: mm(topY - ad.c / 2 + 12),
      label: `Post-Top Lantern Adaptor Sleeve (${ad.type}, CL0009A)`,
      dimsMm: `Ø${ad.e} ID × ${ad.c} mm`,
    }, 24);
    createCylMm(group, ad.e / 2 + 10, ad.e / 2 + 10, 6, lm.galvSteel, {
      y: mm(topY + 12),
      label: 'Adaptor Top Flange Plate (5 mm proj., CL0009A)',
      dimsMm: `Ø${ad.e + 20} × 6 mm`,
    }, 24);
    // 8 × M10 tapped socket set screws (2 rings × 4)
    for (const ry of [topY - ad.c + 42, topY - ad.c + 42 + ad.d]) {
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        createCylMm(group, 5, 5, 8, lm.ssFastener, {
          x: mm(Math.cos(ang) * (ad.e / 2 + 6)),
          y: mm(ry),
          z: mm(Math.sin(ang) * (ad.e / 2 + 6)),
          ry: -ang,
          rz: Math.PI / 2,
          label: 'M10 Hex Socket Set Screw (CL0009A)',
          dimsMm: 'M10',
        }, 6);
      }
    }
    // Spigot neck (ØA × B)
    createCylMm(group, ad.a / 2, ad.a / 2, ad.b, lm.galvSteel, {
      y: mm(topY + 15 + ad.b / 2),
      label: `Post-Top Spigot (${ad.type}, CL0009A)`,
      dimsMm: `Ø${ad.a} OD × ${ad.b} mm`,
    }, 20);
    // Sleek circular post-top LED lantern (representative luminaire)
    const lY = topY + 15 + ad.b;
    const s = spec.lanternScale;
    createCylMm(group, 95 * s, 50 * s, 60 * s, lm.lanternBody, {
      y: mm(lY + 30 * s),
      label: 'Post-Top Lantern Mount (Representative)',
      dimsMm: `Ø${Math.round(190 * s)} × ${Math.round(60 * s)} mm`,
    }, 24);
    createCylMm(group, 210 * s, 225 * s, 14 * s, lm.lanternLens, {
      y: mm(lY + 67 * s),
      label: 'Post-Top LED Optic Diffuser (Representative)',
      dimsMm: `Ø${Math.round(450 * s)} mm`,
    }, 28);
    createCylMm(group, 140 * s, 240 * s, 62 * s, lm.lanternBody, {
      y: mm(lY + 105 * s),
      label: 'Post-Top LED Canopy (Representative)',
      dimsMm: `Ø${Math.round(480 * s)} × ${Math.round(62 * s)} mm`,
    }, 28);
    return;
  }

  // Single or Double Arm Bracket (CL0002J)
  const collarH = 220;
  createCylMm(group, rShaft + 5, rShaft + 5, collarH, lm.columnPaint, {
    y: mm(topY - collarH / 2 + 20),
    label: 'Bracket Mounting Collar',
    dimsMm: `Ø${spec.shaftOdMm + 10} × ${collarH} mm`,
  }, 20);
  // Flat welded top cap
  createCylMm(group, rShaft + 8, rShaft + 8, 12, lm.columnPaint, {
    y: mm(topY + 26),
    label: 'Column Top Cap',
    dimsMm: `Ø${spec.shaftOdMm + 16} × 12 mm`,
  }, 20);

  const clampedProjMm = Math.min(projM, spec.maxProjM) * 1000;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const dirs = armType === 'double' ? [1, -1] : [1];
  const armR = spec.armOdMm / 2;
  const armOriginY = topY - 40;
  const ls = spec.lanternScale;

  for (const dir of dirs) {
    const armGrp = new THREE.Group();
    armGrp.position.set(0, mm(armOriginY), 0);
    // Project along +X (dir=1) and -X (dir=-1); positive tilt raises tip upward
    armGrp.rotation.y = dir === 1 ? 0 : Math.PI;
    armGrp.rotation.z = tiltRad;

    // Subtle root gusset web connecting bracket underside to shaft collar
    const webShape = new THREE.Shape();
    webShape.moveTo(0, -140);
    webShape.lineTo(180, -armR + 2);
    webShape.lineTo(0, -armR + 2);
    webShape.closePath();
    const webGeo = new THREE.ExtrudeGeometry(webShape, { depth: 8, bevelEnabled: false });
    webGeo.scale(mm(1), mm(1), mm(1));
    webGeo.translate(0, 0, mm(-4));
    const webMesh = new THREE.Mesh(webGeo, lm.columnPaint);
    webMesh.position.x = mm(rShaft);
    webMesh.castShadow = true;
    tagObject(webMesh, 'Bracket Root Gusset Plate', '180 × 140 × 8 mm', 'Galv. Mild Steel');
    armGrp.add(webMesh);

    // Tubular steel outreach arm
    const armGeo = new THREE.CylinderGeometry(mm(armR * 0.88), mm(armR), mm(clampedProjMm), 16);
    armGeo.rotateZ(-Math.PI / 2);
    const armMesh = new THREE.Mesh(armGeo, lm.columnPaint);
    armMesh.position.x = mm(rShaft + clampedProjMm / 2 - 20);
    armMesh.castShadow = true;
    tagObject(
      armMesh,
      `Bracket Arm (F=${(clampedProjMm / 1000).toFixed(1)} m, θ=${tiltDeg}°)`,
      `Ø${spec.armOdMm}–${Math.round(spec.armOdMm * 0.88)} × ${clampedProjMm} mm`,
      'Hot-Dip Galv. Steel · Light Grey'
    );
    armGrp.add(armMesh);

    // Die-cast LED Cobrahead Road Lantern housing (representative luminaire)
    const lX = rShaft + clampedProjMm - 20;
    const bodyL = 560 * ls;
    const bodyW = 260 * ls;
    const bodyH = 72 * ls;

    // Tapered aerodynamic profile in XY extruded along Z
    const lShape = new THREE.Shape();
    lShape.moveTo(-60 * ls, -bodyH * 0.35);
    lShape.lineTo(bodyL - 60 * ls, -bodyH * 0.35);
    lShape.lineTo(bodyL - 40 * ls, bodyH * 0.25);
    lShape.lineTo(bodyL * 0.48, bodyH * 0.65);
    lShape.lineTo(-40 * ls, bodyH * 0.55);
    lShape.lineTo(-80 * ls, bodyH * 0.15);
    lShape.closePath();

    const lGeo = new THREE.ExtrudeGeometry(lShape, {
      depth: bodyW,
      bevelEnabled: true,
      bevelThickness: 10 * ls,
      bevelSize: 8 * ls,
      bevelSegments: 2,
    });
    lGeo.scale(mm(1), mm(1), mm(1));
    lGeo.translate(0, 0, mm(-bodyW / 2));
    const lMesh = new THREE.Mesh(lGeo, lm.lanternBody);
    lMesh.position.set(mm(lX), mm(14 * ls), 0);
    lMesh.castShadow = true;
    tagObject(
      lMesh,
      'LED Road Lantern Housing (Representative)',
      `${Math.round(bodyL)} × ${Math.round(bodyW)} × ${Math.round(bodyH)} mm`,
      'Die-Cast Aluminium (IP66)'
    );
    armGrp.add(lMesh);

    // Top cooling fins
    for (let i = -2; i <= 2; i++) {
      createBoxMm(armGrp, 240 * ls, 10 * ls, 8 * ls, lm.lanternHeatsink, {
        x: mm(lX + 160 * ls),
        y: mm(bodyH * 0.72),
        z: mm(i * 36 * ls),
        label: 'Lantern Heat-Sink Fin',
        dimsMm: `${Math.round(240 * ls)} × 8 × 10 mm`,
      });
    }

    // Flat tempered glass LED optic lens underneath
    createBoxMm(armGrp, 340 * ls, 12 * ls, 175 * ls, lm.lanternLens, {
      x: mm(lX + 260 * ls),
      y: mm(-bodyH * 0.22),
      label: 'Flat Glass LED Optic Lens (Representative)',
      dimsMm: `${Math.round(340 * ls)} × ${Math.round(175 * ls)} mm`,
    });

    // Small daylight photocell sensor cap on lantern top
    createCylMm(armGrp, 18 * ls, 20 * ls, 34 * ls, lm.ssFastener, {
      x: mm(lX + 10 * ls),
      y: mm(bodyH * 0.78),
      label: 'Photocell Control Node',
      dimsMm: 'Ø38 × 34 mm',
    }, 12);

    group.add(armGrp);
  }
}

function addFoundation(group, spec, foundationType, mats, lm) {
  if (foundationType === 'planted') {
    // HLDSDGE01-CL0002J: cylindrical Grade 30/20 concrete surround ØC × depth D
    const depth = spec.plantingDepthMm;
    createCylMm(group, spec.surroundDiaMm / 2, spec.surroundDiaMm / 2, depth - 3, mats.concreteFooting, {
      y: mm(-3 - (depth - 3) / 2),
      isFooting: true,
      label: 'Grade 30/20 Concrete Surround (CL0002J)',
      dimsMm: `Ø${spec.surroundDiaMm} × ${depth} mm (BS 5649)`,
      materialName: 'Grade 30/20 Concrete',
    }, 28);
    // Underground 150 × 75 mm cable entry slot on base root (CL0002J)
    createBoxMm(group, 40, 150, 75, lm.slotDark, {
      x: mm(spec.baseOdMm / 2 - 12),
      y: mm(-350),
      isFooting: true,
      label: '150 × 75 mm Cable Entry Slot (CL0002J)',
      dimsMm: '150 × 75 mm',
    });
  } else if (foundationType === 'socket') {
    // HLDSDGE01-CL0003D: 1000×1000 Grade 30/20 block + galvanized socket protruding 100 mm above ground
    const blkDepth = spec.socketBlockDepthMm;
    createBoxMm(group, 1000, blkDepth, 1000, mats.concreteFooting, {
      y: mm(-75 - blkDepth / 2),
      isFooting: true,
      label: 'Grade 30/20 Pole Socket Concrete Block (CL0003D)',
      dimsMm: `1000 × 1000 × ${blkDepth} mm`,
      materialName: 'Grade 30/20 Concrete',
    });
    const sockTopY = 100;
    const sockBotY = -75 - blkDepth + 100;
    const sockH = sockTopY - sockBotY;
    // Reconcile CL0002J (Jun 2018) base ODs with CL0003D (May 2007) nominal sockets (4/5.1m Ø165>Ø150, 10m Ø219>Ø206)
    const effSocketIdMm = Math.max(spec.socketIdMm, spec.baseOdMm + 12);
    const effSocketOdMm = Math.max(spec.socketOdMm, effSocketIdMm + 10);
    const socketOversized = effSocketIdMm > spec.socketIdMm;
    const rOut = effSocketOdMm / 2;
    const rIn = effSocketIdMm / 2;
    const sockShape = new THREE.Shape();
    sockShape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
    const sockHole = new THREE.Path();
    sockHole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
    sockShape.holes.push(sockHole);
    const sockGeo = new THREE.ExtrudeGeometry(sockShape, { depth: sockH, bevelEnabled: false, curveSegments: 24 });
    sockGeo.scale(mm(1), mm(1), mm(1));
    sockGeo.rotateX(-Math.PI / 2);
    const sockMesh = new THREE.Mesh(sockGeo, lm.galvSteel);
    sockMesh.position.y = mm(sockBotY);
    sockMesh.castShadow = true;
    tagObject(
      sockMesh,
      socketOversized
        ? `Galvanized Pole Socket Sleeve (Sized for CL0002J Base)`
        : 'Galvanized Pole Socket Sleeve (CL0003D)',
      `Ø${effSocketOdMm} OD / Ø${effSocketIdMm} ID × ${sockH} mm`,
      'Grade 43 Steel · Hot-Dip Galv.'
    );
    group.add(sockMesh);

    // 600 × 600 × 10 mm base plate
    createBoxMm(group, 600, 10, 600, lm.galvSteel, {
      y: mm(sockBotY + 5),
      isFooting: true,
      label: 'Pole Socket Base Plate (600 sq. × 10 mm, CL0003D)',
      dimsMm: '600 × 600 × 10 mm',
    });

    // 4 × 10 mm thick triangular stiffener webs (200 mm tall)
    const webShape = new THREE.Shape();
    webShape.moveTo(rOut - 2, 10);
    webShape.lineTo(280, 10);
    webShape.lineTo(rOut - 2, 210);
    webShape.closePath();
    const webGeo = new THREE.ExtrudeGeometry(webShape, { depth: 10, bevelEnabled: false });
    webGeo.scale(mm(1), mm(1), mm(1));
    webGeo.translate(0, 0, mm(-5));
    for (let i = 0; i < 4; i++) {
      const wm = new THREE.Mesh(webGeo, lm.galvSteel);
      wm.position.y = mm(sockBotY);
      wm.rotation.y = (i * Math.PI) / 2;
      wm.userData.isFooting = true;
      tagObject(wm, '10 mm Stiffener Web (4 No., CL0003D)', '200 mm tall × 10 mm thk', 'Grade 43 Steel');
      group.add(wm);
    }

    // Cable entry slot on socket wall (150 × 75 mm)
    createBoxMm(group, 25, 150, 75, lm.slotDark, {
      x: mm(rOut - 4),
      y: mm(-500),
      isFooting: true,
      label: '150 × 75 mm Socket Cable Entry Slot (CL0003D)',
      dimsMm: '150 × 75 mm',
    });
  } else {
    // HLDSDGE01-CL0021C: Flange Plate (400×400×25 mm MS plate, 4 kidney slots on 424 P.C.D., Ø120 centre hole)
    const fl = spec.flange;
    const plateT = 25;
    const pShape = new THREE.Shape();
    pShape.moveTo(-fl.a / 2, -fl.a / 2);
    pShape.lineTo(fl.a / 2, -fl.a / 2);
    pShape.lineTo(fl.a / 2, fl.a / 2);
    pShape.lineTo(-fl.a / 2, fl.a / 2);
    pShape.closePath();

    // Central Ø120 mm cable hole
    const centerHole = new THREE.Path();
    centerHole.absarc(0, 0, 60, 0, Math.PI * 2, true);
    pShape.holes.push(centerHole);

    // 4 × kidney slots (30×50 mm) at 424 P.C.D. corners (b = 300 mm square spacing)
    const cornerOff = fl.b / 2;
    const boltPositions = [
      [-cornerOff, -cornerOff],
      [cornerOff, -cornerOff],
      [cornerOff, cornerOff],
      [-cornerOff, cornerOff],
    ];
    for (const [bx, bz] of boltPositions) {
      const kPath = new THREE.Path();
      const ang = Math.atan2(bz, bx);
      const r = fl.slotW / 2;
      const hs = (fl.slotL - fl.slotW) / 2;
      const tx = (lx, ly) => [bx + lx * Math.cos(ang) - ly * Math.sin(ang), bz + lx * Math.sin(ang) + ly * Math.cos(ang)];
      for (let i = 0; i <= 8; i++) {
        const a = -Math.PI / 2 + (i / 8) * Math.PI;
        const [px, py] = tx(hs + Math.cos(a) * r, Math.sin(a) * r);
        if (i === 0) kPath.moveTo(px, py);
        else kPath.lineTo(px, py);
      }
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI / 2 + (i / 8) * Math.PI;
        const [px, py] = tx(-hs + Math.cos(a) * r, Math.sin(a) * r);
        kPath.lineTo(px, py);
      }
      kPath.closePath();
      pShape.holes.push(kPath);
    }

    const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: plateT, bevelEnabled: false, curveSegments: 16 });
    pGeo.scale(mm(1), mm(1), mm(1));
    pGeo.rotateX(-Math.PI / 2);
    const plate = new THREE.Mesh(pGeo, lm.galvSteel);
    plate.position.y = mm(0);
    plate.castShadow = true;
    tagObject(
      plate,
      'Flange Plate (400×400×25 mm, CL0021C)',
      `${fl.a} × ${fl.a} × ${plateT} mm · 4 Kidney Holes on Ø${fl.pcd} P.C.D.`,
      'Mild Steel · Hot-Dip Galv.'
    );
    group.add(plate);

    // 4 × M24 anchor bolt studs, washers & hex nuts
    for (const [bx, bz] of boltPositions) {
      createCylMm(group, 24, 24, 6, lm.ssFastener, {
        x: mm(bx),
        y: mm(plateT + 3),
        z: mm(bz),
        label: 'Anchor Bolt Washer',
        dimsMm: 'Ø48 × 6 mm',
      }, 16);
      createCylMm(group, 20, 20, 20, lm.ssFastener, {
        x: mm(bx),
        y: mm(plateT + 16),
        z: mm(bz),
        label: 'M24 Hex Holding-Down Nut',
        dimsMm: 'M24 Hex',
      }, 6);
      createCylMm(group, 12, 12, 42, lm.ssFastener, {
        x: mm(bx),
        y: mm(plateT + 24),
        z: mm(bz),
        label: 'M24 Anchor Bolt Stud',
        dimsMm: 'Ø24 × 42 mm proj.',
      }, 12);
    }

    // Concrete mounting plinth below flange plate
    createBoxMm(group, 600, 300, 600, mats.concreteFooting, {
      y: mm(-153),
      isFooting: true,
      label: 'Concrete Mounting Plinth (Grade 30/20)',
      dimsMm: '600 × 600 × 300 mm',
      materialName: 'Grade 30/20 Concrete',
    });
  }
}

export const LIGHTING_COLUMN_MODELS = [
  {
    id: 'cl0002',
    drawingNo: 'HLDSDGE01-CL0001 – CL0021',
    title: 'Conventional Public Lighting Column (Lamp Post)',
    category: 'Lighting',
    pdfUrl: `${HYD_LD_BASE}hldsdge01-cl0002j.pdf`,
    description:
      'Hong Kong HyD Lighting Division conventional public lighting column covering 4 m to 12 m mounting heights (HLDSDGE01-CL0002J), swaged shaft/base joint (CL0012), curved access door & triangular lock (CL0014D/CL0016), numbering stencil (CL0001H), anti-climbing guard (CL0008C), post-top adaptor (CL0009A), pole socket foundation (CL0003D), and flange plate (CL0021C).',
    specs: {
      steel: 'Grade 43 steel to BS 4360 · Hot-dip galvanized to BS EN ISO 1461 (painted light grey)',
      concrete: 'Grade 30/20 concrete surround Ø350–Ø520 mm (CL0002J) or 1000×1000 block (CL0003D)',
      finish: 'Use Footings toggle to inspect underground planting depth, cable slot & pole socket webs',
      notes: '15 m column omitted (CL0002J Note 2). For 4/5.1/10 m socket mounts, sleeve ID is sized to CL0002J (2018) base OD + 12 mm (nominal CL0003D 2007 IDs match older CL0014D). Lantern head is representative.',
    },
    params: [
      {
        key: 'heightM',
        label: 'Column Height A (CL0002J)',
        type: 'select',
        default: '8.0',
        options: [
          { value: '4.0', label: '4.0 m — Footpath / Village (Ø165 Base)' },
          { value: '5.1', label: '5.1 m — Minor Road (Ø165 Base)' },
          { value: '8.0', label: '8.0 m — Distributor Road (Ø194 Base)' },
          { value: '10.0', label: '10.0 m — Primary Road (Ø219 Base)' },
          { value: '12.0', label: '12.0 m — Trunk / Expressway (Ø219 Base)' },
        ],
      },
      {
        key: 'armType',
        label: 'Bracket / Arm Arrangement',
        type: 'select',
        default: 'single',
        options: [
          { value: 'single', label: 'Single Arm (CL0001H / CL0002J)' },
          { value: 'double', label: 'Double Arm (CL0001H / CL0002J)' },
          { value: 'post_top', label: 'Post-Top Adaptor (CL0009A)' },
        ],
      },
      {
        key: 'projM',
        label: 'Bracket Projection F (m)',
        type: 'select',
        default: '1.5',
        showWhen: (p) => p.armType !== 'post_top',
        options: [
          { value: '0.5', label: '0.5 m' },
          { value: '1.0', label: '1.0 m' },
          { value: '1.5', label: '1.5 m (max 1.0 m on 4 m col.)' },
          { value: '2.0', label: '2.0 m (8–12 m columns)' },
        ],
      },
      {
        key: 'tiltDeg',
        label: 'Bracket Tilt Angle θ',
        type: 'select',
        default: '5',
        showWhen: (p) => p.armType !== 'post_top',
        options: [
          { value: '0', label: '0° (Horizontal)' },
          { value: '5', label: '5° Uplift' },
          { value: '10', label: '10° Uplift' },
          { value: '15', label: '15° Uplift' },
        ],
      },
      {
        key: 'foundation',
        label: 'Foundation / Base Mounting',
        type: 'select',
        default: 'planted',
        options: [
          { value: 'planted', label: 'Direct-Planted Concrete Surround (CL0002J)' },
          { value: 'socket', label: 'Pole Socket Foundation (CL0003D)' },
          { value: 'flanged', label: 'Flanged Base Plate 400×400 (CL0021C)' },
        ],
      },
      {
        key: 'antiClimb',
        label: 'Anti-Climbing Guard (CL0008C)',
        type: 'select',
        default: 'none',
        options: [
          { value: 'none', label: 'None' },
          { value: 'yes', label: 'Installed (10 × Ø10 mm Spikes)' },
        ],
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const lm = getLightingMats();
      const spec = COLUMN_SPECS[params.heightM] || COLUMN_SPECS['8.0'];
      const armType = params.armType || 'single';
      const projM = parseFloat(params.projM || '1.5');
      const tiltDeg = parseInt(params.tiltDeg || '5', 10);
      const foundation = params.foundation || 'planted';
      const hasGuard = params.antiClimb === 'yes';

      // 1. Main column body (LatheGeometry: underground root -> base ØB -> swage taper CL0012 -> shaft Øshaft -> top A)
      // For pole socket mounts, seat root flush on top of 600×600×10 socket base plate (-75 - blkDepth + 110)
      const rootBottomY =
        foundation === 'planted'
          ? -spec.plantingDepthMm
          : foundation === 'socket'
            ? -75 - spec.socketBlockDepthMm + 110
            : 25;
      const rBase = spec.baseOdMm / 2;
      const rShaft = spec.shaftOdMm / 2;
      const swageH = 180;
      const swageBotY = spec.baseLenMm - swageH;
      const shaftTopY = spec.heightMm;

      const pts = [
        new THREE.Vector2(mm(rBase * 0.92), mm(rootBottomY)),
        new THREE.Vector2(mm(rBase), mm(rootBottomY)),
        new THREE.Vector2(mm(rBase), mm(swageBotY)),
        new THREE.Vector2(mm(rShaft), mm(spec.baseLenMm)),
        new THREE.Vector2(mm(rShaft), mm(shaftTopY)),
        new THREE.Vector2(0, mm(shaftTopY)),
      ];
      const colGeo = new THREE.LatheGeometry(pts, 28);
      const colMesh = new THREE.Mesh(colGeo, lm.columnPaint);
      colMesh.castShadow = true;
      colMesh.receiveShadow = true;
      tagObject(
        colMesh,
        `Public Lighting Column ${params.heightM} m (CL0002J / CL0012)`,
        `A=${spec.heightMm} · Base Ø${spec.baseOdMm} · Shaft Ø${spec.shaftOdMm} mm · G=${spec.baseLenMm} mm`,
        'Hot-Dip Galv. Steel (Painted Light Grey)'
      );
      group.add(colMesh);

      // Subtle weld seam rings at swage bottom & top (CL0012)
      createCylMm(group, rBase + 2.5, rBase + 2.5, 6, lm.columnPaint, {
        y: mm(swageBotY),
        label: 'Swage Base Weld Seam (CL0012)',
        dimsMm: `Ø${spec.baseOdMm + 5} × 6 mm`,
      }, 24);
      createCylMm(group, rShaft + 2.5, rShaft + 2.5, 6, lm.columnPaint, {
        y: mm(spec.baseLenMm),
        label: 'Swage Top Weld Seam (CL0012)',
        dimsMm: `Ø${spec.shaftOdMm + 5} × 6 mm`,
      }, 24);

      // 2. Curved access door & triangular lock (CL0014D / CL0016)
      addColumnDoor(group, spec, lm);

      // 3. Column numbering stencil label (CL0001H)
      addNumberLabel(group, spec, armType);

      // 4. Optional anti-climbing guard (CL0008C)
      if (hasGuard) {
        addAntiClimbingGuard(group, spec, lm);
      }

      // 5. Bracket arm / post-top adaptor & lantern head
      addBracketAndLantern(group, spec, armType, projM, tiltDeg, lm);

      // 6. Foundation / mounting
      addFoundation(group, spec, foundation, mats, lm);

      const fLabel = foundation === 'planted' ? 'Planted' : foundation === 'socket' ? 'Socket CL0003D' : 'Flanged CL0021C';
      const aLabel = armType === 'single' ? `Single ${Math.min(projM, spec.maxProjM).toFixed(1)}m` : armType === 'double' ? `Double ${Math.min(projM, spec.maxProjM).toFixed(1)}m` : 'Post-Top';
      return {
        group,
        summary: `${params.heightM} m · ${aLabel} · ${fLabel}`,
        dimensionsMm: {
          length: armType === 'double' ? Math.round(spec.baseOdMm + Math.min(projM, spec.maxProjM) * 2000) : Math.round(spec.baseOdMm + (armType === 'single' ? Math.min(projM, spec.maxProjM) * 1000 : 300)),
          width: foundation === 'socket' ? 1000 : 600,
          height: spec.heightMm + (foundation === 'planted' ? spec.plantingDepthMm : foundation === 'socket' ? spec.socketBlockDepthMm : 300),
        },
      };
    },
  },
];
