import * as THREE from 'three';
import {
  mm,
  addMesh,
  createBoxMm,
  createCylMm,
  createDomeCapMm,
  createConcreteFootingMm,
  createRoundedRectShapeMm,
  getFinishMat,
} from '../geometryHelpers.js';
import {
  createStreetNamePlateTexture,
  createTrafficSignTexture,
} from '../materials.js';

// --- Roadside Directional Signs (H 2212A–H 2225A) Shared Constants & Builders ---
// Exact Table 1 (Sign Type Schedule), Table 2 (Anchorage), and Table 4 (Footing)
const RDS_TYPES = {
  I: {
    label: 'Type I (Balanced, ≤2 m²)',
    maxH: 2000, maxW: 2000, maxArea: 2.0, defaultH: 1500, defaultW: 1300,
    poleOD: 139.7, poleThk: 6.3,
    chanH: 127, chanW: 64, chanLen: 150, chanLabel: '127×64×15 Channel',
    bpW: 370, bpThk: 20, boltCount: 4, boltDia: 20, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1200, footD: 1800, pedS: 600, pedD: 500,
    balanced: true, doublePole: false,
  },
  II: {
    label: 'Type II (Balanced, ≤3 m²)',
    maxH: 2000, maxW: 2000, maxArea: 3.0, defaultH: 1600, defaultW: 1800,
    poleOD: 168.3, poleThk: 6.3,
    chanH: 127, chanW: 64, chanLen: 150, chanLabel: '127×64×15 Channel',
    bpW: 380, bpThk: 20, boltCount: 4, boltDia: 24, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1350, footD: 2100, pedS: 600, pedD: 500,
    balanced: true, doublePole: false,
  },
  III: {
    label: 'Type III (Balanced, ≤6 m²)',
    maxH: 2500, maxW: 3000, maxArea: 6.0, defaultH: 2000, defaultW: 2600,
    poleOD: 193.7, poleThk: 10,
    chanH: 180, chanW: 90, chanLen: 200, chanLabel: '180×90×26 Channel',
    bpW: 510, bpThk: 25, boltCount: 4, boltDia: 30, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1500, footD: 3000, pedS: 650, pedD: 550,
    balanced: true, doublePole: false,
  },
  IA: {
    label: 'Type IA (Unbalanced Cantilever, ≤2 m²)',
    maxH: 2000, maxW: 2000, maxArea: 2.0, defaultH: 1200, defaultW: 1600,
    poleOD: 139.7, poleThk: 6.3,
    chanH: 127, chanW: 64, chanLen: 150, chanLabel: '127×64×15 Channel',
    bpW: 370, bpThk: 20, boltCount: 4, boltDia: 20, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1200, footD: 1800, pedS: 600, pedD: 500,
    balanced: false, doublePole: false,
  },
  IIA: {
    label: 'Type IIA (Unbalanced Cantilever, ≤3 m²)',
    maxH: 2000, maxW: 2000, maxArea: 3.0, defaultH: 1500, defaultW: 1900,
    poleOD: 168.3, poleThk: 6.3,
    chanH: 127, chanW: 64, chanLen: 150, chanLabel: '127×64×15 Channel',
    bpW: 380, bpThk: 20, boltCount: 4, boltDia: 24, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1350, footD: 2100, pedS: 600, pedD: 500,
    balanced: false, doublePole: false,
  },
  IIIA: {
    label: 'Type IIIA (Unbalanced Cantilever, ≤6 m²)',
    maxH: 2500, maxW: 3000, maxArea: 6.0, defaultH: 2000, defaultW: 2800,
    poleOD: 193.7, poleThk: 10,
    chanH: 180, chanW: 90, chanLen: 200, chanLabel: '180×90×26 Channel',
    bpW: 510, bpThk: 25, boltCount: 4, boltDia: 30, boltEmbed: 500, gussetCount: 4, gussetTopSlope: 25,
    footB: 1500, footD: 3000, pedS: 650, pedD: 550,
    balanced: false, doublePole: false,
  },
  IV: {
    label: 'Type IV (Double Pole, ≤12 m²)',
    maxH: 4000, maxW: 4000, maxArea: 12.0, defaultH: 3000, defaultW: 3600,
    poleOD: 193.7, poleThk: 12.5,
    chanH: 180, chanW: 90, chanLen: 200, chanLabel: '180×90×26 Channel',
    bpW: 540, bpThk: 25, boltCount: 6, boltDia: 24, boltEmbed: 800, gussetCount: 6, gussetTopSlope: 50,
    footB: 4000, footD: 3000, pedS: 700, pedD: 600,
    balanced: true, doublePole: true,
  },
  V: {
    label: 'Type V (Double Pole, ≤20 m²)',
    maxH: 6000, maxW: 4000, maxArea: 20.0, defaultH: 4800, defaultW: 4000,
    poleOD: 244.5, poleThk: 16,
    chanH: 180, chanW: 90, chanLen: 200, chanLabel: '180×90×26 Channel',
    bpW: 630, bpThk: 30, boltCount: 6, boltDia: 30, boltEmbed: 800, gussetCount: 6, gussetTopSlope: 50,
    footB: 4000, footD: 3500, pedS: 850, pedD: 600,
    balanced: true, doublePole: true,
  },
};

function computeRdsRailYs(signBottomY, signH) {
  // H 2213: top & bottom 100×65×7 stiffening angles inset 150mm; intermediate 133×102×13 tees at ≤1200mm max pitch
  const botAngleY = signBottomY + 150;
  const topAngleY = signBottomY + signH - 150;
  const span = Math.max(0, topAngleY - botAngleY);
  const intervals = Math.max(1, Math.ceil(span / 1200));
  const teeYs = [];
  for (let i = 1; i < intervals; i++) {
    teeYs.push(botAngleY + (span * i) / intervals);
  }
  return { botAngleY, topAngleY, teeYs };
}

function addRdsGussetMm(parent, innerR, outerR, heightMm, thkMm, angleRad, yBottomMm, mat) {
  // Trapezoidal 16mm gusset plate per H 2217 Plan J-J / K-K (100mm tall at pole, tapers down to 25mm at edge)
  const w = Math.max(20, outerR - innerR);
  const tipH = 25;
  const shape = new THREE.Shape();
  shape.moveTo(mm(innerR), 0);
  shape.lineTo(mm(outerR), 0);
  shape.lineTo(mm(outerR), mm(tipH));
  shape.lineTo(mm(innerR), mm(heightMm));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(thkMm), bevelEnabled: false });
  geo.translate(0, 0, -mm(thkMm / 2));
  addMesh(parent, geo, mat, {
    y: mm(yBottomMm),
    ry: angleRad,
    name: 'base_gusset_plate',
    label: '16mm Thick Gusset Plate (H 2217)',
    dimsMm: `${Math.round(w)} × ${thkMm} × ${heightMm} mm`,
    materialName: 'Grade S355J2G4 Steel Plate · Hot-Dip Galvanized',
  });
}

function addRdsChannelMm(parent, xMm, yMm, zFrontWebMm, widthXMm, heightYMm, flangeDepthMm, thkMm, mat, label) {
  // H 2214 Section B-B: U-channel with flat vertical web facing +Z (welded to angle cleat)
  // and two side flanges (±X) extending rearward (-Z) to straddle and weld solidly onto the circular pole.
  createBoxMm(parent, widthXMm, heightYMm, thkMm, mat, {
    x: mm(xMm),
    y: mm(yMm),
    z: mm(zFrontWebMm - thkMm / 2),
    name: 'pole_channel_web',
    label,
    dimsMm: `${widthXMm} × ${flangeDepthMm} × ${heightYMm} mm`,
  });
  const sideLen = Math.max(10, flangeDepthMm - thkMm);
  for (const sx of [-1, 1]) {
    createBoxMm(parent, thkMm, heightYMm, sideLen, mat, {
      x: mm(xMm + sx * (widthXMm / 2 - thkMm / 2)),
      y: mm(yMm),
      z: mm(zFrontWebMm - thkMm - sideLen / 2),
      name: 'pole_channel_flange',
      label,
      dimsMm: `${widthXMm} × ${flangeDepthMm} × ${heightYMm} mm`,
    });
  }
}

function addRdsAnchorageAndFooting(group, spec, poleXs, poleZMm, mats) {
  const { poleOD, bpW, bpThk, boltCount, boltDia, boltEmbed, gussetCount, footB, footD, pedS, pedD } = spec;
  const surroundH = 300; // H 2217: Finished ground level (y=0) is 300mm above top of concrete foundation pedestal
  const pedTopY = -surroundH;
  const groutThk = 25; // H 2217: 25 thick approved grout to base
  const slabH = 800; // H 2219: 800mm thick concrete footing slab
  const blindH = 75; // H 2219: 75mm blinding layer
  const bpBotY = pedTopY + groutThk;
  const bpTopY = bpBotY + bpThk;

  // Main footing center: align directly under single pole (I–IIIA, incl. unbalanced cantilever IA–IIIA),
  // or center between twin poles (IV–V) per H 2219 Plan of Footing / Section L-L & M-M.
  const footCenterX = poleXs.length === 1 ? poleXs[0] : 0;

  // Blinding layer (Grade 10, 75mm) below slab
  const blindMesh = createBoxMm(group, footB + 100, blindH, footD + 100, mats.concreteFooting, {
    x: mm(footCenterX),
    y: mm(pedTopY - pedD - slabH - blindH / 2),
    z: mm(poleZMm),
    isFooting: true,
    name: 'blinding_layer',
    label: '75mm Blinding Layer (H 2219)',
    dimsMm: `${footB + 100} × ${footD + 100} × ${blindH} mm`,
    materialName: 'Concrete Blinding Layer',
  });
  blindMesh.receiveShadow = false;

  // Main footing slab (Grade 30/20, B×D×800)
  const slabMesh = createBoxMm(group, footB, slabH, footD, mats.concreteFooting, {
    x: mm(footCenterX),
    y: mm(pedTopY - pedD - slabH / 2),
    z: mm(poleZMm),
    isFooting: true,
    name: 'footing_slab',
    label: `Reinforced Concrete Footing (${footB}×${footD}×${slabH})`,
    dimsMm: `${footB} × ${footD} × ${slabH} mm`,
    materialName: 'Grade 30/20 Concrete Footing (H 2219)',
  });
  slabMesh.receiveShadow = false;

  // Per-pole pedestal, buried grout/baseplate/gussets/bolts, and Grade 20/20 surround up to FGL (y=0)
  for (const px of poleXs) {
    const pedMesh = createBoxMm(group, pedS, pedD, pedS, mats.concreteFooting, {
      x: mm(px),
      y: mm(pedTopY - pedD / 2),
      z: mm(poleZMm),
      isFooting: true,
      name: 'footing_pedestal',
      label: `Concrete Pedestal (${pedS}×${pedS}×${pedD})`,
      dimsMm: `${pedS} × ${pedS} × ${pedD} mm`,
      materialName: 'Grade 30/20 Concrete (H 2219)',
    });
    pedMesh.receiveShadow = false;

    // 25mm approved grout bed under base plate (y = -300..-275 mm)
    createBoxMm(group, bpW + 40, groutThk, bpW + 40, mats.mortarBed || mats.concreteExposed, {
      x: mm(px),
      y: mm(pedTopY + groutThk / 2),
      z: mm(poleZMm),
      isFooting: true,
      name: 'base_grout',
      label: '25mm Approved Grout to Base (H 2217)',
      dimsMm: `${bpW + 40} × ${bpW + 40} × 25 mm`,
      materialName: 'Approved Non-Shrink Cementitious Grout',
    });

    // Concrete surround Grade 20/20 encapsulating base plate, gussets & bolts up to Finished Ground Level (y=0, 5% fall)
    const surroundMesh = createBoxMm(group, pedS, surroundH - 2, pedS, mats.concreteFooting, {
      x: mm(px),
      y: mm(-surroundH / 2 - 1),
      z: mm(poleZMm),
      isFooting: true,
      name: 'concrete_surround',
      label: 'Concrete Surround Grade 20/20 (300 mm, H 2217)',
      dimsMm: `${pedS} × ${pedS} × ${surroundH} mm (to FGL)`,
      materialName: 'Grade 20/20 Concrete Surround (H 2217)',
    });
    surroundMesh.receiveShadow = true;

    // M.S. Base plate (buried below FGL at y = -275 mm)
    createBoxMm(group, bpW, bpThk, bpW, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(bpBotY + bpThk / 2),
      z: mm(poleZMm),
      isFooting: true,
      name: 'ms_base_plate',
      label: `M.S. Base Plate (${bpW}×${bpW}×${bpThk} thk)`,
      dimsMm: `${bpW} × ${bpW} × ${bpThk} mm`,
      materialName: 'Grade S355J2G4 Steel · Hot-Dip Galvanized',
    });

    // 16mm thick gusset plates (H 2217: 4 orthogonal for I–IIIA; 6 at 60° intervals for IV–V, buried below FGL)
    const gussetGroup = new THREE.Group();
    gussetGroup.position.set(mm(px), 0, mm(poleZMm));
    const innerR = poleOD / 2;
    const outerR = bpW / 2 - 15;
    for (let g = 0; g < gussetCount; g++) {
      const ang = (g * Math.PI * 2) / gussetCount;
      addRdsGussetMm(gussetGroup, innerR, outerR, 100, 16, ang, bpTopY, mats.galvanizedSteel);
    }
    gussetGroup.traverse((o) => {
      if (o.isMesh) o.userData.isFooting = true;
    });
    group.add(gussetGroup);

    // Holding-down bolts (stainless steel) + anchor angles + plastic caps (H 2217, buried below FGL)
    const halfOff = bpW / 2 - 60;
    const boltOffsets = boltCount === 6
      ? [
          [-halfOff, -halfOff], [0, -halfOff], [halfOff, -halfOff],
          [-halfOff, halfOff], [0, halfOff], [halfOff, halfOff],
        ]
      : [
          [-halfOff, -halfOff], [halfOff, -halfOff],
          [-halfOff, halfOff], [halfOff, halfOff],
        ];

    const nutH = Math.max(18, boltDia * 0.85);
    const capH = nutH + 22;
    const capR = boltDia * 0.98 + 4;
    for (const [bx, bz] of boltOffsets) {
      // Embedded bolt shank
      createCylMm(group, boltDia / 2, boltDia / 2, boltEmbed + bpThk + groutThk + nutH + 15, mats.stainlessSteel, {
        x: mm(px + bx),
        y: mm(bpTopY + nutH + 15 - (boltEmbed + bpThk + groutThk + nutH + 15) / 2),
        z: mm(poleZMm + bz),
        isFooting: true,
        name: 'holding_down_bolt',
        label: `M${boltDia} S.S. Holding Down Bolt (${boltEmbed} embedment)`,
        dimsMm: `Ø${boltDia} × ${boltEmbed + bpThk + groutThk + 40} mm`,
        materialName: 'Stainless Steel Grade A2-80 (H 2217/2221)',
      }, 14);
      // Protective plastic cap + silicone seal over nut (H 2217 enlarged detail)
      createCylMm(group, capR, capR, capH, mats.paintedBlack, {
        x: mm(px + bx),
        y: mm(bpTopY + capH / 2),
        z: mm(poleZMm + bz),
        isFooting: true,
        name: 'bolt_plastic_cap',
        label: 'Plastic Cap & Silicone Seal (H 2217)',
        dimsMm: `Ø${Math.round(capR * 2)} × ${Math.round(capH)} mm`,
        materialName: 'UV-Resistant Plastic Cap w/ Silicone Sealant',
      }, 12);
    }

    // 75×50×8 anchor angles tying holding-down bolt bottoms together
    for (const az of [-halfOff, halfOff]) {
      createBoxMm(group, bpW - 80, 75, 50, mats.galvanizedSteel, {
        x: mm(px),
        y: mm(bpBotY - groutThk - boltEmbed + 50),
        z: mm(poleZMm + az),
        isFooting: true,
        name: 'anchor_angle',
        label: '75×50×8 Anchor Angle (H 2217)',
        dimsMm: `${bpW - 80} × 50 × 75 mm`,
      });
    }
  }
}

function addRdsSignPanelsAndFrame(group, signW, signH, clearH, poleXs, poleZMm, spec, frontZMm, mats) {
  const signBottomY = clearH;
  const signCenterY = signBottomY + signH / 2;
  const sheetThk = 3; // 3mm thick aluminium sheet (H 2214)
  const backFaceZ = frontZMm - sheetThk;

  // Split sign face panels per H 2213: max 1220mm W × 2400mm H; if H > 2400mm split horizontally into 2 equal panels
  const nCols = Math.max(1, Math.ceil(signW / 1220));
  const nRows = signH > 2400 ? 2 : 1;
  const gapMm = 2; // visually legible representation of 1mm open butt joint (H 2213 Detail 3)
  const colW = (signW - gapMm * (nCols - 1)) / nCols;
  const rowH = (signH - gapMm * (nRows - 1)) / nRows;

  const signFaceMat = new THREE.MeshStandardMaterial({
    color: 0xbec5cc,
    roughness: 0.42,
    metalness: 0.28,
    userData: { materialLabel: '3mm Aluminium Sign Face (Blank per H 2212A)' },
  });

  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const cx = -signW / 2 + colW / 2 + c * (colW + gapMm);
      const cy = signBottomY + rowH / 2 + r * (rowH + gapMm);
      createBoxMm(group, colW, rowH, sheetThk, signFaceMat, {
        x: mm(cx),
        y: mm(cy),
        z: mm(frontZMm - sheetThk / 2),
        name: `sign_panel_${r}_${c}`,
        label: `Sign Face Panel ${r + 1}-${c + 1} (H 2213/2214)`,
        dimsMm: `${Math.round(colW)} × ${Math.round(rowH)} × 3 thk mm`,
        materialName: '3mm Aluminium Alloy Sheet · 1mm Open Butt Joint',
      });
    }
  }

  // Horizontal stiffening rails (H 2213): inset 75mm from left & right edges
  const railLen = Math.max(100, signW - 150);
  const { botAngleY, topAngleY, teeYs } = computeRdsRailYs(signBottomY, signH);

  // Top & Bottom 100×65×7 stiffening angles (100 vertical against panel, 65 leg projecting rearward)
  for (const [ay, dir] of [[topAngleY, -1], [botAngleY, 1]]) {
    // 100mm vertical leg flush against sign back
    createBoxMm(group, railLen, 100, 7, mats.galvanizedSteel, {
      x: 0,
      y: mm(ay + dir * 50),
      z: mm(backFaceZ - 3.5),
      name: 'stiffening_angle_vert',
      label: '100×65×7 Stiffening Angle (H 2213)',
      dimsMm: `${railLen} × 65 × 100 × 7 mm`,
    });
    // 65mm horizontal flange projecting rearward
    createBoxMm(group, railLen, 7, 58, mats.galvanizedSteel, {
      x: 0,
      y: mm(ay + dir * 3.5),
      z: mm(backFaceZ - 7 - 29),
      name: 'stiffening_angle_flange',
      label: '100×65×7 Stiffening Angle (H 2213)',
      dimsMm: `${railLen} × 65 × 7 mm`,
    });
  }

  // Intermediate 133×102×13 Tee sections (133 flange against panel, 102 web rearward)
  for (const ty of teeYs) {
    createBoxMm(group, railLen, 133, 13, mats.galvanizedSteel, {
      x: 0,
      y: mm(ty),
      z: mm(backFaceZ - 6.5),
      name: 'tee_rail_flange',
      label: '133×102×13 Tee Rail (H 2213)',
      dimsMm: `${railLen} × 133 × 13 mm`,
    });
    createBoxMm(group, railLen, 13, 89, mats.galvanizedSteel, {
      x: 0,
      y: mm(ty),
      z: mm(backFaceZ - 13 - 44.5),
      name: 'tee_rail_web',
      label: '133×102×13 Tee Rail (H 2213)',
      dimsMm: `${railLen} × 89 × 13 mm`,
    });
  }

  // Vertical 60×10 stiffening flats at panel butt joints (H 2213 Details 1, 2, 3)
  for (let c = 1; c < nCols; c++) {
    const jx = -signW / 2 + c * (colW + gapMm) - gapMm / 2;
    const jointH = Math.max(100, topAngleY - botAngleY);
    createBoxMm(group, 60, jointH, 10, mats.galvanizedSteel, {
      x: mm(jx),
      y: mm((topAngleY + botAngleY) / 2),
      z: mm(backFaceZ - 5),
      name: 'butt_joint_flat',
      label: '60×10 Thick Stiffening Flat (H 2213 Detail 1/2)',
      dimsMm: `60 × 10 × ${Math.round(jointH)} mm`,
    });
  }

  // Ø6 cup-head S.S. bolts around outer perimeter of face panels (≤225mm pitch, H 2214 Detail 4)
  const boltPitch = 225;
  const nXBolt = Math.max(2, Math.floor(railLen / boltPitch) + 1);
  const boltHeadMat = mats.stainlessSteel;
  for (const by of [topAngleY, botAngleY, ...teeYs]) {
    for (let i = 0; i < nXBolt; i++) {
      const bx = -railLen / 2 + (railLen * i) / (nXBolt - 1);
      createCylMm(group, 4.5, 4.5, 3, boltHeadMat, {
        x: mm(bx),
        y: mm(by),
        z: mm(frontZMm + 1.5),
        rx: Math.PI / 2,
        name: 'sign_face_bolt',
        label: 'Ø6 Cup-Head S.S. Bolt (≤225mm pitch, Detail 4)',
        dimsMm: 'Ø6 mm (painted to match face)',
      }, 8);
    }
  }

  // Rail-to-pole connections
  const allRailYs = [topAngleY, ...teeYs, botAngleY];
  const chanFrontWebZ = backFaceZ - 125; // H 2214: 65mm rail + 60mm cleat zone = 125mm to channel front face
  if (spec.balanced) {
    // H 2214 Section B-B: L-shaped 100×65×7 angle cleats bolted directly onto rails (zero gap)
    // and welded flush to U-channels whose side flanges wrap tightly onto the circular CHS pole.
    const chanThk = spec.chanW >= 80 ? 10 : 8;
    const cleatLenX = spec.chanLen; // 150 (I–II) or 200 (III–V)
    const boltOffX = cleatLenX >= 180 ? 55 : 38;
    for (const px of poleXs) {
      for (const ry of allRailYs) {
        const isTeeRail = teeYs.includes(ry);
        // Top of horizontal rail web/flange where the 100×65×7 angle cleat bolts flush (zero air gap!)
        const railTopY = isTeeRail
          ? ry + 6.5
          : (ry === topAngleY ? ry : ry + 7);
        // Channel vertical center aligned cleanly behind the cleat's 65mm vertical leg
        const chanCenterY = isTeeRail ? ry - 15 : (ry === topAngleY ? ry - 25 : ry - 18);

        addRdsChannelMm(
          group, px, chanCenterY, chanFrontWebZ,
          spec.chanH, 90, spec.chanW, chanThk,
          mats.galvanizedSteel,
          `${spec.chanLabel} Welded to Pole (H 2214)`
        );

        // L-shaped 100×65×7 angle cleat:
        // 1) Horizontal 100mm leg resting flush on top of tee web / stiffening angle flange
        createBoxMm(group, cleatLenX, 7, 100, mats.galvanizedSteel, {
          x: mm(px),
          y: mm(railTopY + 3.5),
          z: mm(chanFrontWebZ + 50), // spans backFaceZ - 125 .. backFaceZ - 25
          name: 'angle_cleat_horiz',
          label: `100×65×7 Angle Cleat (${cleatLenX} long, H 2214)`,
          dimsMm: `${cleatLenX} × 100 × 65 × 7 mm`,
        });
        // 2) Vertical 65mm leg dropping straight down, welded flush onto the channel front web
        createBoxMm(group, cleatLenX, 65, 7, mats.galvanizedSteel, {
          x: mm(px),
          y: mm(railTopY + 7 - 32.5),
          z: mm(chanFrontWebZ + 3.5),
          name: 'angle_cleat_vert',
          label: `100×65×7 Angle Cleat (${cleatLenX} long, H 2214)`,
          dimsMm: `${cleatLenX} × 100 × 65 × 7 mm`,
        });

        // Twin vertical M16 S.S. bolts with nylon washers & hex nuts clamping cleat flush to rail
        const boltZ = backFaceZ - 48; // hits both 100×65×7 angle flange (-65..-7) & 133×102×13 tee web (-102..-13)
        for (const bxOff of [-boltOffX, boltOffX]) {
          createCylMm(group, 8, 8, 42, mats.stainlessSteel, {
            x: mm(px + bxOff),
            y: mm(railTopY - 2),
            z: mm(boltZ),
            name: 'm16_cleat_bolt',
            label: 'M16 S.S. Bolt w/ Nylon Washers (H 2214)',
            dimsMm: 'M16 (18mm dia. hole)',
          }, 8);
          createCylMm(group, 13, 13, 10, mats.stainlessSteel, {
            x: mm(px + bxOff),
            y: mm(railTopY + 12),
            z: mm(boltZ),
            name: 'm16_cleat_bolt_head',
            label: 'M16 S.S. Bolt Head & Washer',
          }, 6);
          createCylMm(group, 13, 13, 10, mats.stainlessSteel, {
            x: mm(px + bxOff),
            y: mm(isTeeRail ? railTopY - 18 : railTopY - 12),
            z: mm(boltZ),
            name: 'm16_cleat_hex_nut',
            label: 'M16 S.S. Hex Nut & Washer',
          }, 6);
        }
      }
    }
  } else {
    // H 2215 / H 2216 Unbalanced cantilever:
    // Pole -> 50mm stem plate -> twin Ø240×10 flange plates -> 90×50×5 RHS arm (below rail)
    // -> horizontal 140×200×10 connecting plates (Section D-D) bolted with twin Ø12 S.S. bolts
    const px = poleXs[0];
    const poleFrontZ = poleZMm + spec.poleOD / 2;
    const stemDepth = 50; // Section H-H: 50mm standoff plate between pole & Ø240 flange pair
    const flangeBackZ = poleFrontZ + stemDepth;
    const flangeCenterZ = flangeBackZ + 10; // 2 Nos. 10mm plates = 20mm thick
    const flangeFrontZ = flangeBackZ + 20;
    const rhsBackZ = flangeFrontZ;
    const rhsCenterZ = rhsBackZ + 45; // 90mm deep in Z
    const rhsLeftX = px - 55;
    const rhsRightX = signW / 2 - 75;
    const rhsLen = Math.max(400, rhsRightX - rhsLeftX);
    const rhsCenterX = (rhsLeftX + rhsRightX) / 2;

    for (const ry of allRailYs) {
      const isTeeRail = teeYs.includes(ry);
      // Underside of rail flange/web that the horizontal 10mm connecting plate bolts directly beneath
      const railBotY = isTeeRail ? ry - 6.5 : (ry === topAngleY ? ry - 7 : ry);
      const plateBotY = railBotY - 10;
      const rhsCenterY = plateBotY - 25; // 50mm tall RHS sits flush beneath the 10mm connecting plates

      // 10mm vertical cruciform stem plate welding pole to rear Ø240 circular flange plate (Section E-E / H-H)
      createBoxMm(group, 10, 220, stemDepth + 12, mats.galvanizedSteel, {
        x: mm(px),
        y: mm(rhsCenterY),
        z: mm(poleFrontZ + stemDepth / 2 - 6),
        name: 'rhs_stem_plate',
        label: '10mm Steel Stem Plate (Section E-E / H-H)',
        dimsMm: `220 × ${stemDepth} × 10 mm`,
      });

      // 2 Nos. Ø240×10 circular flange plates + 4 × M20 S.S. bolts (Detail 6 / Section E-E / F-F)
      createCylMm(group, 120, 120, 20, mats.galvanizedSteel, {
        x: mm(px),
        y: mm(rhsCenterY),
        z: mm(flangeCenterZ),
        rx: Math.PI / 2,
        name: 'rhs_flange_pair',
        label: '2 Nos. Ø240×10 Steel Flange Plates (Detail 6)',
        dimsMm: 'Ø240 × 10 thk (×2)',
      }, 24);
      for (const [bx, by] of [[-55, -60], [55, -60], [-55, 60], [55, 60]]) {
        createCylMm(group, 10, 10, 38, mats.stainlessSteel, {
          x: mm(px + bx),
          y: mm(rhsCenterY + by),
          z: mm(flangeCenterZ),
          rx: Math.PI / 2,
          name: 'm20_flange_bolt',
          label: 'M20 S.S. Bolt w/ Nylon Washers (Detail 6)',
          dimsMm: 'Ø20 mm (22mm dia. hole)',
        }, 8);
      }

      // 90×50×5 RHS horizontal cantilever arm (90mm deep in Z, 50mm tall in Y per H 2216)
      createBoxMm(group, rhsLen, 50, 90, mats.galvanizedSteel, {
        x: mm(rhsCenterX),
        y: mm(rhsCenterY),
        z: mm(rhsCenterZ),
        name: 'cantilever_rhs',
        label: '90×50×5 RHS Cantilever Arm (H 2215/2216)',
        dimsMm: `${Math.round(rhsLen)} × 90 × 50 mm`,
      });
      // 105×65×10 end capping plate at RHS free end
      createBoxMm(group, 10, 65, 105, mats.galvanizedSteel, {
        x: mm(rhsRightX + 5),
        y: mm(rhsCenterY),
        z: mm(rhsCenterZ),
        name: 'rhs_end_cap',
        label: '105×65×10 M.S. Capping Plate (H 2216)',
        dimsMm: '105 × 65 × 10 mm',
      });

      // Twin 70×50×10 triangular steel gusset plates above & below RHS (Section G-G / H-H)
      for (const gySign of [-1, 1]) {
        const gShape = new THREE.Shape();
        gShape.moveTo(0, 0);
        gShape.lineTo(mm(70), 0);
        gShape.lineTo(0, mm(gySign * 50));
        gShape.closePath();
        const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: mm(10), bevelEnabled: false });
        gGeo.rotateY(-Math.PI / 2);
        gGeo.translate(mm(5), 0, 0);
        addMesh(group, gGeo, mats.galvanizedSteel, {
          x: mm(px),
          y: mm(rhsCenterY + gySign * 25),
          z: mm(flangeFrontZ),
          name: 'rhs_gusset',
          label: '70×50×10 Steel Gusset Plate (H 2216)',
          dimsMm: '70 × 50 × 10 mm',
        });
      }

      // Horizontal 140×200×10 steel connecting plates (Section C-C / D-D):
      // 200 mm wide (X) × 10 mm thick (Y) × 140 mm deep (Z), resting flat on top of RHS
      // and bolted flush beneath the tee web / stiffening angle flange via 2 × Ø12 S.S. bolts
      const plateSpanStart = px + 260;
      const plateSpanEnd = rhsRightX - 150;
      const plateCount = Math.max(2, Math.floor((plateSpanEnd - plateSpanStart) / 600) + 1);
      const plateZCenter = rhsBackZ + 70; // spans rhsBackZ .. rhsBackZ + 140 (across 90mm RHS + 50mm forward under rail)
      const boltZ = backFaceZ - 48; // cleanly hits horizontal tee web (-102..-13) and angle flange (-65..-7)
      for (let i = 0; i < plateCount; i++) {
        const tx = plateCount === 1
          ? (plateSpanStart + plateSpanEnd) / 2
          : plateSpanStart + ((plateSpanEnd - plateSpanStart) * i) / (plateCount - 1);
        createBoxMm(group, 200, 10, 140, mats.galvanizedSteel, {
          x: mm(tx),
          y: mm(plateBotY + 5),
          z: mm(plateZCenter),
          name: 'rhs_connecting_plate',
          label: '140×200×10 Steel Connecting Plate (Section D-D)',
          dimsMm: '200 × 140 × 10 mm',
        });
        // Twin Ø12 S.S. vertical bolts with hex heads/nuts & nylon washers (50 | 100 | 50 per Section C-C)
        for (const bxOff of [-50, 50]) {
          createCylMm(group, 6, 6, 36, mats.stainlessSteel, {
            x: mm(tx + bxOff),
            y: mm(railBotY + 1),
            z: mm(boltZ),
            name: 'm12_conn_bolt',
            label: 'Ø12 S.S. Bolt w/ Nylon Washers (Section D-D)',
            dimsMm: 'Ø12 mm',
          }, 8);
          createCylMm(group, 10, 10, 8, mats.stainlessSteel, {
            x: mm(tx + bxOff),
            y: mm(plateBotY - 4),
            z: mm(boltZ),
            name: 'm12_conn_nut',
            label: 'Ø12 S.S. Hex Nut',
          }, 6);
        }
      }
    }
  }

  return { signBottomY, signCenterY, topAngleY, botAngleY, teeYs };
}

// Shared HyD split-clamp collar + pinch ears + M10 A2-70 S.S. bolts/nuts for CHS sign posts
function addPostClampBracketMm(group, postDiaMm, yMm, mats, {
  bandHMm = 40,
  bandThkMm = 4,
  ry = 0,
  bothSides = false,
  earSides = 'both', // 'both' | 'back' (-X only, clear of +X cantilever arms)
  earWidthMm = 26,
  channelLenMm = 0,
  channelZOffMm = null,
  namePrefix = 'sign_clamp',
  collarMat = null,
} = {}) {
  const g = new THREE.Group();
  g.position.set(0, mm(yMm), 0);
  g.rotation.y = ry;
  const postR = postDiaMm / 2;
  const outerR = postR + bandThkMm;
  const mat = collarMat || mats.galvanizedSteel;
  const boltMat = mats.stainlessSteel;

  // Circular steel clamp collar band wrapping the CHS post
  createCylMm(g, outerR, outerR, bandHMm, mat, {
    name: `${namePrefix}_collar`,
    label: `Sign Clamp Collar (Ø${postDiaMm} post, ${bandHMm}×${bandThkMm})`,
    dimsMm: `Ø${(outerR * 2).toFixed(1)} × ${bandHMm} × ${bandThkMm} thk mm`,
  }, 24);

  // Side pinch ears + M10 A2-70 S.S. clamping bolts/nuts squeezing the collar tight onto the post
  const earX = outerR + earWidthMm / 2 - 2;
  const sxList = earSides === 'back' ? [-1] : [-1, 1];
  for (const sx of sxList) {
    for (const sz of [-1, 1]) {
      createBoxMm(g, earWidthMm, bandHMm, 5, mat, {
        x: mm(sx * earX),
        z: mm(sz * 6.5),
        name: `${namePrefix}_ear`,
        label: 'Clamp Pinch Ear',
      });
    }
    const bx = mm(sx * (outerR + earWidthMm * 0.45));
    createCylMm(g, 5, 5, 34, boltMat, {
      x: bx,
      rx: Math.PI / 2,
      name: `${namePrefix}_m10_bolt`,
      label: 'M10 A2-70 S.S. Clamp Bolt & Nut',
      dimsMm: 'Ø10 × 34 mm (Grade A2-70)',
    }, 6);
    for (const sz of [-1, 1]) {
      createCylMm(g, 9, 9, 7, boltMat, {
        x: bx,
        z: mm(sz * 12.5),
        rx: Math.PI / 2,
        name: sz === 1 ? `${namePrefix}_bolt_head` : `${namePrefix}_hex_nut`,
        label: sz === 1 ? 'M10 S.S. Bolt Head' : 'M10 S.S. Hex Nut',
      }, 6);
    }
  }

  // Optional horizontal channel(s) + M8 sign-fixing bolts connecting collar cleanly to sign plate(s)
  if (channelLenMm > 0) {
    const zList = bothSides ? [-1, 1] : [1];
    const cz = channelZOffMm !== null ? channelZOffMm : outerR + 8;
    const chanBack = cz - 8;
    for (const zs of zList) {
      // Short spacer saddle from collar to channel back if channel sits proud of outerR
      if (chanBack > outerR - 1) {
        const spD = chanBack - (outerR - 3);
        createBoxMm(g, 54, bandHMm, spD, mat, {
          z: mm(zs * (outerR - 3 + spD / 2)),
          name: `${namePrefix}_spacer`,
          label: 'Sign Channel Spacer',
        });
      }
      createBoxMm(g, channelLenMm, 26, 16, mats.stainlessSteel, {
        z: mm(zs * cz),
        name: `${namePrefix}_channel`,
        label: 'Extruded Sign Mounting Channel',
        dimsMm: `${channelLenMm} × 26 × 16 mm`,
      });
      // Twin M8 S.S. fixing bolts pinning channel rear flange outside the curved collar edge
      const fxAbs = Math.max(26, Math.min(channelLenMm / 2 - 20, Math.round(outerR * 0.72)));
      for (const fx of [-fxAbs, fxAbs]) {
        createCylMm(g, 6.5, 6.5, 6, boltMat, {
          x: mm(fx),
          z: mm(zs * (chanBack - 2.5)),
          rx: Math.PI / 2,
          name: `${namePrefix}_fix_bolt`,
          label: 'M8 S.S. Sign Channel Bolt',
        }, 6);
      }
    }
  }

  group.add(g);
  return g;
}

// Helper: add small U-bolt / saddle clamp + rear M8 bolts/nuts attaching a sign plate to a Ø42.4 arm or 40×40 RHS arm
function addArmSignClampMm(group, xMm, yMm, zMm, armSizeMm, mats, { ry = 0, label = 'Sign-to-Arm Saddle Clamp & Bolts' } = {}) {
  const g = new THREE.Group();
  g.position.set(mm(xMm), mm(yMm), mm(zMm));
  g.rotation.y = ry;
  const r = armSizeMm / 2;
  createBoxMm(g, 38, armSizeMm + 8, armSizeMm + 8, mats.galvanizedSteel, {
    name: 'arm_saddle_clamp',
    label,
  });
  // Rear clamping flange & twin M8 S.S. bolts/nuts (kept strictly on -Z side, clear of printed sign face on +Z)
  createBoxMm(g, 38, armSizeMm + 28, 5, mats.galvanizedSteel, {
    z: mm(-(r + 4.5)),
    name: 'arm_clamp_strap',
    label: 'Rear Saddle Clamp Flange',
  });
  for (const sy of [-1, 1]) {
    const by = mm(sy * (r + 9));
    createCylMm(g, 4.5, 4.5, 22, mats.stainlessSteel, {
      y: by,
      z: mm(-(r - 2)),
      rx: Math.PI / 2,
      name: 'arm_clamp_bolt',
      label: 'M8 S.S. Arm Clamp Bolt & Nut',
    }, 6);
    createCylMm(g, 7.5, 7.5, 6, mats.stainlessSteel, {
      y: by,
      z: mm(-(r + 10)),
      rx: Math.PI / 2,
      name: 'arm_clamp_hex_nut',
      label: 'M8 S.S. Hex Nut',
    }, 6);
  }
  group.add(g);
}

// Exact H 2300A (Rev A, Dec 2024) Detachable Dome Shape Cap for Ø76.1 (Ø85 cap) & Ø88.9 (Ø100 cap) CHS Traffic Sign Posts
function addH2300ADomeCapMm(group, postDiaMm, postTopYMm, capMat, mats) {
  const is89 = postDiaMm >= 85;
  const outerDia = is89 ? 100 : 85;
  const outerR = outerDia / 2;
  const innerR = outerR - 2.5; // 2.5mm thk mild steel per H 2300A
  const skirtH = 35; // 35mm sleeve over post top
  const tabDrop = 15; // 40×15mm bolt ears below sleeve
  const tabHalfW = 20;
  const boltY = postTopYMm - 25; // 25mm above bottom of tab (35+15-25=25 below postTop)
  const capLabel = `H 2300A Detachable Dome Cap (Ø${outerDia} mm, 2.5 thk)`;
  const capMatName = 'Grade S275 Mild Steel (2.5 thk) · HDG + Paint (H 2300A)';

  // 1. Full 180° hemispherical dome sitting at y = postTopYMm
  const domeGeo = new THREE.SphereGeometry(mm(outerR), 28, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  addMesh(group, domeGeo, capMat, {
    y: mm(postTopYMm),
    name: 'h2300a_dome',
    label: capLabel,
    dimsMm: `Ø${outerDia} × R${outerR} hemisphere`,
    materialName: capMatName,
  });

  // 2. 35mm cylindrical sleeve skirt sliding over top of CHS post (y = postTop - 35 .. postTop)
  const skirtGeo = new THREE.CylinderGeometry(mm(outerR), mm(outerR), mm(skirtH), 28, 1, false);
  addMesh(group, skirtGeo, capMat, {
    y: mm(postTopYMm - skirtH / 2),
    name: 'h2300a_skirt',
    label: capLabel,
    dimsMm: `Ø${outerDia} × ${skirtH} mm sleeve`,
    materialName: capMatName,
  });

  // 3. Two 40mm wide × 15mm deep curved bolt-tab ears on ±Z (y = postTop - 50 .. postTop - 35)
  const halfAng = Math.asin(Math.min(0.95, tabHalfW / outerR));
  for (const s of [-1, 1]) {
    const startA = s === 1 ? -halfAng : Math.PI - halfAng;
    const earShape = new THREE.Shape();
    earShape.absarc(0, 0, mm(outerR), startA, startA + halfAng * 2, false);
    earShape.absarc(0, 0, mm(innerR), startA + halfAng * 2, startA, true);
    earShape.closePath();
    const earGeo = new THREE.ExtrudeGeometry(earShape, { depth: mm(tabDrop), bevelEnabled: false, curveSegments: 10 });
    // Rotate so ring lies in X-Z plane and extrudes downward along Y (postTop - 50 .. postTop - 35)
    earGeo.rotateX(Math.PI / 2);
    earGeo.rotateY(Math.PI / 2);
    addMesh(group, earGeo, capMat, {
      y: mm(postTopYMm - skirtH),
      name: 'h2300a_tab_ear',
      label: '40×15mm Bolt Tab Ear (H 2300A)',
      dimsMm: '40 × 15 × 2.5 thk mm',
      materialName: capMatName,
    });
  }

  // 4. Transverse M10 Grade A2-70 S.S. bolt + nylon washers + spring washers + nut (Section A-A)
  const spanLen = outerDia + 18;
  createCylMm(group, 5, 5, spanLen, mats.stainlessSteel, {
    y: mm(boltY),
    rx: Math.PI / 2,
    name: 'h2300a_m10_bolt',
    label: 'M10 A2-70 S.S. Through-Bolt (H 2300A)',
    dimsMm: `Ø10 × ${Math.round(spanLen)} mm`,
    materialName: 'Stainless Steel Grade A2-70 (BS EN ISO 3506)',
  }, 10);
  const nylonMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.75, userData: { materialLabel: 'Nylon Washer (H 2300A)' } });
  for (const s of [-1, 1]) {
    createCylMm(group, 10, 10, 2.5, nylonMat, {
      y: mm(boltY),
      z: mm(s * (outerR + 1.25)),
      rx: Math.PI / 2,
      name: 'h2300a_nylon_washer',
      label: 'Nylon Washer (H 2300A)',
    }, 12);
    createCylMm(group, 9, 9, 2.2, mats.stainlessSteel, {
      y: mm(boltY),
      z: mm(s * (outerR + 3.6)),
      rx: Math.PI / 2,
      name: 'h2300a_spring_washer',
      label: 'S.S. Spring Washer (H 2300A)',
    }, 12);
    createCylMm(group, 9.2, 9.2, 8, mats.stainlessSteel, {
      y: mm(boltY),
      z: mm(s * (outerR + 8.7)),
      rx: Math.PI / 2,
      name: s === 1 ? 'h2300a_bolt_head' : 'h2300a_nut',
      label: s === 1 ? 'M10 S.S. Bolt Head (H 2300A)' : 'M10 S.S. Hex Nut (H 2300A)',
    }, 6);
  }
}

function addRdsFloodlightAssembly(group, poleXs, poleTopY, poleZMm, signTopY, mats) {
  // H 2222 / H 2223: Ø65 G.I. pole extension + Ø42 G.I. 1500mm horizontal bracket arm + IP65 floodlight housing + MCB box
  const extTopY = signTopY + 350;
  for (let idx = 0; idx < poleXs.length; idx++) {
    const px = poleXs[idx];
    const extH = Math.max(250, extTopY - poleTopY);
    createCylMm(group, 32.5, 32.5, extH, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(poleTopY + extH / 2),
      z: mm(poleZMm),
      name: 'floodlight_pole_ext',
      label: 'Ø65 G.I. Light Mounting Pole (min 3.2 thk, H 2222)',
      dimsMm: `Ø65 × ${Math.round(extH)} mm`,
    }, 18);
    // Pole cap
    createCylMm(group, 36, 36, 16, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(extTopY + 8),
      z: mm(poleZMm),
      name: 'floodlight_pole_cap',
      label: 'Pole Cap (H 2223 Detail 7)',
    }, 18);
    // Ø42 G.I. horizontal bracket arm (1500mm forward from pole, H 2222 Elevation Q)
    const armLen = 1500;
    createCylMm(group, 21, 21, armLen, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(extTopY - 40),
      z: mm(poleZMm + armLen / 2),
      rx: Math.PI / 2,
      name: 'floodlight_arm',
      label: 'Ø42 G.I. Bracket Arm (1500mm, H 2222)',
      dimsMm: 'Ø42 × 1500 mm',
    }, 16);
    // S.S. removable end cap
    createCylMm(group, 23, 23, 18, mats.stainlessSteel, {
      x: mm(px),
      y: mm(extTopY - 40),
      z: mm(poleZMm + armLen + 9),
      rx: Math.PI / 2,
      name: 'floodlight_arm_cap',
      label: 'S.S. Removable End Cap (Detail 7)',
    }, 16);
    // 41×41 Unistrut drop bracket
    createBoxMm(group, 41, 260, 41, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(extTopY - 190),
      z: mm(poleZMm + armLen - 90),
      name: 'floodlight_unistrut',
      label: '41×41 Unistrut Mounting Bar (Detail 7)',
      dimsMm: '41 × 41 × 260 mm',
    });
    // IP65 floodlight fitting housing envelope (angled toward sign face)
    const lamp = new THREE.Group();
    lamp.position.set(mm(px), mm(extTopY - 310), mm(poleZMm + armLen - 90));
    lamp.rotation.x = -0.62;
    createBoxMm(lamp, 360, 140, 260, mats.paintedGrey, {
      name: 'floodlight_housing',
      label: 'IP65 Floodlight Fitting (H 2222/2223)',
      dimsMm: 'Ref. envelope (by contractor)',
    });
    createBoxMm(lamp, 320, 18, 220, mats.whiteBand, {
      y: mm(-74),
      name: 'floodlight_lens',
      label: 'Floodlight Glass Lens',
    });
    group.add(lamp);
  }

  // Rear stainless steel MCB enclosure (IP54, min 1.5mm thk) mounted on first pole (H 2222 Elevation Q)
  const boxX = poleXs[0];
  createBoxMm(group, 300, 420, 160, mats.stainlessSteel, {
    x: mm(boxX),
    y: mm(1650),
    z: mm(poleZMm - 180),
    name: 'mcb_enclosure',
    label: 'IP54 S.S. Switch Fuse / MCB Enclosure (H 2222)',
    dimsMm: 'Ref. min 1.5 thk Grade 1.4401 S.S.',
    materialName: 'Stainless Steel BS EN 10088-2 Grade 1.4401',
  });
  // 75×75 waterproof adaptable box
  createBoxMm(group, 75, 75, 65, mats.galvanizedSteel, {
    x: mm(boxX + 180),
    y: mm(2500),
    z: mm(poleZMm + 40),
    name: 'adaptable_box',
    label: '75×75 Waterproof Adaptable Box (H 2222)',
    dimsMm: '75 × 75 × 65 mm',
  });
  // Ø25 G.I. conduit running down pole to FGL
  createCylMm(group, 12.5, 12.5, 2500, mats.galvanizedSteel, {
    x: mm(boxX + 100),
    y: mm(1250),
    z: mm(poleZMm - 40),
    name: 'gi_conduit',
    label: 'Ø25 G.I. Cable Conduit (H 2222/2223 Detail 8)',
    dimsMm: 'Ø25 × 2500 mm',
  }, 12);
}

function buildDirectionalSign(typeKey, signW, signH, clearH, showFloodlight, mats) {
  const spec = RDS_TYPES[typeKey];
  const group = new THREE.Group();
  let clampedW = Math.min(signW, spec.maxW);
  let clampedH = Math.min(signH, spec.maxH);
  // Enforce Table 1 (H 2218) max sign face area Ao (m²)
  if (spec.maxArea && (clampedW * clampedH) / 1e6 > spec.maxArea) {
    clampedH = Math.max(900, Math.floor((spec.maxArea * 1e6) / clampedW / 50) * 50);
    if ((clampedW * clampedH) / 1e6 > spec.maxArea) {
      clampedW = Math.max(1000, Math.floor((spec.maxArea * 1e6) / clampedH / 50) * 50);
    }
  }
  const frontZMm = 260;

  let poleXs = [0];
  let poleZMm = 0;
  if (spec.doublePole) {
    // H 2212A: clearance 1500–2500mm, side overhang ≤1250mm
    // H 2214 Section B-B: pole front sits inside the U-channel flanges so both side flanges weld solidly onto the cylinder
    const chanThk = spec.chanW >= 80 ? 10 : 8;
    const halfSpacing = Math.max(750 + spec.poleOD / 2, Math.min(1250 + spec.poleOD / 2, clampedW * 0.28));
    const maxOverhang = 1250;
    const minHalf = Math.max(halfSpacing, clampedW / 2 - maxOverhang);
    const clampedHalf = Math.min(minHalf, clampedW / 2 - 220);
    poleXs = [-clampedHalf, clampedHalf];
    poleZMm = frontZMm - 3 - 125 - chanThk - 12 - spec.poleOD / 2;
  } else if (spec.balanced) {
    const chanThk = spec.chanW >= 80 ? 10 : 8;
    poleXs = [0];
    poleZMm = frontZMm - 3 - 125 - chanThk - 12 - spec.poleOD / 2;
  } else {
    // Unbalanced single pole (Types IA, IIA, IIIA): pole near left edge (H 2216 Section C-C: ≤100mm edge to pole face)
    // Section D-D/H-H stack from backFaceZ rearward: 45mm gap under rail -> 140mm plate spans backFaceZ-185..-45,
    // 90mm RHS (-185..-95), twin Ø240×10 flange plates (-205..-185), 50mm stem (-255..-205), then pole center.
    const offsetX = -clampedW / 2 + Math.min(260, spec.poleOD / 2 + 100);
    poleXs = [offsetX];
    poleZMm = frontZMm - 3 - 255 - spec.poleOD / 2;
  }

  // Pole(s) extend from top of buried baseplate (y = -300 + 25 + bpThk per H 2217) to 50mm below sign top (H 2212A)
  const poleBotY = -300 + 25 + spec.bpThk;
  const poleTopY = clearH + clampedH - 50;
  const poleLen = poleTopY - poleBotY;

  for (const px of poleXs) {
    createCylMm(group, spec.poleOD / 2, spec.poleOD / 2, poleLen, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(poleBotY + poleLen / 2),
      z: mm(poleZMm),
      name: 'sign_pole',
      label: `Ø${spec.poleOD}×${spec.poleThk} CHS Sign Pole (Table 1)`,
      dimsMm: `Ø${spec.poleOD} × ${spec.poleThk} thk × ${Math.round(poleLen)} mm`,
      materialName: 'S355J2H CHS · Hot-Dip Galvanized (H 2218/2221)',
    }, 28);

    // Pole top cap: 6 thk circular steel plate, dia = OD + 15mm (H 2215 Detail 5 & H 2221 Note 7 min. 6mm fillet weld)
    const capDia = spec.poleOD + 15;
    createCylMm(group, capDia / 2, capDia / 2, 6, mats.galvanizedSteel, {
      x: mm(px),
      y: mm(poleTopY + 3),
      z: mm(poleZMm),
      name: 'pole_top_cap',
      label: `6mm Cap Plate Ø${capDia.toFixed(1)} (H 2215 Detail 5)`,
      dimsMm: `Ø${capDia.toFixed(1)} × 6 thk mm`,
    }, 24);
  }

  // Anchorage + stepped concrete footing (H 2217 / H 2219)
  addRdsAnchorageAndFooting(group, spec, poleXs, poleZMm, mats);

  // Sign panels + rear framing (H 2213 / H 2214 / H 2215 / H 2216)
  addRdsSignPanelsAndFrame(group, clampedW, clampedH, clearH, poleXs, poleZMm, spec, frontZMm, mats);

  // Optional Floodlight Assembly (H 2222 / H 2223)
  if (showFloodlight) {
    addRdsFloodlightAssembly(group, poleXs, poleTopY, poleZMm, clearH + clampedH, mats);
  }

  const areaM2 = ((clampedW * clampedH) / 1e6).toFixed(2);
  return {
    group,
    dimensionsMm: {
      length: Math.max(clampedW, spec.footB),
      width: showFloodlight ? 1900 : spec.footD,
      height: (showFloodlight ? clearH + clampedH + 370 : clearH + clampedH) + 300 + spec.pedD + 875,
    },
    summary: `H 2212A Type ${typeKey} · ${clampedW}×${clampedH} (${areaM2} m²) · Ø${spec.poleOD}×${spec.poleThk} CHS · Clear ${clearH}mm`,
  };
}

export const TRAFFIC_SIGN_MODELS = [
  {
    id: 'h2212a',
    drawingNo: 'H 2212A–H 2225A',
    title: 'Roadside Directional Sign — Single Pole (Types I–III & IA–IIIA)',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2212a.pdf',
    description: 'Standard HyD single-pole roadside directional sign covering Balanced (Types I, II, III) and Unbalanced Cantilever (Types IA, IIA, IIIA) arrangements with exact CHS poles, rear 100×65×7 angles & 133×102×13 tees, 90×50×5 RHS cantilevers, 4-bolt baseplate anchorage, stepped footings, and optional H 2222/2223 floodlights.',
    specs: {
      steel: 'Ø139.7×6.3 / Ø168.3×6.3 / Ø193.7×10 CHS (S355J2H); 100×65×7 Angles; 133×102×13 Tees; 90×50×5 RHS (IA–IIIA)',
      concrete: 'Grade 30/20 Footing + 75mm Blinding + Grade 20/20 Surround (Table 4, H 2219)',
      finish: 'Hot-Dip Galvanized to BS EN ISO 1461 + Paint System D; 3mm Aluminium Sign Panels',
      notes: 'Clear height per TPDM Vol.3 Cl. 3.4.3.23 (H 2225A Note 16). Blank face shown (graphics not on H 2212A–2225A).',
    },
    params: [
      {
        key: 'signType',
        label: 'Sign Type (Table 1, H 2218)',
        type: 'select',
        options: [
          { value: 'I', label: 'Type I — Balanced (≤2 m², Ø139.7)' },
          { value: 'II', label: 'Type II — Balanced (≤3 m², Ø168.3)' },
          { value: 'III', label: 'Type III — Balanced (≤6 m², Ø193.7)' },
          { value: 'IA', label: 'Type IA — Cantilever (≤2 m², Ø139.7)' },
          { value: 'IIA', label: 'Type IIA — Cantilever (≤3 m², Ø168.3)' },
          { value: 'IIIA', label: 'Type IIIA — Cantilever (≤6 m², Ø193.7)' },
        ],
        default: 'III',
      },
      { key: 'signW', label: 'Sign Width (W)', type: 'range', min: 1000, max: 3000, step: 100, default: 2400, unit: 'mm' },
      { key: 'signH', label: 'Sign Height (H)', type: 'range', min: 900, max: 2500, step: 100, default: 1800, unit: 'mm' },
      { key: 'clearH', label: 'Clear Height (TPDM Ref.)', type: 'range', min: 2100, max: 3000, step: 100, default: 2100, unit: 'mm' },
      { key: 'showFloodlight', label: 'External Floodlight (H 2222/2223)', type: 'toggle', default: false },
    ],
    build(params, mats) {
      return buildDirectionalSign(
        params.signType || 'III',
        Number(params.signW) || 2400,
        Number(params.signH) || 1800,
        Number(params.clearH) || 2100,
        Boolean(params.showFloodlight),
        mats
      );
    },
  },

  {
    id: 'h2212a_double',
    drawingNo: 'H 2212A–H 2225A',
    title: 'Roadside Directional Sign — Double Pole (Types IV & V)',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2212a.pdf',
    description: 'Large twin-pole roadside directional sign (Types IV ≤12 m² and V ≤20 m²) with Ø193.7×12.5 or Ø244.5×16 CHS poles, 6-bolt base plates & 60° gusset plates (Plan K-K), 800mm bolt embedment, 4000mm wide stepped footing, and horizontal & vertical panel butt joints (H 2213).',
    specs: {
      steel: 'Ø193.7×12.5 CHS (IV) / Ø244.5×16 CHS (V); 180×90×26 Channels; 100×65×7 Angles; 133×102×13 Tees',
      concrete: 'Grade 30/20 Footing (4000×3000 or 4000×3500×800 + 600 pedestals + 75 blinding)',
      finish: 'Hot-Dip Galvanized + Paint System D; 3mm Aluminium Sign Panels (≤1220×2400 each)',
      notes: 'Pole clearance 1500–2500mm, max 1250mm side overhang (H 2212A). Blank face shown.',
    },
    params: [
      {
        key: 'signType',
        label: 'Sign Type (Table 1, H 2218)',
        type: 'select',
        options: [
          { value: 'IV', label: 'Type IV — Double Pole (≤12 m², Ø193.7×12.5)' },
          { value: 'V', label: 'Type V — Double Pole (≤20 m², Ø244.5×16)' },
        ],
        default: 'IV',
      },
      { key: 'signW', label: 'Sign Width (W)', type: 'range', min: 2800, max: 4000, step: 100, default: 3600, unit: 'mm' },
      { key: 'signH', label: 'Sign Height (H)', type: 'range', min: 2200, max: 6000, step: 200, default: 3000, unit: 'mm' },
      { key: 'clearH', label: 'Clear Height (TPDM Ref.)', type: 'range', min: 2100, max: 3500, step: 100, default: 2400, unit: 'mm' },
    ],
    build(params, mats) {
      return buildDirectionalSign(
        params.signType || 'IV',
        Number(params.signW) || 3600,
        Number(params.signH) || 3000,
        Number(params.clearH) || 2400,
        false,
        mats
      );
    },
  },

  {
    id: 'h2208f',
    drawingNo: 'H 2208F / H 2206D',
    title: 'Double Street Name Plates on New Support',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2208f.pdf',
    description: 'Iconic Hong Kong back-to-back street name plates (324mm H, R25 rounded corners) with English, Chinese & building numbers on a Ø76.1×5 CHS post.',
    specs: {
      steel: 'Ø76.1×5 CHS S275J2H Tube + 40×40×800 Solid Internal Bar',
      concrete: 'Grade 20/20 Footing (per L≤1400 or L>1400 table)',
      finish: 'Paint System I Grey BS 5252F 18B19; 3mm AW-1200 Aluminium Plate',
      notes: 'Height ≥2300mm clearance; plate length 750–2000mm in 50mm increments; H2300A dome cap.',
    },
    params: [
      { key: 'enName', label: 'English Street Name', type: 'text', default: 'Des Voeux Road West' },
      { key: 'zhName', label: 'Chinese Street Name', type: 'text', default: '德輔道西' },
      { key: 'leftNums', label: 'Left Building Nos.', type: 'text', default: '363' },
      { key: 'rightNums', label: 'Right Building Nos.', type: 'text', default: '351C ◆ 345' },
      { key: 'arrowMode', label: 'Arrow Mode (Note 2)', type: 'select', options: [{ value: 'double', label: 'Double Arrows (Mid-street)' }, { value: 'left', label: 'Left Arrow Only' }, { value: 'right', label: 'Right Arrow Only' }], default: 'double' },
      { key: 'plateLength', label: 'Plate Length (L)', type: 'range', min: 750, max: 2000, step: 50, default: 1450, unit: 'mm' },
      { key: 'clearanceH', label: 'Clear Height Below Plate', type: 'range', min: 2300, max: 2700, step: 100, default: 2300, unit: 'mm' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const L = Number(params.plateLength);
      const clearH = Number(params.clearanceH);
      const plateH = 324;
      const totalH = clearH + plateH + 35;

      createCylMm(group, 38.05, 38.05, totalH + 600, mats.paintedGrey, {
        y: mm((totalH - 600) / 2),
        name: 'chs_76_post',
        label: 'Ø76.1×5 CHS Support Post',
        materialName: 'Grade S275J2H CHS Tube · Galvanized + Paint Sys I Grey',
      }, 24);
      addH2300ADomeCapMm(group, 76.1, totalH, mats.paintedGrey, mats);

      const chanLen = L <= 1400 ? 800 : 1400;
      const plateCenterY = clearH + plateH / 2;
      for (const cyOffset of [-81, 81]) {
        // Real Ø76.1 split-clamp collars + M10 S.S. bolts/nuts squeezing both H 2211D channels to the post
        addPostClampBracketMm(group, 76.1, plateCenterY + cyOffset, mats, {
          bandHMm: 40,
          bandThkMm: 4,
          bothSides: true,
          channelLenMm: chanLen,
          channelZOffMm: 47,
          namePrefix: 'snp_clamp',
        });
      }

      const tex = createStreetNamePlateTexture({
        enName: params.enName || 'Des Voeux Road West',
        zhName: params.zhName || '德輔道西',
        leftNums: params.leftNums ?? '363',
        rightNums: params.rightNums ?? '351C ◆ 345',
        arrowMode: params.arrowMode,
        lengthMm: L,
      });

      const plateShape = createRoundedRectShapeMm(L, plateH, 25);
      const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: mm(3), bevelEnabled: false });
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.1 });
      const edgeMat = mats.stainlessSteel;

      for (const side of [-1, 1]) {
        addMesh(group, plateGeo, edgeMat, {
          y: mm(plateCenterY),
          z: side * mm(55),
          ry: side === -1 ? Math.PI : 0,
          name: `street_plate_body_${side}`,
          label: 'Street Name Plate Backing (H2206D)',
          dimsMm: `${L} × 324 × 3 thk mm (R25 corners)`,
          materialName: '3mm AW-1200 Temper H14 Aluminium Plate',
        });
        const facePlane = new THREE.ShapeGeometry(plateShape);
        const pos = facePlane.attributes.position;
        const uvs = new Float32Array(pos.count * 2);
        const halfW = mm(L / 2);
        const halfH = mm(plateH / 2);
        for (let idx = 0; idx < pos.count; idx++) {
          uvs[idx * 2] = (pos.getX(idx) + halfW) / (2 * halfW);
          uvs[idx * 2 + 1] = (pos.getY(idx) + halfH) / (2 * halfH);
        }
        facePlane.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        addMesh(group, facePlane, faceMat, {
          y: mm(plateCenterY),
          z: side * mm(58.5),
          ry: side === -1 ? Math.PI : 0,
          name: `street_plate_face_${side}`,
          label: 'Street Name Plate Face (H2206D)',
          dimsMm: `${L} × 324 mm`,
          materialName: 'Class CR2 / RA1 Retro-Reflective Sheeting',
        });
      }

      const footW = L <= 1400 ? 525 : 650;
      createConcreteFootingMm(group, footW, footW, 700, { w: 200, h: 6, d: 200, yOffsetFromBottom: 100 }, mats);

      return {
        group,
        dimensionsMm: { length: L, width: 120, height: totalH + 15 },
        summary: `Plate ${L}×324mm · Clear height ${clearH}mm · Ø76.1×5 CHS`,
      };
    },
  },

  {
    id: 'h2147g',
    drawingNo: 'H 2147G',
    title: 'Single Post Traffic Sign Support',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2147g.pdf',
    description: 'Standard Ø76.1×3.6 CHS traffic sign post (3m / 3.5m / 4m manufactured length, Note 10) with welded 150×150×6mm base plate, internal 40×40 solid bar (800mm AGL), and BS 5252F grey or Restricted-Zone colour coding.',
    specs: {
      steel: 'Ø76.1×3.6 Medium Series CHS (BS EN 10255) + 40×40 solid bar (800 mm AGL, Note 13) + welded 150×150×6 mm base plate (4 mm fillet weld)',
      concrete: 'Grade 20/20: Concrete 300×300×450 / 400×400×450; Soil & Block Paved 300×300×500 / 400×400×600 (100 mm cover below base plate)',
      finish: 'Paint System I: BS 5252F 18B19 Grey or BS 381C Restricted Zone colours',
      notes: 'Note 7: Green (262) 8am–10am & 5pm–7pm; Yellow (355) 7am–7pm; Red (537) 7am–12pm. Note 10: Manufactured post length 3m / 3.5m / 4m ("Say 3000" on drg is G.L. to C.G. of sign plates). Note 11: In block paved footpath, footing lowered for paving blocks + sand course (90 mm) and adopts soil footing sizes. Companion Sheet 2: H 2148C.',
    },
    params: [
      { key: 'postLength', label: 'Manufactured Post Length (Note 10)', type: 'select', options: [{ value: 3000, label: '3000 mm (total tube)' }, { value: 3500, label: '3500 mm (total tube)' }, { value: 4000, label: '4000 mm (total tube)' }], default: 3000 },
      { key: 'footingType', label: 'Footing / Surface (Note 11)', type: 'select', options: [{ value: 'concrete', label: 'Concrete Pavement (top at G.L.)' }, { value: 'soil', label: 'Soil (top at G.L.)' }, { value: 'block_paved', label: 'Block Paved Footpath (−90 mm, soil size)' }], default: 'concrete' },
      { key: 'signArea', label: 'Sign Plate Area (Footing Table)', type: 'select', options: [{ value: 'small', label: 'A < 0.5 m² (300×300 footing)' }, { value: 'large', label: '0.5 < A < 1.0 m² (400×400 footing)' }], default: 'small' },
      { key: 'postColor', label: 'Post Colour (Note 7)', type: 'select', options: [{ value: 'grey', label: 'Standard Grey (BS 18B19)' }, { value: 'yellow', label: '7am–7pm Restricted (Yellow 355)' }, { value: 'red', label: '7am–12pm Restricted (Red 537)' }, { value: 'green', label: 'Peak Hours Restricted (Green 262)' }], default: 'grey' },
      { key: 'signFace', label: 'Sign Face', type: 'select', options: [{ value: 'speed50', label: '50 km/h Speed Limit (Ø600)' }, { value: 'no_entry', label: 'No Entry (Ø600)' }, { value: 'give_way', label: 'Give Way 讓路 (600mm)' }], default: 'speed50' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const postLen = Number(params.postLength);
      const footingType = params.footingType || 'concrete';
      const isLargeArea = params.signArea === 'large';

      // Footing table per H 2147G Note 11:
      // - In concrete pavement: A < 0.5 m² → 300×300×450; 0.5 < A < 1.0 m² → 400×400×450
      // - In soil (and block paved footpath per Note 11): A < 0.5 m² → 300×300×500; 0.5 < A < 1.0 m² → 400×400×600
      const usesSoilSize = footingType === 'soil' || footingType === 'block_paved';
      const footingTopOffset = footingType === 'block_paved' ? 90 : 0; // 60 mm paving blocks + 30 mm sand course
      const footW = isLargeArea ? 400 : 300;
      const footD = usesSoilSize ? (isLargeArea ? 600 : 500) : 450;
      const footingBottomY = -footingTopOffset - footD;

      // 150×150×6 mm base plate welded to bottom of post with 100 mm concrete cover below plate (scaled from H 2147G)
      const coverBelowPlate = 100;
      const basePlateThk = 6;
      const plateBottomY = footingBottomY + coverBelowPlate;
      const plateTopY = plateBottomY + basePlateThk;

      // Post manufactured length runs from top of welded base plate up to underside of H 2300 dome cap
      const postBottomY = plateTopY;
      const aboveH = postBottomY + postLen;
      const postMat = getFinishMat(mats, params.postColor);

      createCylMm(group, 38.05, 38.05, postLen, postMat, {
        y: mm(postBottomY + postLen / 2),
        name: 'sign_post',
        label: 'Ø76.1×3.6 CHS Traffic Sign Post',
        dimsMm: `Ø76.1 × ${postLen} mm (${aboveH} mm AGL)`,
        materialName: 'Medium Series CHS (BS EN 10255) · Galvanized + Paint Sys I',
      }, 24);
      addH2300ADomeCapMm(group, 76.1, aboveH, postMat, mats);

      // 4 mm continuous fillet weld collar joining CHS post bottom to top face of 150×150×6 base plate (H 2147G / H 2148C)
      createCylMm(group, 38.05, 42.05, 4, mats.galvanizedSteel, {
        y: mm(plateTopY + 2),
        isFooting: true,
        name: 'base_plate_fillet_weld',
        label: '4 mm Continuous Fillet Weld (H 2147G / H 2148C)',
        dimsMm: 'Ø76.1–84.1 × 4 mm leg',
        materialName: 'Continuous Fillet Weld · 2 Coats Zinc-Rich Paint (BS 4652)',
      }, 24);

      // 40×40 solid square steel bar resting freely on top of base plate inside the CHS tube up to 800 mm AGL (Note 13)
      const barTopY = 800;
      const barLen = barTopY - plateTopY;
      createBoxMm(group, 40, barLen, 40, mats.galvanizedSteel, {
        y: mm(plateTopY + barLen / 2),
        isFooting: true,
        name: 'internal_solid_bar',
        label: '40×40 Solid Square Steel Bar (Note 13)',
        dimsMm: `40 × 40 × ${barLen} mm (800 mm AGL)`,
        materialName: 'Grade S275 Mild Steel · Hot-Dip Galvanized (loose on base plate)',
      });

      const tex = createTrafficSignTexture(params.signFace);
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.05 });

      const signY = aboveH - 340;
      if (params.signFace === 'give_way') {
        const triShape = new THREE.Shape();
        triShape.moveTo(0, -mm(248));
        triShape.lineTo(mm(282), mm(248));
        triShape.lineTo(-mm(282), mm(248));
        triShape.closePath();
        const geo = new THREE.ExtrudeGeometry(triShape, { depth: mm(3), bevelEnabled: false });
        addMesh(group, geo, mats.paintedGrey, {
          y: mm(signY),
          z: mm(56),
          label: 'Aluminium Sign Plate (Triangle)',
          dimsMm: '600 × 520 × 3 thk mm',
          materialName: '3mm AW-1200 Aluminium Plate',
        });
        // Official TS 102 SVG aspect ratio (283.34 : 252.20 = 600 × 534 mm)
        const plane = new THREE.PlaneGeometry(mm(600), mm(534));
        addMesh(group, plane, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.15, roughness: 0.25 }), {
          y: mm(signY),
          z: mm(60.5),
          label: 'Give Way Sign Face (TS 102)',
          dimsMm: '600 mm Triangle',
          materialName: 'BS EN 12899-1 Retro-Reflective Sheeting',
        });
      } else {
        createCylMm(group, 300, 300, 3, mats.paintedGrey, {
          y: mm(signY),
          z: mm(57.5),
          rx: Math.PI / 2,
          label: 'Aluminium Sign Backing Plate',
          materialName: '3mm AW-1200 Aluminium Plate',
        }, 36);
        const circle = new THREE.CircleGeometry(mm(298), 36);
        addMesh(group, circle, faceMat, {
          y: mm(signY),
          z: mm(60),
          label: params.signFace === 'no_entry' ? 'No Entry Sign Face' : '50 km/h Speed Limit Face',
          dimsMm: 'Ø600 mm',
          materialName: 'BS EN 12899-1 Retro-Reflective Sheeting',
        });
      }

      // Twin Ø76.1 split-clamp collars + M10 S.S. bolts/nuts + horizontal channels fixing sign plate to post
      for (const [cy, pfx] of [[signY + 110, 'upper_clamp'], [signY - 110, 'lower_clamp']]) {
        const chanLen = params.signFace === 'give_way'
          ? (cy > signY ? 340 : 130) // tapered inverted triangle width: 427mm @ +110, 173mm @ -110
          : 260;
        addPostClampBracketMm(group, 76.1, cy, mats, {
          bandHMm: 40,
          bandThkMm: 4,
          channelLenMm: chanLen,
          channelZOffMm: 48,
          namePrefix: pfx,
        });
      }

      const concreteLabel = footingType === 'block_paved'
        ? `Grade 20/20 Concrete Footing (Top −90 mm for Paving & Sand · Soil Size ${footW}×${footW}×${footD})`
        : footingType === 'soil'
          ? `Grade 20/20 Concrete Footing (In Soil · ${footW}×${footW}×${footD})`
          : `Grade 20/20 Concrete Footing (Concrete Pavement · ${footW}×${footW}×${footD})`;

      createConcreteFootingMm(
        group,
        footW,
        footW,
        footD,
        { w: 150, h: basePlateThk, d: 150, yOffsetFromBottom: coverBelowPlate + basePlateThk / 2 },
        mats,
        { topY: mm(-footingTopOffset), concreteGrade: concreteLabel }
      );

      // Sloped drainage top ("Fall" on H 2147G) when footing top is exposed at ground level
      if (footingTopOffset === 0) {
        const fallH = 25;
        const fallMesh = createCylMm(group, 54, footW / Math.SQRT2, fallH, mats.concreteFooting, {
          y: mm(fallH / 2 - 2),
          ry: Math.PI / 4,
          isFooting: true,
          name: 'footing_fall_haunch',
          label: 'Sloped Footing Top ("Fall" · H 2147G)',
          dimsMm: `${footW} × ${footW} × ${fallH} mm fall`,
          materialName: concreteLabel,
        }, 4);
        fallMesh.receiveShadow = false;
        fallMesh.renderOrder = 2;
      }

      return {
        group,
        dimensionsMm: { length: 600, width: Math.max(100, footW), height: aboveH + 15 },
        summary: `Post ${postLen}mm (AGL ${aboveH}mm · Sign C.G. ${signY}mm) · Footing ${footW}×${footW}×${footD}mm${footingTopOffset ? ' @ −90mm' : ''}`,
      };
    },
  },

  {
    id: 'h2232c',
    drawingNo: 'H 2232C',
    title: 'Pedestrian Directional Sign Support',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2232c.pdf',
    description: 'Pedestrian fingerpost directional sign support with Ø76.1×5 CHS post (BS 5252F 18B19 grey), 40×40 solid internal bar, H 2300 dome cap, 1.5mm S.S. mounting brackets, and 1–8 aluminium directional blades (700×120×3mm).',
    specs: {
      steel: 'Ø76.1×5 CHS (S275J2H) + 40×40×800 Solid Bar + 1.5mm S.S. Brackets',
      concrete: 'Grade 20/20 (625×625×500 for 1–4 signs; 800×800×600 for 5–8 signs)',
      finish: 'Paint System I Grey (BS 5252F 18B19); 3mm Temper H14 Aluminium Blades',
      notes: 'Maximum 8 directional sign plates; 200×200×6 mild steel base plate.',
    },
    params: [
      { key: 'signCount', label: 'Directional Blades (Max 8)', type: 'range', min: 1, max: 8, step: 1, default: 4, unit: 'plates' },
      { key: 'postHeight', label: 'Post Height Above Ground', type: 'range', min: 2400, max: 3200, step: 100, default: 2800, unit: 'mm' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const count = Number(params.signCount);
      const aboveH = Number(params.postHeight);
      const footW = count <= 4 ? 625 : 800;
      const footD = count <= 4 ? 500 : 600;

      // Ø76.1×5 CHS post + H 2300 dome cap
      createCylMm(group, 38.05, 38.05, aboveH + footD - 100, mats.paintedGrey, {
        y: mm((aboveH - (footD - 100)) / 2),
        name: 'chs_76_post',
        label: 'Ø76.1×5 CHS Support Post (BS 18B19 Grey)',
      }, 24);
      addH2300ADomeCapMm(group, 76.1, aboveH, mats.paintedGrey, mats);
      // 40×40 solid internal steel bar (800mm above ground)
      createBoxMm(group, 40, 800 + footD - 100, 40, mats.darkSteel, {
        y: mm((800 - (footD - 100)) / 2),
        name: 'solid_internal_bar',
        label: '40×40 Solid Square Internal Steel Bar',
      });

      // Up to 8 directional 700×120×3mm aluminium blades (blue PDS face w/ 8mm white border & rounded corners)
      const angles = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
      const makeRoundedPolyShape = (ptsMm, cornerRadiusMm) => {
        const s = new THREE.Shape();
        const n = ptsMm.length;
        for (let i = 0; i < n; i++) {
          const prev = ptsMm[(i - 1 + n) % n];
          const curr = ptsMm[i];
          const next = ptsMm[(i + 1) % n];
          const dx1 = prev[0] - curr[0];
          const dy1 = prev[1] - curr[1];
          const len1 = Math.hypot(dx1, dy1);
          const dx2 = next[0] - curr[0];
          const dy2 = next[1] - curr[1];
          const len2 = Math.hypot(dx2, dy2);
          const ux1 = dx1 / len1;
          const uy1 = dy1 / len1;
          const ux2 = dx2 / len2;
          const uy2 = dy2 / len2;
          const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uy1 * uy2));
          const halfAng = Math.acos(dot) / 2;
          const pullback = Math.min(cornerRadiusMm / Math.max(0.05, Math.tan(halfAng)), len1 * 0.4, len2 * 0.4);
          const pIn = [mm(curr[0] + ux1 * pullback), mm(curr[1] + uy1 * pullback)];
          const pOut = [mm(curr[0] + ux2 * pullback), mm(curr[1] + uy2 * pullback)];
          if (i === 0) s.moveTo(pIn[0], pIn[1]);
          else s.lineTo(pIn[0], pIn[1]);
          s.quadraticCurveTo(mm(curr[0]), mm(curr[1]), pOut[0], pOut[1]);
        }
        s.closePath();
        return s;
      };

      const outerR = 16;
      const borderMm = 8;
      const tipInset = borderMm * Math.SQRT2;
      const bladeShape = makeRoundedPolyShape(
        [[0, -60], [640, -60], [700, 0], [640, 60], [0, 60]],
        outerR
      );
      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: mm(3), bevelEnabled: false, curveSegments: 12 });
      bladeGeo.translate(0, 0, -mm(1.5));

      const blueShape = makeRoundedPolyShape(
        [
          [borderMm, -(60 - borderMm)],
          [640 - (tipInset - borderMm), -(60 - borderMm)],
          [700 - tipInset, 0],
          [640 - (tipInset - borderMm), 60 - borderMm],
          [borderMm, 60 - borderMm],
        ],
        Math.max(2, outerR - borderMm)
      );
      const blueFaceGeo = new THREE.ExtrudeGeometry(blueShape, { depth: mm(3.3), bevelEnabled: false, curveSegments: 12 });
      blueFaceGeo.translate(0, 0, -mm(1.65));
      const pdsBlueMat = new THREE.MeshStandardMaterial({
        color: 0x0055a5,
        roughness: 0.34,
        metalness: 0.08,
        userData: { materialLabel: 'Reflective Traffic Blue Sheeting (PDS Plate)' },
      });

      for (let i = 0; i < count; i++) {
        const by = aboveH - 110 - i * 160;
        const g = new THREE.Group();
        g.position.set(0, mm(by), 0);
        g.rotation.y = angles[i % angles.length];
        createCylMm(g, 41, 41, 120, mats.stainlessSteel, {
          name: 'ss_clamp_bracket',
          label: '1.5mm S.S. Sign Mounting Bracket',
        }, 18);
        // Twin pinch ears clamping flush against 3mm blade + twin M8 S.S. bolts/nuts through blade & collar ears
        for (const ez of [-1, 1]) {
          createBoxMm(g, 34, 120, 3, mats.stainlessSteel, {
            x: mm(55),
            z: mm(ez * 3),
            name: 'ss_clamp_ear',
            label: 'S.S. Collar Clamp Ear',
          });
        }
        for (const bOff of [-35, 35]) {
          createCylMm(g, 4.5, 4.5, 22, mats.stainlessSteel, {
            x: mm(58),
            y: mm(bOff),
            rx: Math.PI / 2,
            name: 'ss_clamp_bolt',
            label: 'M8 S.S. Blade Clamp Bolt & Nut',
          }, 6);
          for (const bz of [-1, 1]) {
            createCylMm(g, 7.5, 7.5, 5, mats.stainlessSteel, {
              x: mm(58),
              y: mm(bOff),
              z: mm(bz * 7),
              rx: Math.PI / 2,
              name: bz === 1 ? 'ss_clamp_bolt_head' : 'ss_clamp_hex_nut',
              label: bz === 1 ? 'M8 S.S. Bolt Head' : 'M8 S.S. Hex Nut',
            }, 6);
          }
        }
        addMesh(g, bladeGeo, mats.whiteBand, {
          x: mm(46),
          name: 'ped_dir_blade_border',
          label: '700×120×3 PDS Blade White Border',
          dimsMm: '700 × 120 × 3 mm',
        });
        addMesh(g, blueFaceGeo, pdsBlueMat, {
          x: mm(46),
          name: 'ped_dir_blade_face',
          label: 'PDS Blue Directional Sign Face (8mm white border)',
          dimsMm: '700 × 120 × 3 mm',
        });
        group.add(g);
      }

      createConcreteFootingMm(group, footW, footW, footD, { w: 200, h: 6, d: 200, yOffsetFromBottom: 100 }, mats);
      return {
        group,
        dimensionsMm: { length: 1480, width: 1480, height: aboveH + 15 },
        summary: `${count} × 700×120mm blade(s) · Ø76.1×5 CHS · ${footW}×${footW}×${footD}mm footing`,
      };
    },
  },

  {
    id: 'h2301',
    drawingNo: 'H 2301 — H 2304',
    title: 'Directional Signage for Visitors',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2301.pdf',
    description: 'Hong Kong visitor wayfinding totem (H 2301–H 2304) with Black (BS 08A14) Ø76.1×5 CHS post (max 3720mm), White/Pink (Pantone 233c) 150×150×450mm S.S. beacon, tapered 700×120mm Pink/Blue (Pantone 293c) directional modules (max 6, H 2303 clamps), and optional 1- or 2-sided 300×650mm Pink Directory Map panel.',
    specs: {
      steel: 'Ø76.1×5 CHS (S355J2H) + 40×40 Solid Bar + 1.5mm/2mm S.S. Beacon, Clamps & Casing',
      concrete: 'Grade 20/20 (400×400×600mm footing, 200×200×6 base plate)',
      finish: 'Post Black BS 08A14; Beacon White/Pantone 233c; Modules 233c/293c; Clamps Black 426c',
      notes: 'Max 6 directional modules (H 2304 Note 14); max overall height 3720mm; 15R display panel corners.',
    },
    params: [
      { key: 'bladeCount', label: 'Directional Modules (Max 6)', type: 'range', min: 1, max: 6, step: 1, default: 3, unit: 'nos.' },
      { key: 'bladeColor', label: 'Module Colour (H 2304)', type: 'select', options: [{ value: 'pink', label: 'Pink (Pantone 233c)' }, { value: 'blue', label: 'Blue (Pantone 293c)' }], default: 'pink' },
      { key: 'displayMode', label: 'Directory Map Panel', type: 'select', options: [{ value: 'double', label: '2-Sided Display Panel' }, { value: 'single', label: '1-Sided Display Panel' }, { value: 'none', label: 'No Display Panel' }], default: 'double' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const totalH = 3720;
      const blades = Number(params.bladeCount);
      const pinkMat = new THREE.MeshStandardMaterial({
        color: 0xce0058,
        roughness: 0.38,
        metalness: 0.15,
        userData: { materialLabel: 'Pink (Pantone 233c · H 2304)' },
      });
      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x003da5,
        roughness: 0.38,
        metalness: 0.15,
        userData: { materialLabel: 'Blue (Pantone 293c · H 2304)' },
      });
      const moduleMat = params.bladeColor === 'blue' ? blueMat : pinkMat;

      // Ø76.1×5 CHS post (Black BS 5252F 08A14 per H 2304 Note 5)
      createCylMm(group, 38.05, 38.05, 3220 + 500, mats.paintedBlack, {
        y: mm((3220 - 500) / 2),
        name: 'chs_76_post',
        label: 'Ø76.1×5 CHS Support Post (Black BS 08A14)',
      }, 24);
      createBoxMm(group, 40, 1300, 40, mats.darkSteel, {
        y: mm(150),
        name: 'solid_internal_bar',
        label: '40×40 Solid Square Steel Bar (800mm above G.L.)',
      });

      // Top S.S. Beacon Lantern (150×150×450mm, Opaque White w/ Pink Pantone 233c top/trim per H 2304 Note 16)
      const beaconY = 3270 + 225;
      createBoxMm(group, 150, 450, 150, mats.whiteBand, {
        y: mm(beaconY),
        name: 'visitor_beacon',
        label: '150×150×450mm Visitor Beacon (White / Pantone 233c)',
      });
      createBoxMm(group, 154, 48, 154, pinkMat, {
        y: mm(3270 + 420),
        name: 'visitor_beacon_band',
        label: 'Beacon Graphic Band (Pantone 233c)',
      });
      createCylMm(group, 44, 44, 50, mats.paintedBlack, {
        y: mm(3245),
        name: 'beacon_perforated_collar',
        label: 'Perforated S.S. Beacon Neck (Black 426c)',
      }, 18);

      // Tapered directional modules (700×120mm, 100mm wide at post tapering to pointed tip per H 2303 Plan)
      const modShape = new THREE.Shape();
      modShape.moveTo(0, mm(-50));
      modShape.lineTo(mm(650), mm(-12));
      modShape.quadraticCurveTo(mm(700), 0, mm(650), mm(12));
      modShape.lineTo(0, mm(50));
      modShape.closePath();
      const modGeo = new THREE.ExtrudeGeometry(modShape, { depth: mm(120), bevelEnabled: false });
      modGeo.rotateX(-Math.PI / 2);
      modGeo.translate(0, -mm(60), 0);

      const dirs = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4];
      for (let i = 0; i < blades; i++) {
        const by = 3100 - i * 145;
        const bg = new THREE.Group();
        bg.position.y = mm(by);
        bg.rotation.y = dirs[i % dirs.length];
        createCylMm(bg, 43, 43, 120, mats.paintedBlack, { name: 'module_clamp', label: '2mm S.S. Post Clamp (Black Pantone 426c)' }, 18);
        // Rear pinch ears + twin M8 S.S. clamping bolts/nuts securing each module clamp to the Ø76.1 post
        for (const ez of [-1, 1]) {
          createBoxMm(bg, 26, 120, 4, mats.paintedBlack, {
            x: mm(-52),
            z: mm(ez * 6),
            name: 'module_clamp_ear',
            label: 'S.S. Clamp Pinch Ear (Black Pantone 426c)',
          });
        }
        for (const bOff of [-34, 34]) {
          createCylMm(bg, 4.5, 4.5, 28, mats.stainlessSteel, {
            x: mm(-55),
            y: mm(bOff),
            rx: Math.PI / 2,
            name: 'module_clamp_bolt',
            label: 'M8 S.S. Module Clamp Bolt & Nut',
          }, 6);
          for (const bz of [-1, 1]) {
            createCylMm(bg, 7.5, 7.5, 5, mats.stainlessSteel, {
              x: mm(-55),
              y: mm(bOff),
              z: mm(bz * 10.5),
              rx: Math.PI / 2,
              name: bz === 1 ? 'module_clamp_bolt_head' : 'module_clamp_hex_nut',
              label: bz === 1 ? 'M8 S.S. Bolt Head' : 'M8 S.S. Hex Nut',
            }, 6);
          }
        }
        addMesh(bg, modGeo, moduleMat, {
          x: mm(38),
          name: 'visitor_dir_module',
          label: `700×120mm Tapered Directional Module (H 2303)`,
          dimsMm: '700 × 100 (tapered) × 120 mm',
        });
        group.add(bg);
      }

      // Optional 1- or 2-sided 300×650mm Directory Map display panel (Pink Pantone 233c casing per H 2304 Note 18)
      if (params.displayMode !== 'none') {
        const isDouble = params.displayMode === 'double';
        const depthMm = isDouble ? 90 : 32; // double clears Ø76.1 post; single mounts proud via bolted collars
        const panelZ = isDouble ? 0 : 66;
        if (!isDouble) {
          for (const cy of [1325 - 220, 1325 + 220]) {
            addPostClampBracketMm(group, 76.1, cy, mats, {
              bandHMm: 38,
              bandThkMm: 4,
              channelLenMm: 180,
              channelZOffMm: 42,
              collarMat: mats.paintedBlack,
              namePrefix: 'dir_panel_clamp',
            });
          }
        }
        const panelShape = createRoundedRectShapeMm(300, 650, 15);
        const panelGeo = new THREE.ExtrudeGeometry(panelShape, { depth: mm(depthMm), bevelEnabled: false });
        panelGeo.translate(0, 0, -mm(depthMm / 2));
        addMesh(group, panelGeo, pinkMat, {
          y: mm(1325),
          z: mm(panelZ),
          name: 'directory_panel_casing',
          label: '300×650mm S.S. Directory Map Casing (Pantone 233c)',
        });
        const faceSides = isDouble ? [-1, 1] : [1];
        for (const s of faceSides) {
          createBoxMm(group, 270, 590, 4, mats.whiteBand, {
            y: mm(1325),
            z: mm(panelZ + s * (depthMm / 2 + 1)),
            name: 'directory_map_insert',
            label: 'Clear Acrylic Sheet w/ "DIRECTORY MAP" Insert',
          });
        }
      }

      createConcreteFootingMm(group, 400, 400, 600, { w: 200, h: 6, d: 200, yOffsetFromBottom: 100 }, mats);
      return {
        group,
        dimensionsMm: { length: 1400, width: 1400, height: totalH },
        summary: `Visitor Totem (H 2301–2304) · ${blades} ${params.bladeColor} module(s) · ${params.displayMode} map`,
      };
    },
  },

  {
    id: 'h2228e',
    drawingNo: 'H 2228E / H 2230C',
    title: 'Single Post Multi-Sign Support (Centre & Cantilever)',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2228e.pdf',
    description: 'Ø88.9×5 CHS multi-sign post (max 4200mm) combining double H 2208 street name plates with either centre-mounted traffic signs (H 2228E) or 40×40×3 RHS cantilever-mounted traffic signs (H 2230C), TPA-sized concrete footing, and H 2300 dome cap.',
    specs: {
      steel: 'Ø88.9×5 CHS (S275J2H) + 40×40×800 Solid Bar + 40×40×3 RHS Cantilever Arms',
      concrete: 'Grade 20/20 Footing per TPA Table (750×750×700 / 800×800×800 / 950×950×800)',
      finish: 'Paint System I Grey BS 5252F 18B19 (or Restricted Zone Yellow/Red/Green)',
      notes: 'Sign width/diameter ≤750mm; street name plate parallel to kerb.',
    },
    params: [
      { key: 'mountStyle', label: 'Traffic Sign Mounting', type: 'select', options: [{ value: 'centre', label: 'H 2228E — Centre-Mounted' }, { value: 'cantilever', label: 'H 2230C — Cantilever (40×40×3 RHS)' }], default: 'cantilever' },
      { key: 'signCount', label: 'Number of Traffic Signs', type: 'select', options: [{ value: 1, label: '1 Traffic Sign' }, { value: 2, label: '2 Traffic Signs' }], default: 2 },
      { key: 'tpaClass', label: 'Footing TPA Class (Note 10)', type: 'select', options: [{ value: 'small', label: '≤0.64 m² (750×750×700)' }, { value: 'medium', label: '0.64–1.0 m² (800×800×800)' }, { value: 'large', label: '1.0–1.28 m² (950×950×800)' }], default: 'medium' },
      { key: 'postColor', label: 'Post Colour (Note 7)', type: 'select', options: [{ value: 'grey', label: 'Standard Grey (BS 18B19)' }, { value: 'yellow', label: '7am–7pm Restricted (Yellow 355)' }, { value: 'red', label: '7am–12pm Restricted (Red 537)' }, { value: 'green', label: 'Peak Hours Restricted (Green 262)' }], default: 'grey' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const postMat = getFinishMat(mats, params.postColor);
      const isCant = params.mountStyle === 'cantilever';
      const signCount = Number(params.signCount);
      const footMap = { small: [750, 700], medium: [800, 800], large: [950, 800] };
      const [footW, footD] = footMap[params.tpaClass] || [800, 800];
      const postTop = signCount === 2 ? 4050 : 3450;

      // Ø88.9×5 CHS post + H 2300 dome cap + 40×40 internal bar
      createCylMm(group, 44.45, 44.45, postTop + footD - 100, postMat, {
        y: mm((postTop - (footD - 100)) / 2),
        name: 'chs_89_post',
        label: 'Ø88.9×5 CHS Multi-Sign Post',
      }, 24);
      addH2300ADomeCapMm(group, 88.9, postTop, postMat, mats);
      createBoxMm(group, 40, 800 + footD - 100, 40, mats.darkSteel, {
        y: mm((800 - (footD - 100)) / 2),
        name: 'solid_internal_bar',
        label: '40×40 Solid Square Internal Bar',
      });

      // Double H 2208 street name plates at y = 2462mm (2300mm clearance) + Ø88.9 clamp collars, channels & M10 S.S. bolts
      for (const cyOffset of [-81, 81]) {
        addPostClampBracketMm(group, 88.9, 2462 + cyOffset, mats, {
          bandHMm: 40,
          bandThkMm: 4,
          bothSides: true,
          channelLenMm: 800,
          channelZOffMm: 54,
          namePrefix: 'snp_clamp',
        });
      }
      const snpTex = createStreetNamePlateTexture({
        enName: 'Des Voeux Road West',
        zhName: '德輔道西',
        leftNums: '363',
        rightNums: '351C ◆ 345',
        arrowMode: 'double',
        lengthMm: 1350,
      });
      const snpFaceMat = new THREE.MeshStandardMaterial({ map: snpTex, roughness: 0.25, metalness: 0.1 });
      const snpShape = createRoundedRectShapeMm(1350, 324, 25);
      const snpGeo = new THREE.ExtrudeGeometry(snpShape, { depth: mm(3), bevelEnabled: false });
      for (const s of [-1, 1]) {
        addMesh(group, snpGeo, mats.stainlessSteel, {
          y: mm(2462),
          z: mm(s * 62),
          ry: s === -1 ? Math.PI : 0,
          name: 'street_name_plate',
          label: 'Double H 2208 Street Name Plate (1350×324)',
        });
        const face = new THREE.ShapeGeometry(snpShape);
        const pos = face.attributes.position;
        const uvs = new Float32Array(pos.count * 2);
        for (let idx = 0; idx < pos.count; idx++) {
          uvs[idx * 2] = (pos.getX(idx) + mm(675)) / mm(1350);
          uvs[idx * 2 + 1] = (pos.getY(idx) + mm(162)) / mm(324);
        }
        face.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        addMesh(group, face, snpFaceMat, {
          y: mm(2462),
          z: mm(s * 65.5),
          ry: s === -1 ? Math.PI : 0,
          name: 'street_name_plate_face',
          label: 'Street Name Plate Face',
        });
      }

      // Traffic signs (1 or 2)
      const signFaces = ['speed50', 'no_entry'];
      for (let i = 0; i < signCount; i++) {
        const sy = postTop - 360 - i * 740;
        const sTex = createTrafficSignTexture(signFaces[i]);
        const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.25, metalness: 0.05 });
        const sx = isCant ? 345 : 0;
        const sz = isCant ? 0 : 64;

        if (isCant) {
          // Bolted Ø88.9 clamp collar + rear M10 S.S. bolt (earSides: 'back' clears +X RHS arm) (H 2230C)
          addPostClampBracketMm(group, 88.9, sy, mats, {
            bandHMm: 56,
            bandThkMm: 5,
            earSides: 'back',
            collarMat: postMat,
            namePrefix: `cant_arm_clamp_${i}`,
          });
          // 40×40×3 RHS cantilever arm (500mm long for 600mm Ø sign per H 2230C table)
          createBoxMm(group, 500, 40, 40, postMat, {
            x: mm(250),
            y: mm(sy),
            z: mm(-24),
            name: 'cantilever_rhs_arm',
            label: '40×40×3 RHS Cantilever Arm (500mm)',
          });
          // Sign-to-arm saddle clamp & rear M8 bolts (flush to plate back, clear of front face)
          addArmSignClampMm(group, sx, sy, -24, 40, mats, { label: 'Sign-to-RHS Saddle Clamp & M8 Bolts' });
        } else {
          // Centre-mounted (H 2228E): twin Ø88.9 split-clamp collars + M10 S.S. bolts + horizontal channels
          for (const cy of [sy + 110, sy - 110]) {
            addPostClampBracketMm(group, 88.9, cy, mats, {
              bandHMm: 40,
              bandThkMm: 4,
              channelLenMm: 280,
              channelZOffMm: 54.5,
              namePrefix: `centre_sign_clamp_${i}`,
            });
          }
        }
        createCylMm(group, 300, 300, 3, mats.paintedGrey, {
          x: mm(sx),
          y: mm(sy),
          z: mm(sz),
          rx: Math.PI / 2,
          name: 'traffic_sign_back',
          label: 'Ø600×3 Aluminium Traffic Sign Plate',
        }, 32);
        const disc = new THREE.CircleGeometry(mm(299), 32);
        addMesh(group, disc, sMat, {
          x: mm(sx),
          y: mm(sy),
          z: mm(sz + 2.5),
          name: 'traffic_sign_face',
          label: `Traffic Sign Face (${signFaces[i]})`,
        });
      }

      createConcreteFootingMm(group, footW, footW, footD, { w: 200, h: 6, d: 200, yOffsetFromBottom: 100 }, mats);
      return {
        group,
        dimensionsMm: { length: 1350, width: 650, height: postTop + 15 },
        summary: `${isCant ? 'H 2230C Cantilever' : 'H 2228E Centre'} · ${signCount} sign(s) + H 2208 plates · Ø88.9×5 CHS`,
      };
    },
  },

  {
    id: 'h2269b',
    drawingNo: 'H 2268B / H 2269B / H 2270B',
    title: 'Multi-Sign Support (Perpendicular Traffic Signs)',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2269b.pdf',
    description: 'Single Ø88.9×5 CHS post (max 4200mm) supporting perpendicular traffic signs: either centre-mounted (H 2268B) or off-centered on twin Ø42.4×4 CHS bracket arms with 50mm dome caps & 3mm steel channels (H 2269B / H 2270B). Includes 6mm base-plate gussets per Plan E-E.',
    specs: {
      steel: 'Ø88.9×5 CHS + 40×40 Solid Bar + Ø42.4×4 CHS Arms + 200×200×6 Base Plate w/ 6mm Gussets',
      concrete: 'Grade 20/20 Footing (750×750×700mm)',
      finish: 'Paint System I Grey (BS 5252F 18B19); A2-70 S.S. Bolts',
      notes: 'Sign width ≤600mm (off-centered) or ≤750mm (centre-mounted).',
    },
    params: [
      { key: 'method', label: 'Mounting Method', type: 'select', options: [{ value: 'offcenter', label: 'H 2269B/2270B — Off-Centered (Ø42.4 Arms)' }, { value: 'centre', label: 'H 2268B — Centre-Mounted' }], default: 'offcenter' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const isOff = params.method !== 'centre';
      const postTop = 3650;
      const footW = 750;
      const footD = 700;

      createCylMm(group, 44.45, 44.45, postTop + footD - 100, mats.paintedGrey, {
        y: mm((postTop - (footD - 100)) / 2),
        name: 'chs_89_post',
        label: 'Ø88.9×5 CHS Support Post',
      }, 24);
      addH2300ADomeCapMm(group, 88.9, postTop, mats.paintedGrey, mats);
      createBoxMm(group, 40, 800 + footD - 100, 40, mats.darkSteel, {
        y: mm((800 - (footD - 100)) / 2),
        name: 'solid_internal_bar',
        label: '40×40 Solid Square Steel Bar',
      });
      // 4× 6mm gusset plates on 200×200×6 base plate (H 2270B Plan E-E)
      for (let k = 0; k < 4; k++) {
        const g = new THREE.Group();
        g.rotation.y = (k * Math.PI) / 2;
        createBoxMm(g, 50, 50, 6, mats.galvanizedSteel, {
          x: mm(68),
          y: mm(-footD + 128),
          isFooting: true,
          name: 'base_gusset',
          label: '6 thk. Base Plate Gusset (Plan E-E)',
        });
        group.add(g);
      }

      // Sign 1: 600mm triangular Give Way facing +Z; Sign 2: Ø600 Speed 50 facing +X (perpendicular!)
      const gwTex = createTrafficSignTexture('give_way');
      const spTex = createTrafficSignTexture('speed50');
      const gwMat = new THREE.MeshStandardMaterial({ map: gwTex, roughness: 0.25, metalness: 0.05 });
      const spMat = new THREE.MeshStandardMaterial({ map: spTex, roughness: 0.25, metalness: 0.05 });

      const sy1 = postTop - 350;
      const sy2 = postTop - 520;
      if (isOff) {
        // Upper Ø42.4×4 CHS arms along -X (600mm inverted Give Way triangle facing +Z)
        // Positioned at +170 (w=496mm) and -50 (w=242mm) so arms, saddle clamps & bolts stay inside triangle edges
        for (const [ay, armLen] of [[sy1 + 170, 580], [sy1 - 50, 440]]) {
          addPostClampBracketMm(group, 88.9, ay, mats, {
            bandHMm: 42,
            bandThkMm: 4,
            ry: -Math.PI / 2,
            collarMat: mats.paintedGrey,
            namePrefix: 'arm1_post_clamp',
          });
          createCylMm(group, 21.2, 21.2, armLen, mats.paintedGrey, {
            x: mm(-armLen / 2),
            y: mm(ay),
            rz: Math.PI / 2,
            name: 'chs_42_arm',
            label: 'Ø42.4×4 CHS Off-Centered Sign Arm',
          }, 18);
          createDomeCapMm(group, 25, 21.2, mats.paintedGrey, {
            x: mm(-armLen),
            y: mm(ay),
            rz: Math.PI / 2,
            label: '50 Dia. Dome Cap',
          });
          addArmSignClampMm(group, -345, ay, 0, 42.4, mats, { label: 'Ø42.4 Arm Sign Clamp & M8 Bolts' });
        }
        // Lower Ø42.4×4 CHS arm along +Z (600mm Ø sign facing +X) + Ø88.9 clamp collars & M10 S.S. bolts
        for (const ay of [sy2 + 210, sy2 - 210]) {
          addPostClampBracketMm(group, 88.9, ay, mats, {
            bandHMm: 42,
            bandThkMm: 4,
            ry: 0,
            collarMat: mats.paintedGrey,
            namePrefix: 'arm2_post_clamp',
          });
          createCylMm(group, 21.2, 21.2, 640, mats.paintedGrey, {
            y: mm(ay),
            z: mm(320),
            rx: Math.PI / 2,
            name: 'chs_42_arm',
            label: 'Ø42.4×4 CHS Off-Centered Sign Arm',
          }, 18);
          createDomeCapMm(group, 25, 21.2, mats.paintedGrey, {
            y: mm(ay),
            z: mm(640),
            rx: Math.PI / 2,
            label: '50 Dia. Dome Cap',
          });
          addArmSignClampMm(group, 0, ay, 345, 42.4, mats, { ry: Math.PI / 2, label: 'Ø42.4 Arm Sign Clamp & M8 Bolts' });
        }
      } else {
        // Centre-mounted (H 2268B): Ø88.9 split-clamp collars + M10 S.S. bolts + channels outside collar for both signs
        for (const cy of [sy1 + 110, sy1 - 110]) {
          addPostClampBracketMm(group, 88.9, cy, mats, {
            bandHMm: 40,
            bandThkMm: 4,
            channelLenMm: cy > sy1 ? 340 : 130, // fit inside Give Way inverted triangle (427mm @ +110, 173mm @ -110)
            channelZOffMm: 56,
            namePrefix: 'perp1_clamp',
          });
        }
        for (const cy of [sy2 - 620 + 110, sy2 - 620 - 110]) {
          addPostClampBracketMm(group, 88.9, cy, mats, {
            bandHMm: 40,
            bandThkMm: 4,
            ry: Math.PI / 2,
            channelLenMm: 280,
            channelZOffMm: 54.5,
            namePrefix: 'perp2_clamp',
          });
        }
      }

      // Sign 1 (Give Way triangle facing +Z — official TS 102 SVG aspect 600×534 mm)
      const triShape = new THREE.Shape();
      triShape.moveTo(0, -mm(248));
      triShape.lineTo(mm(282), mm(248));
      triShape.lineTo(-mm(282), mm(248));
      triShape.closePath();
      const s1x = isOff ? mm(-345) : 0;
      addMesh(group, new THREE.ExtrudeGeometry(triShape, { depth: mm(3), bevelEnabled: false }), mats.paintedGrey, {
        x: s1x,
        y: mm(sy1),
        z: mm(isOff ? 25 : 64),
        name: 'sign_perp_1_back',
        label: '600mm Give Way Sign Plate',
      });
      addMesh(group, new THREE.PlaneGeometry(mm(600), mm(534)), new THREE.MeshStandardMaterial({ map: gwTex, transparent: true, alphaTest: 0.15, roughness: 0.25 }), {
        x: s1x,
        y: mm(sy1),
        z: mm(isOff ? 29.5 : 68.5),
        name: 'sign_perp_1_face',
        label: 'Give Way Sign Face (TS 102)',
      });

      // Sign 2 (Ø600 Speed 50 facing +X)
      const s2z = isOff ? mm(345) : 0;
      createCylMm(group, 300, 300, 3, mats.paintedGrey, {
        x: mm(isOff ? 25 : 64),
        y: mm(sy2 - (isOff ? 0 : 620)),
        z: s2z,
        rz: Math.PI / 2,
        name: 'sign_perp_2_back',
        label: 'Ø600×3 Aluminium Sign Plate',
      }, 32);
      addMesh(group, new THREE.CircleGeometry(mm(299), 32), spMat, {
        x: mm(isOff ? 27.5 : 66.5),
        y: mm(sy2 - (isOff ? 0 : 620)),
        z: s2z,
        ry: Math.PI / 2,
        name: 'sign_perp_2_face',
        label: 'Speed Limit 50 Sign Face',
      });

      createConcreteFootingMm(group, footW, footW, footD, { w: 200, h: 6, d: 200, yOffsetFromBottom: 100 }, mats);
      return {
        group,
        dimensionsMm: { length: 1300, width: 1300, height: postTop + 15 },
        summary: `${isOff ? 'H 2269B/2270B Off-Centered' : 'H 2268B Centre'} · Perpendicular signs · Ø88.9×5 CHS`,
      };
    },
  },

  {
    id: 'h2231',
    drawingNo: 'H 2231',
    title: 'Street Name Plate Mounted on Lighting Column',
    category: 'Traffic Signs & Street Name Plates',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2231.pdf',
    description: 'Typical mounting bracket assembly (H 2231) clamping double street name plates to an existing public lighting column (RAL 9007 silver grey) using twin 40×6 galvanized mild steel collars, 3×40 rubber pads, and M10 A2-70 stainless steel bolts.',
    specs: {
      steel: '40×6 GMS Collar & Brackets (Grade 43, HDG) + M10 A2-70 S.S. Bolts',
      concrete: 'Existing public lighting column (reference stub only)',
      finish: 'Silver Grey RAL 9007 Column + Aluminium Channels (H 2211C)',
      notes: 'Min headroom 2300mm (footway) / 2500mm (cycle track); max 0.4 m² parallel area.',
    },
    params: [
      { key: 'clearanceH', label: 'Min Headroom Below Plate', type: 'select', options: [{ value: 2300, label: '2300 mm (Footway)' }, { value: 2500, label: '2500 mm (Cycle Track)' }], default: 2300 },
      { key: 'colDia', label: 'Column Diameter (Ref.)', type: 'range', min: 114, max: 180, step: 6, default: 140, unit: 'mm' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const clearH = Number(params.clearanceH);
      const colDia = Number(params.colDia);
      const colR = colDia / 2;
      const plateY = clearH + 162;
      const colMat = new THREE.MeshStandardMaterial({
        color: 0x8f9396,
        metalness: 0.45,
        roughness: 0.42,
        userData: { materialLabel: 'Lighting Column (Silver Grey RAL 9007)' },
      });

      // Reference lighting column segment (y = 0..3200mm)
      createCylMm(group, colR, colR + 8, 3200, colMat, {
        y: mm(1600),
        name: 'lighting_column_ref',
        label: `Existing Public Lighting Column (~Ø${colDia}, Ref.)`,
      }, 28);

      // Twin 40×6 GMS clamping collars + 3×40 rubber liner pads + 40×6 bracket flanges
      for (const cy of [plateY - 81, plateY + 81]) {
        createCylMm(group, colR + 3, colR + 3, 40, mats.paintedBlack, {
          y: mm(cy),
          name: 'rubber_pad',
          label: '3×40 Rubber Cushion Pad',
        }, 28);
        createCylMm(group, colR + 9, colR + 9, 40, mats.galvanizedSteel, {
          y: mm(cy),
          name: 'gms_collar',
          label: '40×6 Galvanized Mild Steel Collar',
        }, 28);
        for (const s of [-1, 1]) {
          // Spacer saddle bridging curved gms_collar (colR+9) flush into mounting flange
          createBoxMm(group, 54, 40, 8, mats.galvanizedSteel, {
            y: mm(cy),
            z: mm(s * (colR + 10)),
            name: 'flange_spacer',
            label: '40×6 GMS Flange Spacer',
          });
          createBoxMm(group, 150, 40, 6, mats.galvanizedSteel, {
            y: mm(cy),
            z: mm(s * (colR + 16)),
            name: 'mounting_flange',
            label: '40×6 GMS Sign Mounting Flange (M10 S.S. Bolts)',
          });
          // Twin M10 A2-70 S.S. bolts fastening each mounting flange to the name plate (clear of front face)
          for (const fx of [-55, 55]) {
            createCylMm(group, 6.5, 6.5, 11, mats.stainlessSteel, {
              x: mm(fx),
              y: mm(cy),
              z: mm(s * (colR + 15.5)),
              rx: Math.PI / 2,
              name: 'flange_m10_bolt',
              label: 'M10 A2-70 S.S. Bolt & Nut (H 2231)',
            }, 6);
          }
          // Twin side collar pinch ears welded to GMS collar + M10 S.S. tightening bolt & nut
          for (const ez of [-1, 1]) {
            createBoxMm(group, 28, 40, 6, mats.galvanizedSteel, {
              x: mm(s * (colR + 19)),
              y: mm(cy),
              z: mm(ez * 7),
              name: 'collar_pinch_ear',
              label: '40×6 GMS Collar Pinch Ear (H 2231)',
            });
          }
          createCylMm(group, 5, 5, 34, mats.stainlessSteel, {
            x: mm(s * (colR + 21)),
            y: mm(cy),
            rx: Math.PI / 2,
            name: 'collar_m10_bolt',
            label: 'M10 A2-70 S.S. Collar Clamp Bolt (H 2231)',
          }, 6);
          for (const bz of [-1, 1]) {
            createCylMm(group, 9, 9, 7, mats.stainlessSteel, {
              x: mm(s * (colR + 21)),
              y: mm(cy),
              z: mm(bz * 13.5),
              rx: Math.PI / 2,
              name: bz === 1 ? 'collar_bolt_head' : 'collar_hex_nut',
              label: bz === 1 ? 'M10 S.S. Bolt Head' : 'M10 S.S. Hex Nut',
            }, 6);
          }
        }
      }

      // Double H 2208 street name plates clamped symmetrically
      const tex = createStreetNamePlateTexture({
        enName: 'Des Voeux Road West',
        zhName: '德輔道西',
        leftNums: '363',
        rightNums: '351C ◆ 345',
        arrowMode: 'double',
        lengthMm: 1200,
      });
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.1 });
      const shape = createRoundedRectShapeMm(1200, 324, 25);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(3), bevelEnabled: false });
      for (const s of [-1, 1]) {
        addMesh(group, geo, mats.stainlessSteel, {
          y: mm(plateY),
          z: mm(s * (colR + 19)),
          ry: s === -1 ? Math.PI : 0,
          name: 'street_name_plate',
          label: 'Double Street Name Plate (1200×324)',
        });
        const face = new THREE.ShapeGeometry(shape);
        const pos = face.attributes.position;
        const uvs = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uvs[i * 2] = (pos.getX(i) + mm(600)) / mm(1200);
          uvs[i * 2 + 1] = (pos.getY(i) + mm(162)) / mm(324);
        }
        face.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        addMesh(group, face, faceMat, {
          y: mm(plateY),
          z: mm(s * (colR + 22.5)),
          ry: s === -1 ? Math.PI : 0,
          name: 'street_name_plate_face',
          label: 'Street Name Plate Face',
        });
      }

      return {
        group,
        dimensionsMm: { length: 1200, width: colDia + 50, height: 3200 },
        summary: `H 2231 Column Clamp · Ø${colDia} col · Headroom ${clearH}mm`,
      };
    },
  },
];
