import * as THREE from 'three';
import {
  mm,
  addMesh,
  createBoxMm,
  createCylMm,
  createDomeCapMm,
  createConcreteFootingMm,
  createCatenaryRopeMm,
  createVisibilityBandMm,
  getFinishMat,
} from '../geometryHelpers.js';
import { createKeepLeftSignTexture } from '../materials.js';

/**
 * Shared builder for HyD Drawing H 2189/1 Type 1 and Type 2 Frangible Bollards.
 * Both types share a continuous white Paint System D 50 I.D.×4.5 mm (Ø59 OD)
 * inverted U-shape GMS tube seated in Detail 'A' cast iron frangible sockets.
 */
function buildH2189FrangibleBollard(params, mats) {
  const group = new THREE.Group();
  const bollardType = params.bollardType || 'type1';
  const bodyMat = mats.whiteBand; // Note 8: Paint System D White
  const signDir = params.signDirection || 'left';
  const signTex = createKeepLeftSignTexture(signDir);
  const signFaceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.25,
    metalness: 0.08,
    userData: { materialLabel: 'TS109 Aluminium Plate · Retro-Reflective Class Ref. 1' },
  });

  const tubeOuterR50 = 29.5; // 50 I.D. × 4.5 mm thk -> Ø59 mm OD
  const tubeOuterR25 = 15.5; // 25 I.D. × 3 mm thk -> Ø31 mm OD

  const addDetailASocket = (xMm, tag) => {
    createCylMm(group, tubeOuterR50, tubeOuterR50, 400, mats.galvanizedSteel, {
      x: mm(xMm),
      y: mm(-275),
      isFooting: true,
      name: `frangible-socket-50id-${tag}`,
      label: '50 I.D. × 4.5 mm Foundation Sleeve (Detail A)',
      dimsMm: 'Ø59 OD × 400 mm buried socket',
      materialName: 'Hot-Dip Galvanized Mild Steel (H 2189/1)',
    }, 18);

    createCylMm(group, 22.5, 22.5, 740, mats.rebarSteel, {
      x: mm(xMm),
      y: mm(-35),
      isFooting: true,
      name: `frangible-ci-rod-${tag}`,
      label: 'Detail A Cast Iron Frangible Rod',
      dimsMm: 'Ø45 × 740 mm Cast Iron Shear Rod (330 mm in upper tube)',
      materialName: 'Cast Iron Frangible Shear Rod (H 2189/1 Detail A)',
    }, 18);

    createBoxMm(group, 250, 72, 250, mats.darkSteel, {
      x: mm(xMm),
      y: mm(-39),
      isFooting: true,
      name: `bituminous-recess-${tag}`,
      label: '250×250×75 mm Bituminous Recess (Detail A)',
      dimsMm: '250 × 250 × 75 mm with 50×5 mm chamfer',
      materialName: 'Bituminous Material Infill (H 2189/1 Detail A)',
    });
  };

  const addTS109SignAssembly = ({ xMm, yMm, mountTubeLenMm = 0, verticalBolts = false, facingMode = 'both', tag }) => {
    if (mountTubeLenMm > 0) {
      createCylMm(group, tubeOuterR25, tubeOuterR25, mountTubeLenMm, bodyMat, {
        x: mm(xMm),
        y: mm(yMm),
        rz: verticalBolts ? 0 : Math.PI / 2,
        name: `ts109-mount-tube-${tag}`,
        label: 'Detail B 25 I.D. × 3 mm Sign Mounting Tube',
        dimsMm: `Ø31 OD (25 I.D. × 3) × ${Math.round(mountTubeLenMm)} mm (6 mm fillet weld)`,
        materialName: 'Hot-Dip Galvanized & Paint System D White (H 2189/1)',
      }, 16);
    }

    const sides = facingMode === 'front' ? [1] : facingMode === 'back' ? [-1] : [1, -1];
    for (const side of sides) {
      const discGeo = new THREE.CylinderGeometry(mm(130), mm(130), mm(3), 36);
      discGeo.rotateX(Math.PI / 2);
      addMesh(group, discGeo, mats.galvanizedSteel, {
        x: mm(xMm),
        y: mm(yMm),
        z: mm(side * 17),
        name: `ts109-plate-${tag}-${side > 0 ? 'f' : 'r'}`,
        label: 'Ø260 mm TS109 Sign Plate (Aluminium)',
        dimsMm: 'Ø260 × 3 mm Aluminium Plate (CT174/51-1)',
        materialName: 'BS EN 485 Aluminium Plate (H 2189/1 Note 7)',
      });

      const faceGeo = new THREE.CircleGeometry(mm(126), 36);
      addMesh(group, faceGeo, signFaceMat, {
        x: mm(xMm),
        y: mm(yMm),
        z: mm(side * 19.0),
        ry: side < 0 ? Math.PI : 0,
        name: `ts109-face-${tag}-${side > 0 ? 'f' : 'r'}`,
        label: `Keep ${signDir === 'left' ? 'Left' : 'Right'} Sign Face (TS109 · ${side > 0 ? 'Front' : 'Back'})`,
        dimsMm: 'Ø260 mm (Detail B)',
        materialName: 'BS EN 12899 Retro-Reflective Sheeting',
      });
    }

    const boltLen = facingMode === 'both' ? 44 : 40;
    const boltZ = facingMode === 'both' ? 0 : sides[0] * 2;
    for (const offset of [-80, +80]) {
      createCylMm(group, 6, 6, boltLen, mats.galvanizedSteel, {
        x: mm(xMm + (verticalBolts ? 0 : offset)),
        y: mm(yMm + (verticalBolts ? offset : 0)),
        z: mm(boltZ),
        rx: Math.PI / 2,
        name: `ts109-bolt-${tag}`,
        label: 'M10 Grade 4.6 Bolt, Nut & Washer (Detail B)',
        dimsMm: `10 mm dia. × ${boltLen} mm @ 160 mm c/c`,
        materialName: 'Grade 4.6 Hot-Dip Galvanized Steel (H 2189/1 Note 5)',
      }, 10);
    }
  };

  const sampleArcVecs = (cx, cy, r, a0, a1, steps = 14) => {
    const arr = [];
    for (let s = 0; s <= steps; s++) {
      const a = a0 + ((a1 - a0) * s) / steps;
      arr.push(new THREE.Vector3(mm(cx + r * Math.cos(a)), mm(cy + r * Math.sin(a)), 0));
    }
    return arr;
  };

  if (bollardType === 'type1') {
    const count = Number(params.count) || 3;
    const spacing = 650;
    const totalSpan = (count - 1) * spacing;
    const startX = -totalSpan / 2;

    // Continuous 50 I.D.×4.5 (Ø59 OD) U-shape tube: inner R = 130 (sign) + 20 gap = 150 mm -> uRadius = 179.5 mm
    const uRadius = 130 + 20 + tubeOuterR50; // 179.5 mm
    const legBotY = -65;
    const signCenterY = 800 - tubeOuterR50 - uRadius; // 591 mm -> outer crown reaches exact 800 mm

    createConcreteFootingMm(group, totalSpan + uRadius * 2 + 260, 400, 500, null, mats, {
      concreteGrade: 'Grade 20/20 Concrete Footing (400 wide × 500 deep)',
    });

    for (let i = 0; i < count; i++) {
      const cx = startX + i * spacing;
      addDetailASocket(cx - uRadius, `t1-${i}-L`);
      addDetailASocket(cx + uRadius, `t1-${i}-R`);

      // One continuous 50 I.D.×4.5 mm inverted U-shape tube (both upright legs + arch top are the same tube)
      const uPath = new THREE.CurvePath();
      uPath.add(
        new THREE.LineCurve3(
          new THREE.Vector3(mm(cx - uRadius), mm(legBotY), 0),
          new THREE.Vector3(mm(cx - uRadius), mm(signCenterY), 0)
        )
      );
      uPath.add(new THREE.CatmullRomCurve3(sampleArcVecs(cx, signCenterY, uRadius, Math.PI, 0, 24), false, 'centripetal', 0.05));
      uPath.add(
        new THREE.LineCurve3(
          new THREE.Vector3(mm(cx + uRadius), mm(signCenterY), 0),
          new THREE.Vector3(mm(cx + uRadius), mm(legBotY), 0)
        )
      );
      const uGeo = new THREE.TubeGeometry(uPath, 72, mm(tubeOuterR50), 18, false);
      addMesh(group, uGeo, bodyMat, {
        name: `type1-u-bollard-50id-${i}`,
        label: '50 I.D. × 4.5 mm U-Shape GMS Bollard',
        dimsMm: 'Ø59 OD (50 I.D. × 4.5) · 359 mm c/c · 20 mm gap around Ø260 sign · 800 mm H',
        materialName: 'Hot-Dip Galvanized & Paint System D White (H 2189/1)',
      });

      addTS109SignAssembly({
        xMm: cx,
        yMm: signCenterY,
        mountTubeLenMm: uRadius * 2,
        facingMode: 'both',
        tag: `t1-${i}`,
      });
    }

    return {
      group,
      dimensionsMm: { length: totalSpan + uRadius * 2 + 260, width: 400, height: 800 },
      summary: `${count} × Type 1 White Frangible 50 I.D. U-Bollard(s) @ 650 mm c/c · 20 mm sign gap · 800 mm H`,
    };
  }

  // Type 2 Frangible Bollard: wider continuous 50 I.D.×4.5 mm U-shape (900–2500 mm) with 125R top bends
  const span = Number(params.spanWidth) || 1200;
  const halfSpan = span / 2;
  const legBotY = -65;
  const rTopCorner = 125;
  const yTopCl = 800 - tubeOuterR50; // 770.5 mm -> top face hits exact 800 mm
  const yArcStart = yTopCl - rTopCorner; // 645.5 mm

  for (const [idx, px] of [-halfSpan, +halfSpan].entries()) {
    addDetailASocket(px, `t2-${idx}`);
    createConcreteFootingMm(group, 300, 300, 500, null, mats, {
      x: mm(px),
      concreteGrade: 'Grade 20/20 Concrete Footing (300×300×500 mm)',
    });
  }

  const t2Path = new THREE.CurvePath();
  t2Path.add(
    new THREE.LineCurve3(
      new THREE.Vector3(mm(-halfSpan), mm(legBotY), 0),
      new THREE.Vector3(mm(-halfSpan), mm(yArcStart), 0)
    )
  );
  t2Path.add(
    new THREE.CatmullRomCurve3(
      sampleArcVecs(-halfSpan + rTopCorner, yArcStart, rTopCorner, Math.PI, Math.PI / 2, 12),
      false,
      'centripetal',
      0.05
    )
  );
  t2Path.add(
    new THREE.LineCurve3(
      new THREE.Vector3(mm(-halfSpan + rTopCorner), mm(yTopCl), 0),
      new THREE.Vector3(mm(halfSpan - rTopCorner), mm(yTopCl), 0)
    )
  );
  t2Path.add(
    new THREE.CatmullRomCurve3(
      sampleArcVecs(halfSpan - rTopCorner, yArcStart, rTopCorner, Math.PI / 2, 0, 12),
      false,
      'centripetal',
      0.05
    )
  );
  t2Path.add(
    new THREE.LineCurve3(
      new THREE.Vector3(mm(halfSpan), mm(yArcStart), 0),
      new THREE.Vector3(mm(halfSpan), mm(legBotY), 0)
    )
  );
  const t2Geo = new THREE.TubeGeometry(t2Path, 84, mm(tubeOuterR50), 18, false);
  addMesh(group, t2Geo, bodyMat, {
    name: 'type2-u-bollard-50id',
    label: 'Type 2 50 I.D. × 4.5 mm Wide U-Shape Bollard',
    dimsMm: `Ø59 OD (50 I.D. × 4.5) · ${span} mm c/c · 125R top bends · 800 mm H`,
    materialName: 'Hot-Dip Galvanized & Paint System D White (H 2189/1)',
  });

  // Lower horizontal 25 I.D.×3 mm cross-rail at y = 400 mm connecting the two vertical 50 I.D. legs
  createCylMm(group, tubeOuterR25, tubeOuterR25, span, bodyMat, {
    x: 0,
    y: mm(400),
    rz: Math.PI / 2,
    name: 'type2-mid-rail-25id',
    label: '25 I.D. × 3 mm Horizontal Cross-Rail',
    dimsMm: `Ø31 OD (25 I.D. × 3) × ${span} mm @ 400 mm H`,
    materialName: 'Hot-Dip Galvanized & Paint System D White (H 2189/1)',
  }, 16);

  // Two opposing Ø260 mm TS109 signs mounted directly on vertical 25 I.D.×3 tubes (Note 7 vertical orientation)
  const signY = 585;
  for (const [tag, sx, dir] of [
    ['front', -halfSpan + 220, 'front'],
    ['back', halfSpan - 220, 'back'],
  ]) {
    createCylMm(group, tubeOuterR25, tubeOuterR25, yTopCl - 400, bodyMat, {
      x: mm(sx),
      y: mm((yTopCl + 400) / 2),
      name: `type2-sign-vertical-bar-${tag}`,
      label: 'Detail B 25 I.D. × 3 mm Vertical Sign Mounting Tube',
      dimsMm: `Ø31 OD (25 I.D. × 3) × ${Math.round(yTopCl - 400)} mm`,
      materialName: 'Hot-Dip Galvanized & Paint System D White (H 2189/1)',
    }, 14);
    addTS109SignAssembly({
      xMm: sx,
      yMm: signY,
      mountTubeLenMm: 0,
      verticalBolts: true,
      facingMode: dir,
      tag: `t2-${tag}`,
    });
  }

  return {
    group,
    dimensionsMm: { length: span + 300, width: 300, height: 800 },
    summary: `Type 2 White Frangible 50 I.D. U-Bollard (${span} mm c/c · Front & Back TS109 Signs · 800 mm H)`,
  };
}

/**
 * Shared builder for HyD Guidance Bollards with Synthetic Fibre Rope:
 * Type 1 (H 2307A: single Ø28 mm rope @ 620 mm), Type 2 (H 2308A: twin Ø24 mm ropes @ 620 & 345 mm),
 * and Type 3 (H 2309A: twin Ø24 mm ropes @ 620 & 410 mm), including Detail "X" lugs, D-shackles & cord ends.
 */
function buildSyntheticRopeBollardModel({ typeLabel, drawingNo, ropeDiaMm, ropeHeightsMm, sagMm }, params, mats) {
  const group = new THREE.Group();
  const bays = Number(params.bays);
  const spacing = Number(params.spacing);
  const totalSpan = bays * spacing;
  const startX = -totalSpan / 2;
  const postMat = getFinishMat(mats, params.bollardColor);
  const ropeMat = params.ropeColor === 'navy' ? mats.ropeNavy : mats.ropeYellow;

  const domeRise = 130 - Math.sqrt(130 * 130 - 50 * 50); // 10 mm -> top of dome hits 900 mm
  const cylTopY = 900 - domeRise; // 890 mm
  const footingTopOffset = 90; // Note 5: 60 mm paving + 30 mm sand
  const embedDepth = 200 + footingTopOffset; // 290 mm below G.L.
  const shaftLen = cylTopY + embedDepth; // 1180 mm

  for (let i = 0; i <= bays; i++) {
    const px = mm(startX + i * spacing);
    const unit = new THREE.Group();
    unit.position.set(px, 0, 0);

    createCylMm(unit, 50, 50, shaftLen, postMat, {
      y: mm((cylTopY - embedDepth) / 2),
      name: `rope-bollard-shaft-${i}`,
      label: `${typeLabel} GMS Bollard Shaft`,
      dimsMm: `Ø100 × 6 thk · ${Math.round(shaftLen)} mm (900 mm above G.L. w/ dome + 90 mm paving + 200 mm embedment)`,
    }, 24);
    createDomeCapMm(unit, 130, 50, postMat, { y: mm(cylTopY), label: '130R Dome Metal Cap' });
    createCylMm(unit, 56, 56, 10, postMat, {
      y: mm(824),
      label: '10mm GMS Flat Ring',
    }, 24);

    for (const cy of ropeHeightsMm) {
      createCylMm(unit, 56, 56, 40, postMat, {
        y: mm(cy),
        label: 'Curved GMS Rope Collar (Section A-A)',
        dimsMm: '40 × 5 thk Curved GMS Plate',
      }, 24);

      // Detail "X": S.S. M8 hex clamping bolts (front & back) + 5 thk lug bracket on active bay sides
      for (const sideZ of [-1, 1]) {
        createCylMm(unit, 5, 5, 18, mats.stainlessSteel, {
          x: 0,
          y: mm(cy),
          z: sideZ * mm(55),
          rx: Math.PI / 2,
          label: 'S.S. M8 Hex Bolt & Nut (Detail X)',
          dimsMm: 'M8 Stainless Steel Bolt & Lock Washer',
        }, 6);
      }

      const lugSides = [];
      if (i > 0) lugSides.push(-1);
      if (i < bays) lugSides.push(+1);
      for (const sx of lugSides) {
        // 5 thk x 30 mm welded GMS lug bracket + Ø5 D-ring shackle + 60 mm GMS cord-end sleeve
        createBoxMm(unit, 26, 30, 5, postMat, {
          x: sx * mm(63),
          y: mm(cy),
          name: `detail-x-lug-${i}-${cy}`,
          label: 'Detail X 5 thk GMS Bracket Lug',
          dimsMm: '30 × 26 × 5 mm welded lug (Ø15 hole)',
        });
        createCylMm(unit, 7, 7, 14, postMat, {
          x: sx * mm(77),
          y: mm(cy),
          rx: Math.PI / 2,
          label: 'Detail X Ø5 GMS D-Ring Shackle',
          dimsMm: 'Ø5 GMS Shackle w/ M5 Security Screw Pin',
        }, 12);
        createCylMm(unit, ropeDiaMm / 2 + 2.5, ropeDiaMm / 2 + 2.5, 56, postMat, {
          x: sx * mm(108),
          y: mm(cy - 6),
          rz: Math.PI / 2 - sx * 0.14,
          label: 'Detail X GMS Cord End Ferrule',
          dimsMm: `Ø${ropeDiaMm + 5} × 60 mm × 2 thk GMS sleeve w/ 2×M6 security screws`,
        }, 16);
      }
    }

    createConcreteFootingMm(unit, 300, 300, 300, { w: 150, h: 6, d: 150, yOffsetFromBottom: 100 }, mats, {
      topY: mm(-footingTopOffset),
      concreteGrade: 'Grade 20/20 Concrete Footing (Top at -90 mm for Paving)',
    });
    group.add(unit);
  }

  for (let b = 0; b < bays; b++) {
    const x1 = mm(startX + b * spacing + 132);
    const x2 = mm(startX + (b + 1) * spacing - 132);
    for (const cy of ropeHeightsMm) {
      createCatenaryRopeMm(group, x1, mm(cy - 9), 0, x2, mm(cy - 9), 0, sagMm, ropeDiaMm, ropeMat);
    }
  }

  const ropeCountLabel =
    ropeHeightsMm.length === 1
      ? 'Single'
      : ropeHeightsMm.length === 2
        ? 'Twin'
        : `${ropeHeightsMm.length} ×`;
  const ropeDesc = `${ropeCountLabel} Ø${ropeDiaMm}mm braided fibre rope${ropeHeightsMm.length > 1 ? 's' : ''}`;
  return {
    group,
    dimensionsMm: { length: totalSpan + 100, width: 112, height: 900 },
    summary: `${bays} span(s) @ ${spacing}mm · ${ropeDesc} · 900mm H (${drawingNo})`,
  };
}

export const BOLLARD_MODELS = [
  {
    id: 'h2179c',
    drawingNo: 'H 2179C',
    title: 'G.I. Bollard (Ø150 NB)',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2179c.pdf',
    description: 'Heavy-duty 150mm nominal bore (165.1mm OD) G.I. tubular bollard, 1000mm above footpath with 150R welded dome cap, black-white-black visibility bands, and 90mm paving allowance above footing (Note 6).',
    specs: {
      steel: '150 NB Medium Series G.I. Post (BS EN 10255)',
      concrete: 'Grade 30/20 (400×400×400mm footing lowered 90mm for paving/sand + 300×300×5 plate)',
      finish: 'Paint System I (Grey) + 2× 120mm Black/White/Black bands',
      notes: '1000mm total height to top of 150R dome cap; visibility bands 30mm black / 60mm white / 30mm black; footing top at -90mm per Note 6.',
    },
    params: [
      { key: 'count', label: 'Bollards in Row', type: 'range', min: 1, max: 5, step: 1, default: 3, unit: 'units' },
      { key: 'spacing', label: 'Center-to-Center Spacing', type: 'range', min: 900, max: 1800, step: 100, default: 1200, unit: 'mm' },
      { key: 'showBands', label: 'Visibility Bands (120mm)', type: 'toggle', default: true },
      { key: 'finish', label: 'Body Colour', type: 'select', options: [{ value: 'grey', label: 'Standard Grey (Paint Sys I)' }, { value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'yellow', label: 'Traffic Yellow' }], default: 'grey' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const count = Number(params.count);
      const spacing = Number(params.spacing);
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;
      const od = 165.1;
      const r = od / 2;
      const domeRise = 150 - Math.sqrt(150 * 150 - r * r); // ~24.75 mm so dome apex hits 1000 mm
      const cylTopY = 1000 - domeRise;
      const footingTopOffset = 90; // Note 6: 60 mm paving + 30 mm sand course
      const embedDepth = 300 + footingTopOffset; // 390 mm below FFL
      const shaftLen = cylTopY + embedDepth;

      for (let i = 0; i < count; i++) {
        const bx = mm(startX + i * spacing);
        const unit = new THREE.Group();
        unit.position.set(bx, 0, 0);

        createCylMm(unit, r, r, shaftLen, mat, {
          y: mm((cylTopY - embedDepth) / 2),
          name: 'gi_bollard_shaft',
          label: '150 NB G.I. Bollard Shaft',
          dimsMm: `Ø165.1 × ${Math.round(shaftLen)} mm (1000 mm above FFL + 90 mm paving + 300 mm embedment)`,
        }, 32);
        createDomeCapMm(unit, 150, r, mat, { y: mm(cylTopY), label: '150R Welded Dome Cap' });

        if (params.showBands) {
          createVisibilityBandMm(unit, r + 0.8, 120, mm(cylTopY - 60), mats, true);
          createVisibilityBandMm(unit, r + 0.8, 120, mm(60), mats, true);
        }

        createConcreteFootingMm(unit, 400, 400, 400, { w: 300, h: 5, d: 300, yOffsetFromBottom: 100 }, mats, {
          topY: mm(-footingTopOffset),
          concreteGrade: 'Grade 30/20 Concrete Footing (Top at -90 mm for Paving)',
        });
        group.add(unit);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + od, width: od, height: 1000 },
        summary: `${count} × Ø165.1mm G.I. bollard(s) @ ${spacing}mm c/c · 1000mm H · 150R dome cap`,
      };
    },
  },

  {
    id: 'h2247',
    drawingNo: 'H 2247',
    title: 'Short Precast Concrete Bollard',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2247.pdf',
    description: 'Low-profile precast Grade 20/20 concrete bollard (450mm total height above ground including R200 dome top, 300mm or 250mm diameter) with smooth granolithic finish and 300mm below-ground embedment.',
    specs: {
      steel: '4T10 vertical rebars + 8mm dia. helical binding',
      concrete: 'Grade 20/20 Precast + 500×500×300mm footing lowered 100mm below G.L.',
      finish: 'Coloured smooth granolithic finishing + optional 100mm visibility band',
      notes: '450mm total height above G.L. to R200 dome apex; 300mm total embedment below G.L. (100mm paving zone + 200mm in footing).',
    },
    params: [
      { key: 'diameter', label: 'Bollard Diameter', type: 'select', options: [{ value: 300, label: '300 mm (Standard)' }, { value: 250, label: '250 mm (Optional Note 6)' }], default: 300 },
      { key: 'count', label: 'Bollards in Row', type: 'range', min: 1, max: 5, step: 1, default: 3, unit: 'units' },
      { key: 'spacing', label: 'Spacing', type: 'range', min: 800, max: 1600, step: 100, default: 1100, unit: 'mm' },
      { key: 'showBand', label: '100mm Visibility Band', type: 'toggle', default: true },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const dia = Number(params.diameter);
      const r = dia / 2;
      const count = Number(params.count);
      const spacing = Number(params.spacing);
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;
      const domeRise = 200 - Math.sqrt(200 * 200 - r * r); // ~67.7 mm (Ø300) / ~43.9 mm (Ø250)
      const cylTopY = 450 - domeRise; // Dome top hits exact 450 mm above G.L.
      const embedDepth = 300; // 100 mm paving allowance + 200 mm inside concrete footing
      const shaftLen = cylTopY + embedDepth;

      for (let i = 0; i < count; i++) {
        const unit = new THREE.Group();
        unit.position.set(mm(startX + i * spacing), 0, 0);

        createCylMm(unit, r, r, shaftLen, mats.concreteExposed, {
          y: mm((cylTopY - embedDepth) / 2),
          label: 'Precast Concrete Bollard Shaft',
          dimsMm: `Ø${dia} × ${Math.round(shaftLen)} mm (450 mm above G.L. w/ dome + 300 mm below G.L.)`,
          materialName: 'Grade 20/20 Precast Concrete · Granolithic Finish (4T10 + 8mm Helix)',
        }, 32);
        createDomeCapMm(unit, 200, r, mats.concreteExposed, {
          y: mm(cylTopY),
          label: 'R200 Dome-Shape Top',
          materialName: 'Grade 20/20 Precast Concrete · Smooth Granolithic',
        });

        if (params.showBand) {
          createCylMm(unit, r + 1, r + 1, 100, mats.whiteBand, {
            y: mm(cylTopY - 50),
            label: '100mm Visibility Band',
          }, 32);
        }

        createConcreteFootingMm(unit, 500, 500, 300, null, mats, {
          topY: mm(-100),
          concreteGrade: 'Grade 20/20 Concrete Footing (Top at -100 mm below G.L.)',
        });
        group.add(unit);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + dia, width: dia, height: 450 },
        summary: `${count} × Ø${dia}mm precast bollard(s) · 450mm H · R200 dome top`,
      };
    },
  },

  {
    id: 'h2307a',
    drawingNo: 'H 2307A',
    title: 'Type 1 Bollard with Synthetic Fibre Rope',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2307a.pdf',
    description: '900mm GMS guidance bollard (Ø100mm, 130R dome cap) linked by a single Ø28mm 12-strand braided synthetic fibre rope at 620mm with Detail X D-ring shackles and GMS cord ends.',
    specs: {
      steel: 'Grade S275 (Ø100×6mm GMS Bollard, 150×150×6 Base Plate)',
      concrete: 'Grade 20/20 (300×300×300mm footing lowered 90mm for paving & sand course)',
      finish: 'Paint finish + Ø28mm 12-strand braided polyamide rope (ASTM D3801 V-0)',
      notes: '900mm total height to 130R dome apex; 1500mm bay spacing; Detail X 60mm GMS cord ends & D-ring shackle @ 620mm.',
    },
    params: [
      { key: 'bays', label: 'Rope Spans', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'spans' },
      { key: 'spacing', label: 'Bollard Spacing', type: 'range', min: 1200, max: 1800, step: 100, default: 1500, unit: 'mm' },
      { key: 'ropeColor', label: 'Synthetic Rope Colour', type: 'select', options: [{ value: 'yellow', label: 'Safety Yellow / Gold' }, { value: 'navy', label: 'Marine Navy' }], default: 'yellow' },
      { key: 'bollardColor', label: 'Bollard Paint', type: 'select', options: [{ value: 'black', label: 'Black (RAL 9017)' }, { value: 'grey', label: 'Grey (BS 18B19)' }, { value: 'galv', label: 'Galvanized' }], default: 'black' },
    ],
    build(params, mats) {
      return buildSyntheticRopeBollardModel(
        { typeLabel: 'Type 1', drawingNo: 'H 2307A', ropeDiaMm: 28, ropeHeightsMm: [620], sagMm: 85 },
        params,
        mats
      );
    },
  },

  {
    id: 'h2308a',
    drawingNo: 'H 2308A',
    title: 'Type 2 Bollard with Synthetic Fibre Rope',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2308a.pdf',
    description: '900mm GMS guidance bollard (Ø100mm, 130R dome cap) linked by twin Ø24mm 12-strand braided synthetic fibre ropes at 620mm and 345mm (275/275mm sag heights), with footing lowered 90mm.',
    specs: {
      steel: 'Grade S275 (Ø100×6mm GMS Bollard, 150×150×6 Base Plate)',
      concrete: 'Grade 20/20 (300×300×300mm footing lowered 90mm for paving & sand course)',
      finish: 'Paint finish + twin Ø24mm 12-strand braided polyamide ropes (ASTM D3801 V-0)',
      notes: '900mm total height to 130R dome apex; 1500mm bay spacing; ropes mounted @ 620mm and 345mm with Detail X D-shackles.',
    },
    params: [
      { key: 'bays', label: 'Rope Spans', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'spans' },
      { key: 'spacing', label: 'Bollard Spacing', type: 'range', min: 1200, max: 1800, step: 100, default: 1500, unit: 'mm' },
      { key: 'ropeColor', label: 'Synthetic Rope Colour', type: 'select', options: [{ value: 'yellow', label: 'Safety Yellow / Gold' }, { value: 'navy', label: 'Marine Navy' }], default: 'yellow' },
      { key: 'bollardColor', label: 'Bollard Paint', type: 'select', options: [{ value: 'black', label: 'Black (RAL 9017)' }, { value: 'grey', label: 'Grey (BS 18B19)' }, { value: 'galv', label: 'Galvanized' }], default: 'black' },
    ],
    build(params, mats) {
      return buildSyntheticRopeBollardModel(
        { typeLabel: 'Type 2', drawingNo: 'H 2308A', ropeDiaMm: 24, ropeHeightsMm: [620, 345], sagMm: 70 },
        params,
        mats
      );
    },
  },

  {
    id: 'h2309a',
    drawingNo: 'H 2309A',
    title: 'Type 3 Bollard with Synthetic Fibre Rope',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2309a.pdf',
    description: '900mm GMS guidance bollard (Ø100mm, 130R dome cap) linked by 3 × Ø24mm 12-strand braided synthetic fibre ropes spaced 210mm apart (mounted at 724mm, 514mm, and 304mm—100mm below the flat ring, sagging to 620/410/200mm), with footing lowered 90mm.',
    specs: {
      steel: 'Grade S275 (Ø100×6mm GMS Bollard, 150×150×6 Base Plate)',
      concrete: 'Grade 20/20 (300×300×300mm footing lowered 90mm for paving & sand course)',
      finish: 'Paint finish + 3 × Ø24mm 12-strand braided polyamide ropes (ASTM D3801 V-0)',
      notes: '900mm total height to 130R dome apex; 3 ropes @ 210mm vertical pitch starting 100mm below flat ring (724 / 514 / 304 mm); footing lowered 90mm per Note 5.',
    },
    params: [
      { key: 'bays', label: 'Rope Spans', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'spans' },
      { key: 'spacing', label: 'Bollard Spacing', type: 'range', min: 1200, max: 1800, step: 100, default: 1500, unit: 'mm' },
      { key: 'ropeColor', label: 'Synthetic Rope Colour', type: 'select', options: [{ value: 'yellow', label: 'Safety Yellow / Gold' }, { value: 'navy', label: 'Marine Navy' }], default: 'yellow' },
      { key: 'bollardColor', label: 'Bollard Paint', type: 'select', options: [{ value: 'black', label: 'Black (RAL 9017)' }, { value: 'grey', label: 'Grey (BS 18B19)' }, { value: 'galv', label: 'Galvanized' }], default: 'black' },
    ],
    build(params, mats) {
      return buildSyntheticRopeBollardModel(
        { typeLabel: 'Type 3', drawingNo: 'H 2309A', ropeDiaMm: 24, ropeHeightsMm: [724, 514, 304], sagMm: 100 },
        params,
        mats
      );
    },
  },

  {
    id: 'h2312',
    drawingNo: 'H 2312 / H 2313',
    title: 'Non-Illuminated Retro-Reflective Traffic Bollard',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2312.pdf',
    description: 'Flexible one-piece moulded traffic island bollard covering H 2312 NRTB (former HLDSDGE06-CL0047A/48, rounded paddle silhouette) and H 2313 O-NRTB (former CL0058/59, convex hexagonal 6-panel 360° body), mounted on a rectangular Grade 20/20 concrete plinth with 4 × 160×160×120 mm pads.',
    specs: {
      steel: '4 × M10 S.S. Rag Bolts & Nuts (BS 6105 Grade A4, Property Class 80) · 230×280 mm spacing',
      concrete: 'Grade 20/20 rectangular plinth (350×400×255 mm, 75 mm proud, 180 mm buried) + 4 × 160×160×120 mm pads + cement grout',
      finish: 'BS EN 12899-1 Class R3B-UK Fluorescent Yellow (front/rear ≥150,000 mm²; side ≥20,000 mm² NRTB / ≥40,000 mm² O-NRTB)',
      notes: 'H 2314: Min. 900 mm H above ground; top of Ø300 mm roundel (700 cm²) ≤70 mm below top extremity; black or grey body (ref. TMP Evo-MAX 450×200×925 mm / Evo-N 370×90×925 mm).',
    },
    params: [
      {
        key: 'bollardType',
        label: 'Bollard Type (HyD / Lighting Div.)',
        type: 'select',
        options: [
          { value: 'nrtb', label: 'H 2312 — NRTB Paddle (CL0047A / CL0048)' },
          { value: 'onrtb', label: 'H 2313 — O-NRTB Hexagonal 360° (CL0058 / CL0059)' },
        ],
        default: 'nrtb',
      },
      {
        key: 'direction',
        label: 'Keep Sign Direction',
        type: 'select',
        options: [
          { value: 'left', label: 'Keep Left (靠左駛)' },
          { value: 'right', label: 'Keep Right (靠右駛)' },
        ],
        default: 'left',
      },
      {
        key: 'bodyColor',
        label: 'Body Colour (H 2314 Note 1)',
        type: 'select',
        options: [
          { value: 'black', label: 'Black Polymer' },
          { value: 'grey', label: 'Dark Grey Polymer' },
          { value: 'white', label: 'White Polymer (Evo-MAX Ref.)' },
        ],
        default: 'black',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const isOmni = params.bollardType === 'onrtb';
      const bodyColorHex =
        params.bodyColor === 'white'
          ? 0xf0f2f4
          : params.bodyColor === 'grey'
            ? 0x4b525a
            : 0x1e2228;
      const bodyMat = new THREE.MeshStandardMaterial({
        color: bodyColorHex,
        roughness: params.bodyColor === 'white' ? 0.42 : 0.52,
        metalness: 0.06,
        userData: { materialLabel: 'Rotationally Moulded Flexible Polymer (H 2314 Note 1)' },
      });
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x181b20,
        roughness: 0.62,
        metalness: 0.06,
        userData: { materialLabel: 'High-Impact Black Plastic Fixed Base (H 2314 Note 2)' },
      });
      const groutMat = mats.mortarBed || mats.concreteExposed;

      // 1. Concrete Plinth Assembly per H 2312 / H 2313 Section A-A & Complete Assembly of the Plinth
      // Final island level = y = 0; rectangular plinth protrudes +75 mm above island, buried 180 mm below (-180..+75)
      // Resting directly flush on the 4 corner concrete pads at y = -180 mm
      createBoxMm(group, 350, 255, 400, mats.concreteExposed, {
        y: mm(-52.5),
        isFooting: true,
        name: 'island_plinth',
        label: 'Grade 20/20 Rectangular Concrete Plinth (H 2312/13)',
        dimsMm: '350 × 400 × 255 mm (75 proud, 180 buried)',
        materialName: 'Grade 20/20 Concrete',
      });

      // 4 × Corner Concrete Pads (160×160×120 mm H, y = -300..-180 mm, touching plinth underside at y = -180 mm)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          createBoxMm(group, 160, 120, 160, mats.concreteFooting, {
            x: mm(sx * 165),
            y: mm(-240),
            z: mm(sz * 190),
            isFooting: true,
            label: 'Concrete Pad (160×160×120 mm, H 2312/13)',
            dimsMm: '160 × 160 × 120 mm',
            materialName: 'Grade 20/20 Concrete',
          });
        }
      }

      // 4 × small triangular cement grout corner fillets on top of the pads at each plinth corner (H 2312/13)
      const groutLeg = 25;
      const groutH = 25;
      const cornerWedgeGeo = (() => {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(mm(groutLeg), 0);
        shape.lineTo(0, mm(groutLeg));
        shape.closePath();
        // Extrude upward as a sloped triangular corner pyramid hugging the two vertical plinth faces
        const g = new THREE.BufferGeometry();
        const L = mm(groutLeg);
        const H = mm(groutH);
        const verts = new Float32Array([
          // Bottom face on pad top (y = 0, normal -Y)
          0, 0, 0,   L, 0, 0,   0, 0, L,
          // Face against +X plinth wall (z = 0, normal -Z)
          0, 0, 0,   0, H, 0,   L, 0, 0,
          // Face against +Z plinth wall (x = 0, normal -X)
          0, 0, 0,   0, 0, L,   0, H, 0,
          // Sloped outer hypotenuse face (normal +X, +Y, +Z)
          L, 0, 0,   0, H, 0,   0, 0, L,
        ]);
        g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        g.computeVertexNormals();
        return g;
      })();

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Orient corner wedge outward from plinth corner (sx * 175, -180, sz * 200)
          const rotY = sx === 1 && sz === 1 ? 0
            : sx === 1 && sz === -1 ? Math.PI / 2
            : sx === -1 && sz === -1 ? Math.PI
            : -Math.PI / 2;
          // Wrap the two exposed outside faces of each plinth corner (L-shaped twin fillets per corner)
          const gCorner = new THREE.Group();
          gCorner.position.set(mm(sx * 175), mm(-180), mm(sz * 200));
          gCorner.rotation.y = rotY;
          addMesh(gCorner, cornerWedgeGeo, groutMat, {
            isFooting: true,
            name: 'cement_grout_fillet',
            label: 'Cement Grout Corner Fillet (H 2312/13)',
            dimsMm: `${groutLeg} × ${groutLeg} × ${groutH} mm`,
            materialName: 'Cement Grout',
          });
          // Small triangular fillet along the side face (inward along X) and front/back face (inward along Z)
          const sideLen = 40;
          const makeSideFillet = (lenMm) => {
            const s = new THREE.Shape();
            s.moveTo(0, 0);
            s.lineTo(mm(groutLeg), 0);
            s.lineTo(0, mm(groutH));
            s.closePath();
            const fGeo = new THREE.ExtrudeGeometry(s, { depth: mm(lenMm), bevelEnabled: false });
            fGeo.computeVertexNormals();
            return fGeo;
          };
          // Along Z edge (on +X face, extending inward along -Z)
          const fZ = makeSideFillet(sideLen);
          fZ.translate(0, 0, -mm(sideLen));
          addMesh(gCorner, fZ, groutMat, {
            isFooting: true,
            name: 'cement_grout_fillet',
            label: 'Cement Grout Corner Fillet (H 2312/13)',
            dimsMm: `${sideLen} × ${groutLeg} × ${groutH} mm`,
            materialName: 'Cement Grout',
          });
          // Along X edge (on +Z face, extending inward along -X)
          const fX = makeSideFillet(sideLen);
          fX.rotateY(-Math.PI / 2);
          addMesh(gCorner, fX, groutMat, {
            isFooting: true,
            name: 'cement_grout_fillet',
            label: 'Cement Grout Corner Fillet (H 2312/13)',
            dimsMm: `${sideLen} × ${groutLeg} × ${groutH} mm`,
            materialName: 'Cement Grout',
          });
          group.add(gCorner);
        }
      }

      // 4 × M10 S.S. Rag Bolts & Nuts (230 × 280 mm spacing per H 2312/13 Section A-A)
      // Embedded 165 mm into concrete plinth (top of plinth +75 mm down to −90 mm below final island level)
      for (const sx of [-115, 115]) {
        for (const sz of [-140, 140]) {
          // Embedded rag bolt shank (through base flange & into concrete plinth down to y = −90 mm)
          createCylMm(group, 5, 5, 205, mats.stainlessSteel, {
            x: mm(sx),
            y: mm(12.5), // spans −90..+115 mm
            z: mm(sz),
            isFooting: true,
            name: 'rag_bolt_shank',
            label: 'M10 S.S. Rag Bolt Embedded Shank (H 2312/13)',
            dimsMm: 'Ø10 × 205 mm (−90 mm below island level)',
            materialName: 'BS 6105 Grade A4 Stainless Steel',
          }, 10);
          // Flared rag-bolt anchor tail at bottom of embedment (−90..−62 mm)
          createCylMm(group, 5, 10, 28, mats.stainlessSteel, {
            x: mm(sx),
            y: mm(-76),
            z: mm(sz),
            isFooting: true,
            name: 'rag_bolt_tail',
            label: 'M10 Rag Bolt Splayed Anchor Tail',
            dimsMm: 'Ø10→20 × 28 mm (embedded @ −90 mm)',
            materialName: 'BS 6105 Grade A4 Stainless Steel',
          }, 8);
          // Visible washer, hex nut & threaded stud seated flush on fixed base top (y = 115 mm)
          createCylMm(group, 12, 12, 3, mats.stainlessSteel, {
            x: mm(sx),
            y: mm(116.5),
            z: mm(sz),
            label: 'M10 S.S. Flat Washer (BS 6105 Gr A4)',
            dimsMm: 'Ø24 × 3 mm',
          }, 16);
          createCylMm(group, 9.5, 9.5, 9, mats.stainlessSteel, {
            x: mm(sx),
            y: mm(122.5),
            z: mm(sz),
            label: 'M10 S.S. Hex Nut (BS 6105 Gr A4)',
            dimsMm: 'M10 A4 Class 80',
          }, 6);
          createCylMm(group, 5, 5, 22, mats.stainlessSteel, {
            x: mm(sx),
            y: mm(126), // spans 115..137 mm
            z: mm(sz),
            label: 'M10 S.S. Rag Bolt Stud',
            dimsMm: 'M10 · BS 6105 Grade A4',
          }, 8);
        }
      }

      // 2. High-impact black plastic fixed base (exact 40 mm thick per H 2312/13: y = 75..115 mm)
      const baseShape = new THREE.Shape();
      const bw = 300;
      const bd = 340;
      const br = 42;
      baseShape.moveTo(-bw / 2 + br, -bd / 2);
      baseShape.lineTo(bw / 2 - br, -bd / 2);
      baseShape.absarc(bw / 2 - br, -bd / 2 + br, br, -Math.PI / 2, 0, false);
      baseShape.lineTo(bw / 2, bd / 2 - br);
      baseShape.absarc(bw / 2 - br, bd / 2 - br, br, 0, Math.PI / 2, false);
      baseShape.lineTo(-bw / 2 + br, bd / 2);
      baseShape.absarc(-bw / 2 + br, bd / 2 - br, br, Math.PI / 2, Math.PI, false);
      baseShape.lineTo(-bw / 2, -bd / 2 + br);
      baseShape.absarc(-bw / 2 + br, -bd / 2 + br, br, Math.PI, Math.PI * 1.5, false);
      baseShape.closePath();
      const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
        depth: 32, // + 2×4 mm bevel = exact 40 mm thickness
        bevelEnabled: true,
        bevelThickness: 4,
        bevelSize: 4,
        bevelSegments: 2,
        curveSegments: 14,
      });
      baseGeo.translate(0, 0, 4); // exact z = 0..40 mm before rotation
      baseGeo.scale(mm(1), mm(1), mm(1));
      baseGeo.rotateX(-Math.PI / 2); // exact y = 0..40 mm -> world y = 75..115 mm flush on plinth!
      addMesh(group, baseGeo, baseMat, {
        y: mm(75),
        name: 'fixed_base',
        label: 'High-Impact Black Plastic Fixed Base (40 mm)',
        dimsMm: '300 × 340 × 40 mm',
        materialName: 'High-Impact Black Plastic (H 2314 Note 2)',
      });

      const signTex = createKeepLeftSignTexture(params.direction);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex || undefined,
        color: signTex ? 0xffffff : 0x0055a5,
        roughness: 0.24,
        metalness: 0.04,
      });

      const signCenterY = 810; // Ø300 roundel spans 660..960 mm; top extremity 1000 mm -> 40 mm <= 70 mm (H 2314 Note 5)!

      if (!isOmni) {
        // ====================================================================
        // ====================================================================
        // H 2312 — NRTB Sculpted Stadium/Pill Bollard (CL0047A / CL0048)
        // Exact semicircular U-bottom & semicircular top dome over narrow straight neck!
        // ====================================================================
        // Narrow straight vertical stub neck connecting base (y=115) cleanly into pill bottom (y=245)
        createBoxMm(group, 108, 130, 68, bodyMat, {
          y: mm(180),
          label: 'Flexible Rebound Stem (NRTB)',
          dimsMm: '108 × 68 × 130 mm',
        });

        const halfW = 180;
        const yBotC = 400; // semicircular bottom center -> bottom apex at y = 220 mm!
        const yTopC = 820; // semicircular top center -> top apex at y = 1000 mm!
        const paddleShape = new THREE.Shape();
        paddleShape.moveTo(halfW, yBotC);
        paddleShape.lineTo(halfW, yTopC);
        paddleShape.absarc(0, yTopC, halfW, 0, Math.PI, false);
        paddleShape.lineTo(-halfW, yBotC);
        paddleShape.absarc(0, yBotC, halfW, Math.PI, Math.PI * 2, false);
        paddleShape.closePath();

        const bodyDepth = 76; // total w/ bevels = 76 + 2×14 = 104 mm thick rounded pill blade
        const paddleGeo = new THREE.ExtrudeGeometry(paddleShape, {
          depth: bodyDepth,
          bevelEnabled: true,
          bevelThickness: 14,
          bevelSize: 10,
          bevelSegments: 4,
          curveSegments: 32,
        });
        paddleGeo.scale(mm(1), mm(1), mm(1));
        paddleGeo.translate(0, 0, mm(-bodyDepth / 2));
        addMesh(group, paddleGeo, bodyMat, {
          name: 'nrtb_paddle_body',
          label: 'One-Piece Moulded NRTB Body (H 2312 / CL0048)',
          dimsMm: '380 W × 104 D × 1000 mm H',
          materialName: 'Flexible Rotationally Moulded Polymer (H 2314)',
        });

        // Front & Rear Fluorescent Yellow Conspicuity Panels (≥150,000 mm² each)
        // Exact concentric semicircular U-bottom hugging the pill bottom, cradling underside of Ø300 roundel!
        const pw = 154;
        const sr = 158;
        const hornAng = Math.acos(Math.min(0.99, pw / sr));
        const panelShape = new THREE.Shape();
        panelShape.moveTo(pw, yBotC);
        panelShape.lineTo(pw, signCenterY - Math.sin(hornAng) * sr);
        panelShape.absarc(0, signCenterY, sr, -hornAng, Math.PI + hornAng, true);
        panelShape.lineTo(-pw, yBotC);
        panelShape.absarc(0, yBotC, pw, Math.PI, Math.PI * 2, false);
        panelShape.closePath();

        const panelGeo = new THREE.ExtrudeGeometry(panelShape, {
          depth: 4,
          bevelEnabled: false,
          curveSegments: 28,
        });
        panelGeo.scale(mm(1), mm(1), mm(1));
        for (const side of [-1, 1]) {
          addMesh(group, panelGeo, mats.fluorescentYellow, {
            z: mm(side * (bodyDepth / 2 + 12.5) - (side === -1 ? 4 : 0)),
            name: 'front_conspicuity_panel',
            label: 'Front/Rear Conspicuity Panel (≥150,000 mm²)',
            dimsMm: '308 × 560 mm (Class R3B-UK)',
            materialName: 'BS EN 12899-1 Class R3B-UK Fluorescent Yellow',
          });
        }

        // Side Conspicuity Panels (≥20,000 mm² each — vertical strips along straight flanks!)
        for (const side of [-1, 1]) {
          createBoxMm(group, 6, 420, 48, mats.fluorescentYellow, {
            x: mm(side * (halfW + 9)),
            y: mm((yBotC + yTopC) / 2),
            name: 'side_conspicuity_panel',
            label: 'Side Conspicuity Panel (≥20,000 mm²)',
            dimsMm: '48 × 420 mm (20,160 mm²)',
            materialName: 'BS EN 12899-1 Class R3B-UK Fluorescent Yellow',
          });
        }

        // Front & Rear Ø300 mm Retro-Reflective Keep Left / Right Roundels (700 cm²)
        for (const side of [-1, 1]) {
          createCylMm(group, 155, 155, 8, bodyMat, {
            y: mm(signCenterY),
            z: mm(side * (bodyDepth / 2 + 13)),
            rx: Math.PI / 2,
            label: 'Sign Roundel Recessed Rim',
            dimsMm: 'Ø310 mm',
          }, 36);
          const faceGeo = new THREE.CircleGeometry(mm(150), 36);
          addMesh(group, faceGeo, signMat, {
            y: mm(signCenterY),
            z: mm(side * (bodyDepth / 2 + 17.5)),
            ry: side === -1 ? Math.PI : 0,
            label: `Keep ${params.direction === 'left' ? 'Left' : 'Right'} Sign Face (Ø300)`,
            dimsMm: 'Ø300 mm (700 cm²)',
            materialName: 'BS EN 12899-1 Class R3B-UK Retro-Reflective',
          });
        }
      } else {
        // ====================================================================
        // H 2313 — O-NRTB Tapered 6-Panel Convex Hexagonal (CL0058 / CL0059)
        // Proportions calibrated to TMP Evo-MAX (450 W × 200 D × 925 mm H above plinth):
        // Straight vertical upper body (~58%), clean diagonal taper curving into slender stem (~42%)!
        // ====================================================================
        // Short square stub neck connecting base (y=115) cleanly into bottom of shell (y=170)
        createBoxMm(group, 124, 62, 92, baseMat, {
          y: mm(146),
          label: 'O-NRTB Rebound Neck (Ref. Evo-MAX)',
          dimsMm: '124 × 92 × 62 mm',
        });

        // Section B-B convex hexagonal rings calibrated to Evo-MAX (450 W × 200 D × 925 mm above 75 mm plinth -> apex 1000 mm)
        // [y, fx (flat front half-width), vx (outer V-tip half-width), hz (front/rear half-depth)]
        const rings = [
          [165,  58,  72,  46],
          [190,  66,  86,  52],
          [270, 102, 134,  68],
          [360, 138, 186,  86],
          [430, 158, 218,  97],
          [465, 163, 225, 100], // exact 450 W × 200 D vertical section starts!
          [700, 163, 225, 100], // 100% straight vertical flanks
          [940, 163, 225, 100], // 100% straight vertical flanks
          [958, 163, 225, 100], // vertical wall top (above 955 mm panel top) feeding into smooth curved arc crown
        ];
        // Build ring vertices in CCW order looking from +Y (6 corners of convex hexagon)
        const hexVertsAt = ([y, fx, vx, hz]) => [
          [-fx, y,  hz], // 0 front-left
          [ fx, y,  hz], // 1 front-right
          [ vx, y,   0], // 2 outer-right
          [ fx, y, -hz], // 3 rear-right
          [-fx, y, -hz], // 4 rear-left
          [-vx, y,   0], // 5 outer-left
        ];
        // Smooth C∞ elliptic paraboloid crown height (apex 1000 mm; outer V-tips 968 mm -> same 32 mm arc rise)
        const topCrownAt = (x, z) => {
          const tx = Math.min(1, Math.abs(x) / 225);
          const tz = Math.min(1, Math.abs(z) / 100);
          return 1000 - 32 * tx * tx - 8 * tz * tz;
        };

        const bodyPos = [];
        const pushTri = (a, b, c) => {
          bodyPos.push(mm(a[0]), mm(a[1]), mm(a[2]), mm(b[0]), mm(b[1]), mm(b[2]), mm(c[0]), mm(c[1]), mm(c[2]));
        };
        const pushQuad = (a, b, c, d) => {
          pushTri(a, b, c);
          pushTri(a, c, d);
        };

        for (let r = 0; r < rings.length - 1; r++) {
          const v0 = hexVertsAt(rings[r]);
          const v1 = hexVertsAt(rings[r + 1]);
          for (let i = 0; i < 6; i++) {
            const j = (i + 1) % 6;
            pushQuad(v0[i], v0[j], v1[j], v1[i]);
          }
        }
        // Bottom cap at ring[0]
        const botV = hexVertsAt(rings[0]);
        const botC = [0, rings[0][0], 0];
        for (let i = 0; i < 6; i++) {
          const j = (i + 1) % 6;
          pushTri(botC, botV[j], botV[i]);
        }

        const loftGeo = new THREE.BufferGeometry();
        loftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3));
        loftGeo.computeVertexNormals();
        addMesh(group, loftGeo, bodyMat, {
          name: 'onrtb_hex_body',
          label: 'O-NRTB Convex Hexagonal Body (H 2313 / Ref. Evo-MAX)',
          dimsMm: '450 W × 200 D × 925 mm H (above plinth)',
          materialName: 'Flexible Rotationally Moulded Polymer (H 2314)',
        });

        // Smooth indexed arc crown & rounded shoulder lip (replaces flat 6-triangle cap)
        const crownVerts = [];
        const crownNorms = [];
        const crownIdx = [];
        const perimHex = hexVertsAt(rings[rings.length - 1]); // y = 958 mm
        const edgeSegs = 10; // 60 smooth perimeter points around convex hexagon
        const perim = [];
        for (let i = 0; i < 6; i++) {
          const a = perimHex[i];
          const b = perimHex[(i + 1) % 6];
          for (let k = 0; k < edgeSegs; k++) {
            const t = k / edgeSegs;
            perim.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]);
          }
        }
        const nP = perim.length;
        const addCrownV = (x, y, z, nx, ny, nz) => {
          const len = Math.hypot(nx, ny, nz) || 1;
          crownVerts.push(mm(x), mm(y), mm(z));
          crownNorms.push(nx / len, ny / len, nz / len);
          return crownVerts.length / 3 - 1;
        };
        // Smooth radial paraboloid dome from apex (s = 0) out to shoulder edge (s = sEdge = 0.965)
        const radialRings = 14;
        const sEdge = 0.965;
        const centerIdx = addCrownV(0, 1000, 0, 0, 1, 0);
        const domeRingIdx = [];
        for (let ri = 1; ri <= radialRings; ri++) {
          const s = (ri / radialRings) * sEdge;
          const row = [];
          for (let pi = 0; pi < nP; pi++) {
            const [px, pz] = perim[pi];
            const x = px * s;
            const z = pz * s;
            const y = topCrownAt(x, z);
            // Exact analytic paraboloid normal: (-dy/dx, 1, -dy/dz)
            const nx = (64 * x) / (225 * 225);
            const nz = (16 * z) / (100 * 100);
            row.push(addCrownV(x, y, z, nx, 1, nz));
          }
          domeRingIdx.push(row);
        }
        // Center fan (outward +Y winding: [center, i, j])
        for (let pi = 0; pi < nP; pi++) {
          const pj = (pi + 1) % nP;
          crownIdx.push(centerIdx, domeRingIdx[0][pi], domeRingIdx[0][pj]);
        }
        // Concentric smooth dome quads (outward +Y winding)
        for (let ri = 0; ri < radialRings - 1; ri++) {
          const r0 = domeRingIdx[ri];
          const r1 = domeRingIdx[ri + 1];
          for (let pi = 0; pi < nP; pi++) {
            const pj = (pi + 1) % nP;
            crownIdx.push(r0[pi], r1[pj], r0[pj]);
            crownIdx.push(r0[pi], r1[pi], r1[pj]);
          }
        }
        // Smooth rounded shoulder skirt curving down from sEdge (topCrownAt) to outer vertical wall (s=1, y=958)
        const lipSteps = 5;
        const lipRingIdx = [];
        for (let li = 1; li <= lipSteps; li++) {
          const ang = (li / lipSteps) * (Math.PI / 2); // 0 = dome rim, π/2 = vertical wall top
          const row = [];
          for (let pi = 0; pi < nP; pi++) {
            const [px, pz] = perim[pi];
            const xTop = px * sEdge;
            const zTop = pz * sEdge;
            const yTop = topCrownAt(xTop, zTop);
            const yWall = 958;
            const drop = Math.max(2, yTop - yWall);
            const s = sEdge + (1 - sEdge) * Math.sin(ang);
            const y = yTop - drop * (1 - Math.cos(ang));
            // Outward smooth shoulder normal blending from dome normal to horizontal radial
            const rLen = Math.hypot(px, pz) || 1;
            const dnx = (64 * xTop) / (225 * 225);
            const dnz = (16 * zTop) / (100 * 100);
            const hnx = px / rLen;
            const hnz = pz / rLen;
            const nx = dnx * Math.cos(ang) + hnx * Math.sin(ang);
            const nz = dnz * Math.cos(ang) + hnz * Math.sin(ang);
            const ny = Math.cos(ang);
            row.push(addCrownV(px * s, y, pz * s, nx, ny, nz));
          }
          lipRingIdx.push(row);
        }
        let prevRow = domeRingIdx[radialRings - 1];
        for (const curRow of lipRingIdx) {
          for (let pi = 0; pi < nP; pi++) {
            const pj = (pi + 1) % nP;
            crownIdx.push(prevRow[pi], curRow[pj], prevRow[pj]);
            crownIdx.push(prevRow[pi], curRow[pi], curRow[pj]);
          }
          prevRow = curRow;
        }
        const crownGeo = new THREE.BufferGeometry();
        crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(crownVerts, 3));
        crownGeo.setAttribute('normal', new THREE.Float32BufferAttribute(crownNorms, 3));
        crownGeo.setIndex(crownIdx);
        addMesh(group, crownGeo, bodyMat, {
          name: 'onrtb_hex_crown',
          label: 'O-NRTB Smooth Arched Top Crown (H 2313)',
          dimsMm: '450 W × 200 D · 32 mm Smooth Arc Rise (968→1000 mm)',
          materialName: 'Flexible Rotationally Moulded Polymer (H 2314)',
        });

        // Shared smooth 3D loft strip builder for all 6 conspicuity panels (2 front/rear + 4 angled V-facets)
        // Guarantees every panel hugs the exact curved 3D shell in BOTH Front & Side views with zero air gap!
        const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const facetNormal = (p0, p1, p2) => {
          const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
          const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const len = Math.hypot(nx, ny, nz) || 1;
          return [nx / len, ny / len, nz / len];
        };
        const buildFacetPanels = (pairs, startRingIdx, topCapY, uInsetMin, uInsetMax, offMm) => {
          const positions = [];
          const pushPTri = (a, b, c) => {
            positions.push(mm(a[0]), mm(a[1]), mm(a[2]), mm(b[0]), mm(b[1]), mm(b[2]), mm(c[0]), mm(c[1]), mm(c[2]));
          };
          for (const [ia, ib] of pairs) {
            const rows = [];
            for (let r = startRingIdx; r < rings.length; r++) {
              const v = hexVertsAt(rings[r]);
              let a = v[ia];
              let b = v[ib];
              if (r === rings.length - 1) {
                const vp = hexVertsAt(rings[r - 1]);
                const tTop = (topCapY - rings[r - 1][0]) / (rings[r][0] - rings[r - 1][0]);
                a = lerp3(vp[ia], v[ia], tTop);
                b = lerp3(vp[ib], v[ib], tTop);
              }
              const refP = r < rings.length - 1 ? hexVertsAt(rings[r + 1])[ib] : hexVertsAt(rings[r - 1])[ib];
              const n = r < rings.length - 1 ? facetNormal(a, b, refP) : facetNormal(a, refP, b);
              const pL = lerp3(a, b, uInsetMin).map((val, k) => val + n[k] * offMm);
              const pR = lerp3(a, b, uInsetMax).map((val, k) => val + n[k] * offMm);
              rows.push([pL, pR]);
            }
            for (let s = 0; s < rows.length - 1; s++) {
              const [l0, r0] = rows[s];
              const [l1, r1] = rows[s + 1];
              pushPTri(l0, r0, r1);
              pushPTri(l0, r1, l1);
            }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          g.computeVertexNormals();
          return g;
        };

        // Front & Rear Fluorescent Yellow Conspicuity Panels (Ref. Evo-MAX: 405×785 mm, 269,037 mm²)
        const frontPanelGeo = buildFacetPanels([[0, 1], [3, 4]], 1, 955, 0.04, 0.96, 2.5);
        addMesh(group, frontPanelGeo, mats.fluorescentYellow, {
          name: 'front_conspicuity_panel',
          label: 'Front/Rear Conspicuity Panel (≥150,000 mm²)',
          dimsMm: 'Vertical upper 313 W + tapered lower · 765 mm H (Class R3B)',
          materialName: 'BS EN 12899-1 Class R3B-UK Fluorescent Yellow',
        });

        // Circular Ø300 mm sign roundels seated plumb on vertical upper front/rear flat faces (y=645..945)
        const omniSignY = 795;
        for (const side of [-1, 1]) {
          const faceGeo = new THREE.CircleGeometry(mm(150), 36);
          addMesh(group, faceGeo, signMat, {
            y: mm(omniSignY),
            z: mm(side * 105.5),
            ry: side === -1 ? Math.PI : 0,
            label: `Keep ${params.direction === 'left' ? 'Left' : 'Right'} Sign Face (Ø300)`,
            dimsMm: 'Ø300 mm (700 cm²)',
            materialName: 'BS EN 12899-1 Class R3B-UK Retro-Reflective',
          });
        }

        // 4 × Convex V-Facet Side Conspicuity Panels (Ref. Evo-MAX: ~90 mm wide × 455+ mm vertical upper + taper)
        const sidePanelGeo = buildFacetPanels([[1, 2], [2, 3], [4, 5], [5, 0]], 2, 952, 0.09, 0.91, 2.5);
        addMesh(group, sidePanelGeo, mats.fluorescentYellow, {
          name: 'side_conspicuity_panel',
          label: 'O-NRTB Convex V-Facet Side Panels (≥40,000 mm², 4 No.)',
          dimsMm: '4 × ~95 W × 682 mm H (Ref. Evo-MAX 81,231 mm²)',
          materialName: 'BS EN 12899-1 Class R3B-UK Fluorescent Yellow',
        });
      }

      const typeLabel = isOmni ? 'H 2313 O-NRTB (Ref. Evo-MAX)' : 'H 2312 NRTB (Paddle)';
      return {
        group,
        dimensionsMm: { length: isOmni ? 450 : 380, width: 400, height: 1300 },
        summary: `${typeLabel} · Ø300 Keep ${params.direction === 'left' ? 'Left' : 'Right'} · Grade 20/20 plinth + 4 pads`,
      };
    },
  },

  {
    id: 'h2189_1_t1',
    drawingNo: 'H 2189/1 (Type 1)',
    title: 'Type 1 Frangible Bollard (Cycle Track)',
    category: 'Bollards & Roadside Markers',
    pdfUrl:
      'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2189-1.pdf',
    description:
      'White Paint System D Type 1 cycle track frangible bollards per HyD Drawing H 2189/1 (800 mm exposed @ 650 mm c/c): continuous 50 I.D.×4.5 mm inverted U-shape GMS tube with Detail A Ø45×740 mm cast iron shear rods in a 250×250×75 mm bituminous recess, maintaining 20 mm gap around Ø260 mm TS109 Keep Left/Right sign.',
    specs: {
      steel: '50 I.D.×4.5 mm continuous U-shape GMS tube · 25 I.D.×3 mm sign mounting tube · 740 mm×Ø45 mm C.I. rod (Detail A) · Gr 4.6 M10 bolts',
      concrete: 'Grade 20/20 continuous footing 400 mm wide × 500 mm deep + 250×250×75 mm bituminous recess',
      finish: 'Hot-dip galvanized + Etch primer & Paint System D White (Note 6 & 8)',
      notes: 'U-shape 50 I.D. tube maintains 20 mm clear gap around Ø260 mm TS109 plate; 650 mm c/c between bollards.',
    },
    params: [
      { key: 'count', label: 'Number of Bollards', type: 'range', min: 1, max: 5, step: 1, default: 3, unit: 'units' },
      {
        key: 'signDirection',
        label: 'TS109 Sign Plate (Detail B)',
        type: 'select',
        options: [
          { value: 'left', label: 'Keep Left Arrow (靠左駛 · TS109)' },
          { value: 'right', label: 'Keep Right Arrow (靠右駛 · TS109)' },
        ],
        default: 'left',
      },
    ],
    build(params, mats) {
      return buildH2189FrangibleBollard({ ...params, bollardType: 'type1' }, mats);
    },
  },

  {
    id: 'h2189_1_t2',
    drawingNo: 'H 2189/1 (Type 2)',
    title: 'Type 2 Frangible Bollard (Cycle Track)',
    category: 'Bollards & Roadside Markers',
    pdfUrl:
      'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2189-1.pdf',
    description:
      'White Paint System D Type 2 cycle track frangible bollard per HyD Drawing H 2189/1 (800 mm exposed, 900–2500 mm wide): wide continuous 50 I.D.×4.5 mm inverted U-shape GMS tube (125R top bends) + 25 I.D.×3 mm cross-rail with two Ø260 mm TS109 Keep Left/Right signs facing front and back.',
    specs: {
      steel: '50 I.D.×4.5 mm wide U-shape GMS tube (125R corners) · 25 I.D.×3 mm mid-rail & mounting tubes · 740 mm×Ø45 mm C.I. rods · Gr 4.6 M10 bolts',
      concrete: 'Grade 20/20 concrete footings 300×300×500 mm under each leg + 250×250×75 mm bituminous recesses',
      finish: 'Hot-dip galvanized + Etch primer & Paint System D White (Note 6 & 8)',
      notes: 'Wider U-shape 50 I.D. frame spanning 900–2500 mm with two opposing TS109 signs facing front and back.',
    },
    params: [
      { key: 'spanWidth', label: 'Bollard Width (900–2500 mm)', type: 'range', min: 900, max: 2500, step: 100, default: 1200, unit: 'mm' },
      {
        key: 'signDirection',
        label: 'TS109 Sign Plates (Detail B)',
        type: 'select',
        options: [
          { value: 'left', label: 'Keep Left Arrow (靠左駛 · TS109)' },
          { value: 'right', label: 'Keep Right Arrow (靠右駛 · TS109)' },
        ],
        default: 'left',
      },
    ],
    build(params, mats) {
      return buildH2189FrangibleBollard({ ...params, bollardType: 'type2' }, mats);
    },
  },

  {
    id: 'h2189_2a',
    drawingNo: 'H 2189/2A',
    title: 'Self-Erective Tubular Marker (Cycle Track)',
    category: 'Bollards & Roadside Markers',
    pdfUrl:
      'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2189-2a.pdf',
    description:
      'Flexible UV-stabilized yellow polyurethane tubular marker (Ø75–100 mm, 800–825 mm tall) per HyD Drawing H 2189/2A, anchored via ≤200 mm base flange with 4×Ø10 mm S.S. anchor bolts, 250 mm Class RA1 white retroreflective band, and Detail A scale-down Keep Left/Right plaque.',
    specs: {
      steel: 'Min. 4 × Ø10 mm Stainless Steel Anchor Bolts (60 mm min. embedment)',
      concrete: '250 × 250 × 150 mm Grade 20/20 Concrete Footing (or direct anchor on ≥150 mm concrete slab)',
      finish: 'UV-Stabilized Flexible Yellow Elastomer (Tube & Base) + Class RA1 White Band (BS EN 12899-1)',
      notes: 'Self-restores within ≤5° of vertical after 200 passes by a ≥2-tonne vehicle (Note 8).',
    },
    params: [
      { key: 'count', label: 'Markers in Row', type: 'range', min: 1, max: 5, step: 1, default: 3, unit: 'units' },
      { key: 'spacing', label: 'Marker Spacing', type: 'range', min: 400, max: 1200, step: 100, default: 600, unit: 'mm' },
      {
        key: 'diameter',
        label: 'Marker Tube Diameter',
        type: 'select',
        options: [
          { value: 80, label: 'Ø80 mm (Standard 75–100 mm)' },
          { value: 100, label: 'Ø100 mm (Wide Cycle Track)' },
        ],
        default: 80,
      },
      {
        key: 'signDirection',
        label: "Detail 'A' Sign Plaque (Mar 18 Rev A)",
        type: 'select',
        options: [
          { value: 'left', label: 'Keep Left (靠左駛 · CT174/51-1)' },
          { value: 'right', label: 'Keep Right (靠右駛 · CT174/51-1)' },
          { value: 'none', label: 'White RA1 Band Only' },
        ],
        default: 'left',
      },
      {
        key: 'footingMode',
        label: 'Base Footing (Note 5)',
        type: 'select',
        options: [
          { value: 'footing', label: '250×250×150 mm Concrete Footing' },
          { value: 'direct', label: 'Direct Anchor on Concrete Slab (≥150 mm)' },
        ],
        default: 'footing',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const count = Number(params.count) || 3;
      const spacing = Number(params.spacing) || 600;
      const dia = Number(params.diameter) || 80;
      const signDir = params.signDirection || 'left';
      const showFooting = (params.footingMode || 'footing') === 'footing';
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;

      const signMat =
        signDir !== 'none'
          ? new THREE.MeshStandardMaterial({
              map: createKeepLeftSignTexture(signDir),
              roughness: 0.25,
              metalness: 0.05,
              userData: { materialLabel: 'CT174/51-1(1) Scale-Down Keep Sign on Class RA1 Sheeting' },
            })
          : null;

      for (let i = 0; i < count; i++) {
        const unit = new THREE.Group();
        unit.position.set(mm(startX + i * spacing), 0, 0);

        // Moulded yellow flexible base pad (Ø195 × 22 mm <= 200 mm max) + tapered flex boot
        createCylMm(unit, 97.5, 97.5, 22, mats.paintedYellow, {
          y: mm(11),
          name: `marker-base-flange-${i}`,
          label: 'Flexible Self-Erective Base Flange (≤200 mm)',
          dimsMm: 'Ø195 × 22 mm UV-stabilized elastomer base',
          materialName: 'UV-Stabilized Flexible Yellow Elastomer (H 2189/2A Note 3 & 7)',
        }, 28);
        createCylMm(unit, dia / 2 + 4, 72, 32, mats.paintedYellow, {
          y: mm(38),
          name: `marker-flex-collar-${i}`,
          label: 'Tapered Self-Restoring Neck',
          dimsMm: `Ø144→Ø${dia + 8} × 32 mm`,
          materialName: 'UV-Stabilized Flexible Yellow Elastomer',
        }, 24);

        // 4 nos. Ø10 mm Stainless Steel Anchor Bolts around base
        for (const bx of [-58, 58]) {
          for (const bz of [-58, 58]) {
            createCylMm(unit, 6.5, 6.5, 16, mats.stainlessSteel, {
              x: mm(bx),
              y: mm(25),
              z: mm(bz),
              name: `ss-anchor-bolt-${i}`,
              label: 'Ø10 mm S.S. Anchor Bolt (60 mm min.)',
              dimsMm: 'Ø10 mm Stainless Steel Hex Anchor',
              materialName: 'Stainless Steel Anchor Bolt (H 2189/2A)',
            }, 8);
          }
        }

        // Upright flexible tubular body (810 mm total H in 800-825 range)
        const cylH = 775;
        createCylMm(unit, dia / 2, dia / 2, cylH, mats.paintedYellow, {
          y: mm(22 + cylH / 2),
          name: `tubular-marker-body-${i}`,
          label: 'Self-Erective Tubular Marker Body',
          dimsMm: `Ø${dia} × 812 mm total height (800–825 mm spec)`,
          materialName: 'UV-Stabilized Flexible Yellow Polymer (H 2189/2A)',
        }, 28);

        // Closed rounded top cap
        createDomeCapMm(unit, Math.round(dia * 0.7), dia / 2, mats.paintedYellow, {
          y: mm(797),
          name: `tubular-marker-top-${i}`,
          label: 'Closed Top Cap (H 2189/2A Detail A)',
          materialName: 'UV-Stabilized Flexible Yellow Polymer',
        });

        // Detail A: 250 mm Class RA1 Retroreflective White Band near top (y = 540..790)
        createCylMm(unit, dia / 2 + 1.0, dia / 2 + 1.0, 250, mats.whiteBand, {
          y: mm(665),
          name: `ra1-white-band-${i}`,
          label: 'Class RA1 Retroreflective White Band (250 mm)',
          dimsMm: `Ø${dia + 2} × 250 mm (BS EN 12899-1)`,
          materialName: 'Class RA1 Retroreflective White Sheeting (H 2189/2A Detail A)',
        }, 28);

        // Detail A (Mar 18): Scale-down Keep Left/Right plaque on front & rear faces
        if (signMat) {
          const signDia = Math.round(dia * 0.88);
          for (const side of [-1, 1]) {
            const signGeo = new THREE.CircleGeometry(mm(signDia / 2), 28);
            addMesh(unit, signGeo, signMat, {
              y: mm(695),
              z: side * mm(dia / 2 + 2.2),
              ry: side < 0 ? Math.PI : 0,
              name: `detail-a-sign-${i}-${side > 0 ? 'f' : 'r'}`,
              label: `Detail A Keep ${signDir === 'left' ? 'Left' : 'Right'} Sign`,
              dimsMm: `Ø${signDia} mm scale-down CT174/51-1(1) plaque`,
              materialName: 'Retroreflective Sheeting to BS EN 12899-1',
            });
          }
        }

        if (showFooting) {
          createConcreteFootingMm(unit, 250, 250, 150, null, mats, {
            concreteGrade: 'Grade 20/20 Concrete Footing (250×250×150 mm · Note 5)',
          });
        }
        group.add(unit);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + 250, width: 250, height: 812 },
        summary: `${count} × Ø${dia} mm Self-Erective Tubular Marker(s) @ ${spacing} mm c/c · 250 mm RA1 band`,
      };
    },
  },

  {
    id: 'h2246a',
    drawingNo: 'H 2246A',
    title: 'Short GMS Bollard',
    category: 'Bollards & Roadside Markers',
    pdfUrl:
      'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2246a.pdf',
    description:
      'Low-profile 450 mm high concrete-infilled GMS bollard (Ø300×5 mm or Ø250×5 mm) per HyD Drawing H 2246A with R300 welded dome metal cap, optional 5 mm GMS base cover plate/collar with S.S. grub screws, and 500×500×400 mm Grade 20/20 footing.',
    specs: {
      steel: 'Ø300×5 mm or Ø250×5 mm GMS tube (BS 4360 Gr 43) + 400×400×5 mm M.S. plate + optional 5 mm GMS base cover plate/collar',
      concrete: 'Grade 20/20 Footing (500×500×400 mm) + Concrete infill required inside GMS shaft (Note 8)',
      finish: 'Hot-dip galvanized (BS EN ISO 1461:1999) + Painted finish with 2 × 100 mm plain white reflective visibility bands',
      notes: '450 mm exposed height with R300 welded dome top; twin 100 mm plain white visibility bands (Note 5); 2× S/S allen grub screws on cover collar.',
    },
    params: [
      {
        key: 'diameter',
        label: 'GMS Tube Diameter (5 mm thk)',
        type: 'select',
        options: [
          { value: 300, label: 'Ø300 × 5 mm GMS (Standard)' },
          { value: 250, label: 'Ø250 × 5 mm GMS (Alternative)' },
        ],
        default: 300,
      },
      { key: 'count', label: 'Bollards in Row', type: 'range', min: 1, max: 5, step: 1, default: 3, unit: 'units' },
      { key: 'spacing', label: 'Center-to-Center Spacing', type: 'range', min: 800, max: 1600, step: 100, default: 1100, unit: 'mm' },
      { key: 'showBands', label: '2 × 100 mm White Visibility Bands', type: 'toggle', default: true },
      { key: 'baseCoverPlate', label: 'Optional 5 mm GMS Base Cover Plate', type: 'toggle', default: true },
      {
        key: 'finish',
        label: 'Body Colour (Note 5)',
        type: 'select',
        options: [
          { value: 'grey', label: 'Standard Grey (Paint Sys I)' },
          { value: 'black', label: 'Traffic Black (RAL 9017)' },
          { value: 'galv', label: 'Hot-Dip Galvanized' },
          { value: 'yellow', label: 'Traffic Yellow' },
        ],
        default: 'grey',
      },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const dia = Number(params.diameter) || 300;
      const r = dia / 2;
      const count = Number(params.count) || 3;
      const spacing = Number(params.spacing) || 1100;
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;
      const bodyMat = getFinishMat(mats, params.finish || 'grey');

      // R300 dome crown rise so top of welded dome lands at exact 450 mm above FFL
      const domeRadius = 300;
      const domeRise = domeRadius - Math.sqrt(domeRadius * domeRadius - r * r);
      const cylTopY = 450 - domeRise; // ~409.8 mm for Ø300, ~422.7 mm for Ø250
      const footingTopOffset = 90; // H 2246A: 60 mm paving + 30 mm sand course above footing
      const embedDepth = 300 + footingTopOffset; // 390 mm below FFL
      const shaftLen = cylTopY + embedDepth;

      // Annular 5 mm GMS base cover plate + 20 mm collar geometries (per Perspective Detail)
      let coverRingGeo = null;
      let collarGeo = null;
      if (params.baseCoverPlate) {
        const ringShape = new THREE.Shape();
        ringShape.absarc(0, 0, mm(r + 22), 0, Math.PI * 2, false);
        const hole = new THREE.Path();
        hole.absarc(0, 0, mm(r + 1), 0, Math.PI * 2, true);
        ringShape.holes.push(hole);
        coverRingGeo = new THREE.ExtrudeGeometry(ringShape, { depth: mm(5), bevelEnabled: false, curveSegments: 32 });
        coverRingGeo.rotateX(-Math.PI / 2);

        const collarShape = new THREE.Shape();
        collarShape.absarc(0, 0, mm(r + 6), 0, Math.PI * 2, false);
        const cHole = new THREE.Path();
        cHole.absarc(0, 0, mm(r + 1), 0, Math.PI * 2, true);
        collarShape.holes.push(cHole);
        collarGeo = new THREE.ExtrudeGeometry(collarShape, { depth: mm(20), bevelEnabled: false, curveSegments: 32 });
        collarGeo.rotateX(-Math.PI / 2);
      }

      for (let i = 0; i < count; i++) {
        const unit = new THREE.Group();
        unit.position.set(mm(startX + i * spacing), 0, 0);

        // Ø300/Ø250 × 5 mm GMS shaft (-390..cylTopY)
        createCylMm(unit, r, r, shaftLen, bodyMat, {
          y: mm((cylTopY - embedDepth) / 2),
          name: `short-gms-shaft-${i}`,
          label: `Short GMS Bollard Shaft (Ø${dia}×5)`,
          dimsMm: `Ø${dia} × 5 mm thk · ${Math.round(shaftLen)} mm (450 mm above FFL + 90 mm paving + 300 mm embedment)`,
          materialName: 'BS 4360 Gr 43 GMS · Hot-Dip Galvanized & Painted (Note 8 Concrete Infill)',
        }, 36);

        // R300 welded dome-shape metal cap
        createDomeCapMm(unit, domeRadius, r, bodyMat, {
          y: mm(cylTopY),
          name: `short-gms-dome-${i}`,
          label: 'R300 Welded Dome Metal Cap',
          dimsMm: `R300 spherical cap on Ø${dia} mm GMS`,
          materialName: 'BS 4360 Gr 43 GMS · Hot-Dip Galvanized & Painted',
        });

        // Two plain white 100 mm reflective visibility bands (no zebra strips)
        if (params.showBands !== false) {
          const lowerBandY = dia === 250 && !params.baseCoverPlate ? 50 : 80;
          for (const [bTag, yCenter] of [
            ['top', cylTopY - 50],
            ['bot', lowerBandY],
          ]) {
            createCylMm(unit, r + 1.0, r + 1.0, 100, mats.whiteBand, {
              y: mm(yCenter),
              name: `white-visibility-band-${bTag}-${i}`,
              label: '100 mm Plain White Reflective Visibility Band',
              dimsMm: `Ø${dia + 2} × 100 mm white band (H 2246A)`,
              materialName: 'Plain White Retro-Reflective Band (H 2246A Note 5)',
            }, 36);
          }
        }

        // Optional 5 mm GMS Base Cover Plate + 20 mm collar + 2× S/S recessed allen grub screws
        if (params.baseCoverPlate && coverRingGeo && collarGeo) {
          addMesh(unit, coverRingGeo, bodyMat, {
            y: mm(0),
            name: `base-cover-plate-${i}`,
            label: 'Optional 5 mm GMS Base Cover Plate',
            dimsMm: `Ø${dia + 44} × 5 mm thick annular cover plate`,
            materialName: 'BS 4360 Gr 43 GMS · Hot-Dip Galvanized (H 2246A)',
          });
          addMesh(unit, collarGeo, bodyMat, {
            y: mm(5),
            name: `base-cover-collar-${i}`,
            label: '5 mm GMS Welded Cover Collar',
            dimsMm: `Ø${dia + 12} × 20 mm H welded collar`,
            materialName: 'BS 4360 Gr 43 GMS · Hot-Dip Galvanized (H 2246A)',
          });
          for (const sx of [-1, 1]) {
            createCylMm(unit, 4, 4, 8, mats.stainlessSteel, {
              x: mm(sx * (r + 5)),
              y: mm(15),
              rz: Math.PI / 2,
              name: `ss-grub-screw-${i}-${sx}`,
              label: 'S/S Recessed Allen Key Grub Screw',
              dimsMm: 'M8 Stainless Steel Grub Screw (2 nos.)',
              materialName: 'Stainless Steel Fastener (H 2246A)',
            }, 8);
          }
        }

        // 500 × 500 × 400 mm Grade 20/20 concrete footing lowered 90 mm for paving + 400 × 400 × 5 mm M.S. plate @ 100 mm from bottom
        createConcreteFootingMm(unit, 500, 500, 400, { w: 400, h: 5, d: 400, yOffsetFromBottom: 100 }, mats, {
          topY: mm(-footingTopOffset),
          concreteGrade: 'Grade 20/20 Concrete Footing (Top at -90 mm for Paving · H 2246A)',
        });

        group.add(unit);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + Math.max(500, dia + 44), width: 500, height: 450 },
        summary: `${count} × Ø${dia}×5 mm Short GMS Bollard(s) @ ${spacing} mm c/c · 450 mm H · R300 dome cap`,
      };
    },
  },

  {
    id: 'h2139b',
    drawingNo: 'H 2139B',
    title: 'Bollard and Rail (Concrete Ø300)',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2139b.pdf',
    description: 'Precast reinforced concrete bollard (Ø300mm, 900mm above G.L.) with 25×25mm upper recess, twin 120mm visibility bands (H 2179B), 600×600×600mm footing, and optional Ø150mm galvanized steel or rough-hewn timber rail at 3000mm c/c.',
    specs: {
      steel: '4T10 Main Bars + Ø8 Helical Binding; Optional Ø150×8 GMS Tube Rail',
      concrete: 'Precast Ø300 Exposed Aggregate/Applied Finish; 600×600×600 Footing',
      finish: 'Exposed Aggregate Concrete + 2 × 120mm Visibility Bands',
      notes: 'Rail provision became optional per Rev B (Oct 2016); Ø150 rough-hewn timber rail alternative.',
    },
    params: [
      { key: 'count', label: 'Number of Bollards', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'nos.' },
      { key: 'railType', label: 'Optional Rail (3000mm c/c)', type: 'select', options: [{ value: 'steel', label: 'Ø150×8 Galv. Mild Steel Tube' }, { value: 'timber', label: 'Ø150 Rough-Hewn Timber Rail' }, { value: 'none', label: 'No Rail (Bollards Only)' }], default: 'steel' },
      { key: 'showBands', label: 'Visibility Bands (2×120mm)', type: 'toggle', default: true },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const count = Number(params.count);
      const spacing = 3000;
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;
      const timberMat = new THREE.MeshStandardMaterial({
        color: 0x7c5a38,
        roughness: 0.88,
        metalness: 0.02,
        userData: { materialLabel: 'Ø150 Rough-Hewn Timber Rail' },
      });

      for (let i = 0; i < count; i++) {
        const px = mm(startX + i * spacing);
        const bg = new THREE.Group();
        bg.position.x = px;

        // Lower shaft: y = -500..750mm (Ø300mm precast concrete)
        createCylMm(bg, 150, 150, 1250, mats.concreteExposed, {
          y: mm(125),
          name: 'concrete_bollard_shaft',
          label: 'Ø300 Precast Concrete Bollard Shaft',
        }, 28);
        // 25×25mm recessed neck (Ø250mm, y = 750..775mm)
        createCylMm(bg, 125, 125, 25, mats.concreteExposed, {
          y: mm(762.5),
          name: 'bollard_recess',
          label: '25×25mm Decorative Recess',
        }, 28);
        // Top cap drum (Ø300mm, y = 775..900mm)
        createCylMm(bg, 150, 150, 125, mats.concreteExposed, {
          y: mm(837.5),
          name: 'bollard_cap',
          label: 'Ø300 Precast Bollard Crown',
        }, 28);

        if (params.showBands) {
          createVisibilityBandMm(bg, 152, 120, mm(840), mats, true);
          createVisibilityBandMm(bg, 152, 120, mm(60), mats, true);
        }

        // 600×600×600 concrete footing (slightly tapered concrete footing block)
        createConcreteFootingMm(bg, 600, 600, 600, null, mats);
        group.add(bg);
      }

      if (count >= 2 && params.railType !== 'none') {
        const rMat = params.railType === 'timber' ? timberMat : mats.galvanizedSteel;
        const rLbl = params.railType === 'timber' ? 'Ø150 Rough-Hewn Timber Rail' : 'Ø150×8 Galv. Mild Steel Tube Rail';
        createCylMm(group, 75, 75, totalSpan, rMat, {
          y: mm(500),
          rz: Math.PI / 2,
          name: 'bollard_rail',
          label: rLbl,
        }, 24);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + 600, width: 600, height: 900 },
        summary: `${count} × Ø300 Concrete Bollard(s) @ 3000mm c/c · ${params.railType === 'none' ? 'No rail' : params.railType === 'timber' ? 'Ø150 Timber rail' : 'Ø150×8 Steel rail'}`,
      };
    },
  },

  {
    id: 'h2278a',
    drawingNo: 'H 2278A',
    title: 'Type 1 Bollard Without Chains — For Guidance Purpose',
    category: 'Bollards & Roadside Markers',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2278a.pdf',
    description: 'Ø100×6mm GMS guidance bollard (900mm above G.L., 130R dome cap) with Detail X recessed Ø82mm neck collar, 10mm flat ring, 5mm welded end plates, and 150×150×6 base plate in a 300×300×300 concrete footing.',
    specs: {
      steel: 'Grade S275 (BS EN 10025-2) Ø100×6 GMS + Ø82×5 CHS Neck + 10mm Ring',
      concrete: 'Grade 20/20 (300×300×300mm footing, 150×150×6 base plate)',
      finish: 'Painted GMS (colour per designer/TD; visibility band if matching paving)',
      notes: 'Max. 2000mm c/c (footway >2m) or max. 2500mm c/c (footway <2m).',
    },
    params: [
      { key: 'count', label: 'Number of Bollards', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'nos.' },
      { key: 'spacing', label: 'Spacing (Max 2000 / 2500)', type: 'select', options: [{ value: 2000, label: '2000 mm (Footway > 2m)' }, { value: 2500, label: '2500 mm (Footway < 2m)' }], default: 2000 },
      { key: 'finish', label: 'Colour Finish (Note 6)', type: 'select', options: [{ value: 'grey', label: 'Grey (BS 18B19)' }, { value: 'charcoal', label: 'Charcoal (RAL 7021)' }, { value: 'black', label: 'Black (RAL 9017)' }, { value: 'yellow', label: 'Yellow (RAL 1036)' }, { value: 'galv', label: 'Hot-Dip Galvanized' }], default: 'grey' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const count = Number(params.count);
      const spacing = Number(params.spacing);
      const totalSpan = (count - 1) * spacing;
      const startX = -totalSpan / 2;
      const mat = getFinishMat(mats, params.finish);

      for (let i = 0; i < count; i++) {
        const bg = new THREE.Group();
        bg.position.x = mm(startX + i * spacing);

        // Main shaft (-200..824mm, Ø100×6mm GMS)
        createCylMm(bg, 50, 50, 1024, mat, {
          y: mm(312),
          name: 'bollard_shaft',
          label: 'Ø100×6 GMS Bollard Shaft',
        }, 24);
        // 10mm flat ring (824..834mm)
        createCylMm(bg, 50, 50, 10, mat, {
          y: mm(829),
          name: 'flat_ring',
          label: '10 thk. GMS Flat Ring',
        }, 24);
        // Recessed Ø82×5 CHS neck (834..870mm)
        createCylMm(bg, 41, 41, 36, mat, {
          y: mm(852),
          name: 'bollard_neck',
          label: "Ø82×5 GMS Neck (Detail 'X')",
        }, 24);
        // Upper head drum (870..890mm) + R130 dome cap (~10mm rise to 900mm)
        const domeH = 130 - Math.sqrt(130 * 130 - 50 * 50); // ~10.0mm
        const headTop = 900 - domeH;
        createCylMm(bg, 50, 50, headTop - 870, mat, {
          y: mm((870 + headTop) / 2),
          name: 'bollard_head',
          label: 'Ø100×6 GMS Upper Head',
        }, 24);
        createDomeCapMm(bg, 130, 50, mat, {
          y: mm(headTop),
          name: 'bollard_dome',
          label: '130R Dome-Shape Metal Cap',
        });

        createConcreteFootingMm(bg, 300, 300, 300, { w: 150, h: 6, d: 150, yOffsetFromBottom: 100 }, mats);
        group.add(bg);
      }

      return {
        group,
        dimensionsMm: { length: totalSpan + 300, width: 300, height: 900 },
        summary: `${count} × Type 1 Bollard (no chains, H 2278A) @ ${spacing}mm c/c · 900mm H`,
      };
    },
  },
];
