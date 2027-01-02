import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  mm,
  addMesh,
  createBoxMm,
  createCylMm,
  createConcreteFootingMm,
  getFinishMat,
  makeRoundedBentTubePath,
} from '../geometryHelpers.js';

// ============================================================================
// Shared Geometry Builders for HyD Structures Standard Drawings (SSD)
// ============================================================================

/**
 * Rounded hollow box / RHS profile extruded along X (lengthMm).
 * Profile sits in YZ plane: depthMm along Z, heightMm along Y.
 */
function createHollowRhsGeoX(lengthMm, heightMm, depthMm, thickMm = 5, cornerRadMm = null) {
  const h = mm(heightMm);
  const d = mm(depthMm);
  const t = mm(thickMm);
  const ro = cornerRadMm != null ? mm(cornerRadMm) : Math.min(t * 2, h * 0.18, d * 0.18);
  const ri = Math.max(mm(1), ro - t);

  const shape = new THREE.Shape();
  const hw = d / 2;
  const hh = h / 2;
  shape.moveTo(-hw + ro, -hh);
  shape.lineTo(hw - ro, -hh);
  shape.absarc(hw - ro, -hh + ro, ro, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hh - ro);
  shape.absarc(hw - ro, hh - ro, ro, 0, Math.PI / 2, false);
  shape.lineTo(-hw + ro, hh);
  shape.absarc(-hw + ro, hh - ro, ro, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hh + ro);
  shape.absarc(-hw + ro, -hh + ro, ro, Math.PI, Math.PI * 1.5, false);

  const ihw = hw - t;
  const ihh = hh - t;
  if (ihw > 0.002 && ihh > 0.002) {
    const hole = new THREE.Path();
    const rih = Math.min(ri, ihw - 0.0005, ihh - 0.0005);
    hole.moveTo(-ihw + rih, -ihh);
    hole.absarc(-ihw + rih, -ihh + rih, rih, -Math.PI / 2, -Math.PI, true);
    hole.lineTo(-ihw, ihh - rih);
    hole.absarc(-ihw + rih, ihh - rih, rih, Math.PI, Math.PI / 2, true);
    hole.lineTo(ihw - rih, ihh);
    hole.absarc(ihw - rih, ihh - rih, rih, Math.PI / 2, 0, true);
    hole.lineTo(ihw, -ihh + rih);
    hole.absarc(ihw - rih, -ihh + rih, rih, 0, -Math.PI / 2, true);
    hole.lineTo(-ihw + rih, -ihh);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(lengthMm),
    bevelEnabled: false,
    curveSegments: 8,
  });
  // ExtrudeGeometry extrudes along +Z from 0..length; rotate so length runs along X centered at 0
  geo.rotateY(Math.PI / 2);
  geo.translate(-mm(lengthMm / 2), 0, 0);
  return geo;
}

/**
 * Rounded rectangular RHS profile swept horizontally along an exact circular arc
 * in the XZ plane, starting at (0, startZMm) tangent to +X and ending at
 * (endDxMm, endZMm). Uses analytical normals so flat faces stay crisp and
 * rounded corners match createHollowRhsGeoX seamlessly with zero Frenet twist.
 */
function createCurvedRhsGeoXZ(endDxMm, startZMm, endZMm, heightMm, depthMm, cornerRadMm = null, arcSegs = 28, cornerSegs = 6) {
  const h = mm(heightMm);
  const d = mm(depthMm);
  const hh = h / 2;
  const hw = d / 2;
  const ro = cornerRadMm != null ? mm(cornerRadMm) : Math.min(mm(10), h * 0.18, d * 0.18);

  const dzMm = startZMm - endZMm;
  const rMm = (endDxMm * endDxMm + dzMm * dzMm) / (2 * dzMm);
  const zcMm = startZMm - rMm;
  const thetaEnd = Math.atan2(endDxMm, rMm - dzMm);
  const R = mm(rMm);
  const zc = mm(zcMm);

  // CW loop of (lz, ly, nz, ny) with duplicated corner-edge vertices so flat
  // faces stay sharp and rounded corners shade smoothly.
  const profile = [];
  const pushPt = (lz, ly, nz, ny) => profile.push([lz, ly, nz, ny]);
  const addArc = (cz, cy, a0, a1) => {
    for (let k = 0; k <= cornerSegs; k++) {
      const a = a0 + (a1 - a0) * (k / cornerSegs);
      const nz = Math.cos(a);
      const ny = Math.sin(a);
      pushPt(cz + ro * nz, cy + ro * ny, nz, ny);
    }
  };

  pushPt(-hw + ro, hh, 0, 1);
  pushPt(hw - ro, hh, 0, 1);
  addArc(hw - ro, hh - ro, Math.PI / 2, 0);
  pushPt(hw, hh - ro, 1, 0);
  pushPt(hw, -hh + ro, 1, 0);
  addArc(hw - ro, -hh + ro, 0, -Math.PI / 2);
  pushPt(hw - ro, -hh, 0, -1);
  pushPt(-hw + ro, -hh, 0, -1);
  addArc(-hw + ro, -hh + ro, -Math.PI / 2, -Math.PI);
  pushPt(-hw, -hh + ro, -1, 0);
  pushPt(-hw, hh - ro, -1, 0);
  addArc(-hw + ro, hh - ro, Math.PI, Math.PI / 2);

  const ringLen = profile.length;
  const positions = [];
  const normals = [];
  const indices = [];

  for (let i = 0; i <= arcSegs; i++) {
    const t = thetaEnd * (i / arcSegs);
    const st = Math.sin(t);
    const ct = Math.cos(t);
    const cx = R * st;
    const cz = zc + R * ct;
    for (let j = 0; j < ringLen; j++) {
      const [lz, ly, nz, ny] = profile[j];
      positions.push(cx + lz * st, ly, cz + lz * ct);
      normals.push(nz * st, ny, nz * ct);
    }
  }

  for (let i = 0; i < arcSegs; i++) {
    const row0 = i * ringLen;
    const row1 = (i + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const [lz0, ly0] = profile[j];
      const [lz1, ly1] = profile[jn];
      if (Math.abs(lz0 - lz1) < 1e-7 && Math.abs(ly0 - ly1) < 1e-7) continue;
      const p00 = row0 + j;
      const p01 = row0 + jn;
      const p10 = row1 + j;
      const p11 = row1 + jn;
      indices.push(p00, p01, p11, p00, p11, p10);
    }
  }

  // Cap start face (t=0, normal -X) and end face (inside CHS pipe, normal +T(thetaEnd))
  const addCap = (t, sign) => {
    const st = Math.sin(t);
    const ct = Math.cos(t);
    const cx = R * st;
    const cz = zc + R * ct;
    const nx = sign * ct;
    const nz = -sign * st;
    const centerIdx = positions.length / 3;
    positions.push(cx, 0, cz);
    normals.push(nx, 0, nz);
    const ringStart = centerIdx + 1;
    for (let j = 0; j < ringLen; j++) {
      const [lz, ly] = profile[j];
      positions.push(cx + lz * st, ly, cz + lz * ct);
      normals.push(nx, 0, nz);
    }
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const [lz0, ly0] = profile[j];
      const [lz1, ly1] = profile[jn];
      if (Math.abs(lz0 - lz1) < 1e-7 && Math.abs(ly0 - ly1) < 1e-7) continue;
      if (sign < 0) {
        indices.push(centerIdx, ringStart + jn, ringStart + j);
      } else {
        indices.push(centerIdx, ringStart + j, ringStart + jn);
      }
    }
  };
  addCap(0, -1);
  addCap(thetaEnd, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.userData = { rMm, zcMm, thetaEnd, endDxMm, startZMm, endZMm };
  return geo;
}

/**
 * Exact SSD 142(1)-C / SSD 144 elliptical wrought aluminium parapet rail cross-section.
 * Outer curve Eq. 1: x²/48² + y²/120² = 1 (x = vertical half-height 48mm, y = forward depth 120mm)
 * Inner curve Eq. 2: x²/43² + y²/110² = 1 (flat rear flange with recessed clamp groove)
 * Extruded along X, with flat rear back at local z = 0 and nose at local z = +120 mm.
 */
function createAlumEllipticalRailGeoX(lengthMm) {
  const shape = new THREE.Shape();
  // Shape coords: sx = Z (0 back -> +120 nose), sy = Y (-48 .. +48)
  const nosePts = 20;
  // Start at top-rear corner, trace along rear flat flange -> bottom-rear -> ellipse outer -> top-rear
  shape.moveTo(0, mm(48));
  shape.lineTo(0, mm(16));
  shape.lineTo(mm(12), mm(16));
  shape.lineTo(mm(12), mm(26));
  shape.lineTo(mm(20), mm(26));
  shape.lineTo(mm(20), mm(-26));
  shape.lineTo(mm(12), mm(-26));
  shape.lineTo(mm(12), mm(-16));
  shape.lineTo(0, mm(-16));
  shape.lineTo(0, mm(-48));

  for (let i = 1; i < nosePts; i++) {
    const theta = -Math.PI / 2 + (Math.PI * i) / nosePts;
    const sz = mm(120 * Math.cos(theta));
    const sy = mm(48 * Math.sin(theta));
    shape.lineTo(sz, sy);
  }
  shape.closePath();

  // Inner elliptical hollow cavity (Eq. 2 shifted past clamp channel)
  const hole = new THREE.Path();
  const maxTheta = Math.acos(26 / 110);
  const hSteps = 18;
  for (let i = 0; i <= hSteps; i++) {
    const theta = maxTheta - (2 * maxTheta * i) / hSteps;
    const sz = mm(110 * Math.cos(theta));
    const sy = mm(43 * Math.sin(theta));
    if (i === 0) hole.moveTo(sz, sy);
    else hole.lineTo(sz, sy);
  }
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(lengthMm),
    bevelEnabled: false,
    curveSegments: 12,
  });
  // ExtrudeGeometry extrudes along +Z from (sx, sy). Rotate +90° around Y so:
  // new X = +extrudeZ, new Y = sy, new Z = -sx -> flip sign with -Math.PI/2?
  // Wait: rotateY(-Math.PI/2): (sx, sy, sz) -> (-sz, sy, sx).
  // So new X = -sz (length), new Y = sy (vertical ±48), new Z = sx (0 back -> +120 nose)!
  geo.rotateY(-Math.PI / 2);
  geo.translate(mm(lengthMm / 2), 0, 0);
  return geo;
}

/**
 * Horizontal flat plate (normal along Y) with circular or X-slotted through-holes.
 * Hole coords { x, z, r } or { x, z, slotLenX, slotW } are in plate-local mm relative to center.
 */
function createPlateWithHolesGeoY(widthXMm, thickYMm, depthZMm, holes = [], curveSegments = 16) {
  const hw = mm(widthXMm / 2);
  const hd = mm(depthZMm / 2);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  for (const h of holes) {
    const hole = new THREE.Path();
    // rotateX(-PI/2) maps (sx, sy, sz) -> (sx, sz, -sy), so local +z is shape -sy
    const sy = mm(-h.z);
    if (h.slotLenX && h.slotW && h.slotLenX > h.slotW) {
      const r = mm(h.slotW / 2);
      const dx = mm((h.slotLenX - h.slotW) / 2);
      const cx = mm(h.x);
      hole.moveTo(cx - dx, sy + r);
      hole.lineTo(cx + dx, sy + r);
      hole.absarc(cx + dx, sy, r, Math.PI / 2, -Math.PI / 2, true);
      hole.lineTo(cx - dx, sy - r);
      hole.absarc(cx - dx, sy, r, -Math.PI / 2, Math.PI / 2, true);
    } else {
      hole.absarc(mm(h.x), sy, mm(h.r), 0, Math.PI * 2, true);
    }
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(thickYMm),
    bevelEnabled: false,
    curveSegments,
  });
  geo.translate(0, 0, -mm(thickYMm / 2));
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Vertical flat plate (normal along Z) with circular through-holes.
 * Hole coords { x, y, r } are in plate-local mm relative to center.
 */
function createPlateWithHolesGeoZ(widthXMm, heightYMm, thickZMm, holes = [], curveSegments = 16) {
  const hw = mm(widthXMm / 2);
  const hh = mm(heightYMm / 2);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  for (const h of holes) {
    const hole = new THREE.Path();
    hole.absarc(mm(h.x), mm(h.y), mm(h.r), 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(thickZMm),
    bevelEnabled: false,
    curveSegments,
  });
  geo.translate(0, 0, -mm(thickZMm / 2));
  return geo;
}

/**
 * Exact SSD 142(1)-C Detail 3: 94 × 30 × 6 thk extruded twin-chamber aluminium hollow section.
 * Shape in (sz = Z depth [0..30], sy = Y height [-47..+47]), extruded lengthMm (156mm) along X.
 */
function createAlumSpacerSectionGeoX(lengthMm = 156) {
  const h = 94;
  const d = 30;
  const t = 6;
  const rOut = 4;
  const rIn = 1.5;

  const s = new THREE.Shape();
  s.moveTo(mm(rOut), mm(-h / 2));
  s.lineTo(mm(d - rOut), mm(-h / 2));
  s.absarc(mm(d - rOut), mm(-h / 2 + rOut), mm(rOut), -Math.PI / 2, 0, false);
  s.lineTo(mm(d), mm(h / 2 - rOut));
  s.absarc(mm(d - rOut), mm(h / 2 - rOut), mm(rOut), 0, Math.PI / 2, false);
  s.lineTo(mm(rOut), mm(h / 2));
  s.absarc(mm(rOut), mm(h / 2 - rOut), mm(rOut), Math.PI / 2, Math.PI, false);
  s.lineTo(0, mm(-h / 2 + rOut));
  s.absarc(mm(rOut), mm(-h / 2 + rOut), mm(rOut), Math.PI, Math.PI * 1.5, false);

  // Two rectangular hollow chambers separated by the 6mm central web (y = -3..+3)
  const addChamber = (yBot, yTop) => {
    const p = new THREE.Path();
    const x0 = t;
    const x1 = d - t;
    p.moveTo(mm(x0 + rIn), mm(yBot));
    p.absarc(mm(x0 + rIn), mm(yBot + rIn), mm(rIn), -Math.PI / 2, -Math.PI, true);
    p.lineTo(mm(x0), mm(yTop - rIn));
    p.absarc(mm(x0 + rIn), mm(yTop - rIn), mm(rIn), Math.PI, Math.PI / 2, true);
    p.lineTo(mm(x1 - rIn), mm(yTop));
    p.absarc(mm(x1 - rIn), mm(yTop - rIn), mm(rIn), Math.PI / 2, 0, true);
    p.lineTo(mm(x1), mm(yBot + rIn));
    p.absarc(mm(x1 - rIn), mm(yBot + rIn), mm(rIn), 0, -Math.PI / 2, true);
    p.closePath();
    s.holes.push(p);
  };
  addChamber(t / 2, h / 2 - t);       // upper chamber: y = +3 .. +41 (38mm tall × 18mm deep)
  addChamber(-(h / 2 - t), -t / 2);   // lower chamber: y = -41 .. -3 (38mm tall × 18mm deep)

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: mm(lengthMm),
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(mm(lengthMm / 2), 0, 0);
  return geo;
}

/**
 * Exact SSD 142(1)-C Elevation J: 42 × 19 mm aluminium rail clamp bar (160mm long).
 * Stepped dovetail wedge profile that seats inside the elliptical rail rear C-groove.
 * Origin: z = 0 at rear flat face, z = +19mm into rail groove, y centered at 0 (-21..+21).
 */
function createAlumClampBarGeoX(lengthMm = 160) {
  const s = new THREE.Shape();
  s.moveTo(mm(0), mm(-21));
  s.lineTo(mm(13), mm(-21));
  s.lineTo(mm(13), mm(-11));
  s.lineTo(mm(19), mm(-11));
  s.lineTo(mm(19), mm(11));
  s.lineTo(mm(13), mm(11));
  s.lineTo(mm(13), mm(15));
  s.lineTo(mm(7), mm(21));
  s.lineTo(mm(0), mm(21));
  s.lineTo(mm(0), mm(6));
  s.lineTo(mm(6.5), mm(6));
  s.lineTo(mm(6.5), mm(-6));
  s.lineTo(mm(0), mm(-6));
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: mm(lengthMm),
    bevelEnabled: false,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(mm(lengthMm / 2), 0, 0);
  return geo;
}

/**
 * Exact SSD 143 Concrete End Block (Front Elevation & Plan of End Detail):
 * Monolithic raised concrete block abutting the sealed steel top rail end (with 25mm joint),
 * flat for 300mm at height (wallH + 300mm), then ramping linearly down over 2800mm to top of parapet wall.
 * Origin: x = 0 at abutment vertical face next to steel rail, +X outward along ramp; y = 0 at parapet wall top; z = 0 at traffic face, extending -widthZ rearward.
 */
function createSSD143ConcreteEndBlockGeo(flatLenMm = 300, rampLenMm = 2800, heightMm = 300, botWidthZMm = 303, topWidthZMm = 250) {
  // Exact SSD 143 Plan of End Detail:
  // Rear face vertical at z = -botWidthZMm; front (traffic) face batters inward by (botWidthZMm - topWidthZMm) = 53 mm
  // from z = 0 at base (y = 0) to z = -53 mm at crest top (y = heightMm). All 6 faces are strictly planar.
  const L = mm(flatLenMm + rampLenMm);
  const F = mm(flatLenMm);
  const H = mm(heightMm);
  const Wb = mm(botWidthZMm);
  const taper = mm(botWidthZMm - topWidthZMm);

  const B0 = [0, 0, -Wb];
  const B1 = [L, 0, -Wb];
  const B2 = [L, 0, 0];
  const B3 = [0, 0, 0];
  const T0 = [0, H, -Wb];
  const T1 = [F, H, -Wb];
  const T2 = [F, H, -taper];
  const T3 = [0, H, -taper];

  const pos = [];
  const pushQuad = (a, b, c, d) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  };

  pushQuad(B0, B1, B2, B3); // bottom (-Y)
  pushQuad(B0, T0, T1, B1); // rear vertical (-Z)
  pushQuad(B3, B2, T2, T3); // front battered traffic face (+Z, +Y)
  pushQuad(T0, T3, T2, T1); // flat top crest (+Y)
  pushQuad(T1, T2, B2, B1); // sloped top ramp (+X, +Y)
  pushQuad(B0, B3, T3, T0); // abutment end face (-X)

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  geo.userData = { flatLenMm, rampLenMm, heightMm, botWidthZMm, topWidthZMm };
  return geo;
}

/**
 * Steel UC / H-column cross-section extruded vertically along Y (0..heightMm).
 * Flanges parallel to X (strong axis resists Z vehicle impact).
 */
function createUCProfileGeoY(heightMm, widthMm, depthMm, tfMm, twMm) {
  const hw = mm(widthMm / 2);
  const hd = mm(depthMm / 2);
  const tf = mm(tfMm);
  const htw = mm(twMm / 2);

  // Shape in XY plane (X = parapet length, Y = section depth Z)
  const s = new THREE.Shape();
  s.moveTo(-hw, -hd);
  s.lineTo(hw, -hd);
  s.lineTo(hw, -hd + tf);
  s.lineTo(htw, -hd + tf);
  s.lineTo(htw, hd - tf);
  s.lineTo(hw, hd - tf);
  s.lineTo(hw, hd);
  s.lineTo(-hw, hd);
  s.lineTo(-hw, hd - tf);
  s.lineTo(-htw, hd - tf);
  s.lineTo(-htw, -hd + tf);
  s.lineTo(-hw, -hd + tf);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, { depth: mm(heightMm), bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Fabricated tapered UC post (SSD 161 Type PEN) — flanges parallel to X,
 * rear flange slants inward from botDepthMm to topDepthMm; front face vertical at +zFrontMm.
 */
function createTaperedUCGeoY(heightMm, widthMm, botDepthMm, topDepthMm, tfMm, twMm, zFrontMm = 0) {
  const group = new THREE.Group();
  const h = mm(heightMm);
  const hw = widthMm / 2;

  // Vertical front flange
  const frontFlange = new THREE.BoxGeometry(mm(widthMm), h, mm(tfMm));
  frontFlange.translate(0, h / 2, mm(zFrontMm - tfMm / 2));

  // Tapered web (in YZ plane, extruded along X)
  const webShape = new THREE.Shape();
  webShape.moveTo(mm(zFrontMm - botDepthMm + tfMm), 0);
  webShape.lineTo(mm(zFrontMm - tfMm), 0);
  webShape.lineTo(mm(zFrontMm - tfMm), h);
  webShape.lineTo(mm(zFrontMm - topDepthMm + tfMm), h);
  webShape.closePath();
  const webGeo = new THREE.ExtrudeGeometry(webShape, { depth: mm(twMm), bevelEnabled: false });
  webGeo.rotateY(-Math.PI / 2);
  webGeo.translate(mm(twMm / 2), 0, 0);

  // Sloped rear flange built as oriented box connecting bottom-rear to top-rear
  const zBotRear = zFrontMm - botDepthMm + tfMm / 2;
  const zTopRear = zFrontMm - topDepthMm + tfMm / 2;
  const dz = zTopRear - zBotRear;
  const slopeLen = Math.hypot(heightMm, dz);
  const tiltX = Math.atan2(dz, heightMm);
  const rearFlange = new THREE.BoxGeometry(mm(widthMm), mm(slopeLen), mm(tfMm));
  rearFlange.rotateX(tiltX);
  rearFlange.translate(0, h / 2, mm((zBotRear + zTopRear) / 2));

  return { frontFlange, webGeo, rearFlange, hw };
}

/**
 * Perimeter frame for SSD 14-F / SSD 15-E pedestrian parapets (40x15 flat bar with R20 inner corners).
 */
function createPedPerimeterFrameGeo(outerLenMm, frameH, thickMm, rInLeftMm, rInRightMm) {
  const rOutLeft = rInLeftMm + thickMm;
  const rOutRight = rInRightMm + thickMm;
  const hw = mm(outerLenMm / 2);
  const hh = mm(frameH / 2);
  const roL = Math.min(mm(rOutLeft), hh - 0.001, hw - 0.001);
  const roR = Math.min(mm(rOutRight), hh - 0.001, hw - 0.001);

  const frameShape = new THREE.Shape();
  frameShape.moveTo(-hw + roL, -hh);
  frameShape.lineTo(hw - roR, -hh);
  frameShape.absarc(hw - roR, -hh + roR, roR, -Math.PI / 2, 0, false);
  frameShape.lineTo(hw, hh - roR);
  frameShape.absarc(hw - roR, hh - roR, roR, 0, Math.PI / 2, false);
  frameShape.lineTo(-hw + roL, hh);
  frameShape.absarc(-hw + roL, hh - roL, roL, Math.PI / 2, Math.PI, false);
  frameShape.lineTo(-hw, -hh + roL);
  frameShape.absarc(-hw + roL, -hh + roL, roL, Math.PI, Math.PI * 1.5, false);

  const ihw = mm((outerLenMm - thickMm * 2) / 2);
  const ihh = mm((frameH - thickMm * 2) / 2);
  const riL = Math.max(0.001, roL - mm(thickMm));
  const riR = Math.max(0.001, roR - mm(thickMm));
  const hole = new THREE.Path();
  hole.moveTo(-ihw + riL, -ihh);
  hole.absarc(-ihw + riL, -ihh + riL, riL, -Math.PI / 2, -Math.PI, true);
  hole.lineTo(-ihw, ihh - riL);
  hole.absarc(-ihw + riL, ihh - riL, riL, Math.PI, Math.PI / 2, true);
  hole.lineTo(ihw - riR, ihh);
  hole.absarc(ihw - riR, ihh - riR, riR, Math.PI / 2, 0, true);
  hole.lineTo(ihw, -ihh + riR);
  hole.absarc(ihw - riR, -ihh + riR, riR, 0, -Math.PI / 2, true);
  hole.lineTo(-ihw + riL, -ihh);
  frameShape.holes.push(hole);

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: mm(40),
    bevelEnabled: false,
    curveSegments: 18,
  });
  frameGeo.translate(0, 0, -mm(20));
  return frameGeo;
}

/**
 * Adds a hex nut + washer + projecting stud tip on a baseplate or flange.
 */
function addAnchorBoltSet(parent, xMm, zMm, baseTopYMm, embedMm, boltDiaMm, mats, {
  label = 'Holding Down Bolt',
  materialName = 'Stainless Steel Grade A4-80 (BS EN ISO 3506)',
  showNylonWasher = true,
  anchorPlateBottomY = null,
} = {}) {
  const rStud = boltDiaMm / 2;
  const nutH = Math.max(10, Math.round(boltDiaMm * 0.8));
  const headH = Math.max(10, Math.round(boltDiaMm * 0.65)); // ISO hex bolt head height
  const nutAcross = boltDiaMm * 1.55;
  const rNut = nutAcross / Math.sqrt(3);
  const washerR = boltDiaMm * 1.05;

  // Washer stack above top exposed baseplate
  createCylMm(parent, washerR, washerR, 4, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(baseTopYMm + 2),
    z: mm(zMm),
    name: 'ss_washer',
    label: `${label} Washer`,
    dimsMm: `Ø${Math.round(washerR * 2)} × 4 mm`,
    materialName,
  }, 16);

  if (showNylonWasher) {
    createCylMm(parent, washerR * 1.05, washerR * 1.05, 3, mats.whiteBand, {
      x: mm(xMm),
      y: mm(baseTopYMm + 5.5),
      z: mm(zMm),
      name: 'nylon_washer',
      label: 'Nylon Insulating Washer',
      dimsMm: `Ø${Math.round(washerR * 2.1)} × 3 mm`,
      materialName: 'Nylon / Plastic Insulating Washer (Bi-Metallic Isolation)',
    }, 16);
  }

  // Nut screws onto the threaded bolt end at the top exposed baseplate only
  const nutBaseY = baseTopYMm + (showNylonWasher ? 7 : 4);
  createCylMm(parent, rNut, rNut, nutH, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(nutBaseY + nutH / 2),
    z: mm(zMm),
    name: 'ss_hex_nut',
    label: `M${boltDiaMm} S.S. Hex Nut`,
    dimsMm: `M${boltDiaMm} (Grade A4-80)`,
    materialName,
  }, 6);

  // Projecting threaded stud top
  createCylMm(parent, rStud, rStud, 10, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(nutBaseY + nutH + 5),
    z: mm(zMm),
    name: 'bolt_stud_top',
    label: `M${boltDiaMm} S.S. Holding Down Bolt`,
    dimsMm: `M${boltDiaMm} × ${embedMm} mm embed`,
    materialName,
  }, 12);

  // Embedded shank passing upward through anchor plate hole to baseplate (stops flush at bolt head)
  const effectiveEmbed = anchorPlateBottomY != null
    ? Math.max(embedMm, baseTopYMm - anchorPlateBottomY)
    : embedMm;
  if (effectiveEmbed > 0) {
    createCylMm(parent, rStud, rStud, effectiveEmbed, mats.stainlessSteel, {
      x: mm(xMm),
      y: mm(baseTopYMm - effectiveEmbed / 2),
      z: mm(zMm),
      isFooting: true,
      name: 'bolt_shank_embedded',
      label: `M${boltDiaMm} Embedded Anchor Shank`,
      dimsMm: `Ø${boltDiaMm} × ${Math.round(effectiveEmbed)} mm`,
      materialName,
    }, 10);
  }

  // Integral hex bolt head (cap) flush directly beneath anchor plate — no washer, no nut, no tail below
  if (anchorPlateBottomY != null) {
    createCylMm(parent, rNut, rNut, headH, mats.stainlessSteel, {
      x: mm(xMm),
      y: mm(anchorPlateBottomY - headH / 2),
      z: mm(zMm),
      isFooting: true,
      name: 'bolt_hex_head',
      label: `M${boltDiaMm} Hex Bolt Head (Anchor Plate Cap)`,
      dimsMm: `M${boltDiaMm} head × ${headH} mm`,
      materialName,
    }, 6);
  }
}

/**
 * Adds pedestrian parapet SSD 71-B baseplate (150x150x15mm, 4xM12 S.S. bolts) or H2130 buried footing.
 */
function addPedParapetBase(group, pxMm, baseType, mat, mats) {
  if (baseType === 'baseplate') {
    // 10mm nom. mortar bedding
    createBoxMm(group, 170, 10, 170, mats.mortarBed, {
      x: mm(pxMm),
      y: mm(5),
      name: 'mortar_bedding',
      label: '10 mm Nom. Mortar Bedding (SSD 71-B)',
      dimsMm: '170 × 170 × 10 mm',
      materialName: 'Cement / Sand Grout Bedding (≥40 N/mm²)',
    });
    // 150x150x15 thk baseplate with 4× Ø14 bolt holes on 100×100 pattern
    addMesh(group, createPlateWithHolesGeoY(150, 15, 150, [
      { x: -50, z: -50, r: 7 },
      { x: 50, z: -50, r: 7 },
      { x: -50, z: 50, r: 7 },
      { x: 50, z: 50, r: 7 },
    ]), mat, {
      x: mm(pxMm),
      y: mm(17.5),
      name: 'base_plate',
      label: 'Baseplate (SSD 71-B)',
      dimsMm: '150 × 150 × 15 mm thk',
      materialName: 'Grade S275J0 Steel · Hot-Dip Galvanized',
    });
    // 4x M12 S.S. holding down bolts on 100x100 pattern
    for (const sx of [-50, 50]) {
      for (const sz of [-50, 50]) {
        addAnchorBoltSet(group, pxMm + sx, sz, 25, 225, 12, mats, {
          label: 'M12 Holding Down Bolt (SSD 71-B)',
        });
      }
    }
    // Embedded anchor plates (2x 150x30x5 along X, 2× Ø14 bolt holes each) + 2x 130x10x5 tie plates along Z (SSD 71-B)
    const pedAnchorPlateGeo = createPlateWithHolesGeoY(150, 5, 30, [
      { x: -50, z: 0, r: 7 },
      { x: 50, z: 0, r: 7 },
    ]);
    for (const sz of [-50, 50]) {
      addMesh(group, pedAnchorPlateGeo, mats.galvanizedSteel, {
        x: mm(pxMm),
        y: mm(-195),
        z: mm(sz),
        isFooting: true,
        name: 'anchor_plate',
        label: 'Anchor Plate (SSD 71-B)',
        dimsMm: '150 × 30 × 5 mm thk',
        materialName: 'Grade S275 Mild Steel · Galvanized',
      });
    }
    for (const sx of [-50, 50]) {
      createBoxMm(group, 10, 5, 130, mats.galvanizedSteel, {
        x: mm(pxMm + sx),
        y: mm(-190),
        z: 0,
        isFooting: true,
        name: 'anchor_tie_plate',
        label: 'Anchor Tie Plate (SSD 71-B)',
        dimsMm: '130 × 10 × 5 mm thk',
        materialName: 'Grade S275 Mild Steel · Galvanized',
      });
    }
    // Structural deck slab snippet beneath baseplate (footing layer)
    createBoxMm(group, 320, 230, 320, mats.concreteFooting, {
      x: mm(pxMm),
      y: mm(-118),
      isFooting: true,
      name: 'deck_slab',
      label: 'Concrete Structure / Parapet Edge',
      dimsMm: '320 × 320 × 230 mm',
      materialName: 'Grade 30/20 Reinforced Concrete',
    }).renderOrder = 2;
  } else {
    createConcreteFootingMm(group, 300, 300, 250, { w: 200, h: 5, d: 200, yOffsetFromBottom: 50 }, mats, {
      x: mm(pxMm),
      z: 0,
      topY: 0,
    });
  }
}

/**
 * Adds optional SSD 102-B stainless steel additional handrail (Ø40x1.5mm at 850mm height, offset 50mm inward).
 */
function addSSD102Handrail(group, startXMm, endXMm, postXsMm, mats) {
  const hrY = 850;
  const hrZ = 20 + 50; // post front face (+20) + 50mm clearance to tube CL
  const tubeR = 20; // Ø40mm OD

  // Main continuous rail with smooth R40 return ends tucked 2mm into end posts (Detail A / Section A).
  // Sample sub-curves adaptively so each R40 elbow stays smooth regardless of total bay length.
  const pathPts = [
    [startXMm, hrY, 18],
    [startXMm, hrY, hrZ],
    [endXMm, hrY, hrZ],
    [endXMm, hrY, 18],
  ];
  const path = makeRoundedBentTubePath(pathPts, 40);
  const centerPts = [];
  for (let cIdx = 0; cIdx < path.curves.length; cIdx++) {
    const curve = path.curves[cIdx];
    const segs = curve.type === 'QuadraticBezierCurve3' ? 16 : 2;
    const pts = curve.getPoints(segs);
    for (let k = cIdx === 0 ? 0 : 1; k < pts.length; k++) {
      centerPts.push(pts[k]);
    }
  }

  // Twist-free planar XZ sweep (vertical +Y axis, in-plane outward normal)
  const radSegs = 20;
  const positions = [];
  const normals = [];
  const indices = [];
  const n = centerPts.length;
  for (let i = 0; i < n; i++) {
    const pPrev = centerPts[Math.max(0, i - 1)];
    const pNext = centerPts[Math.min(n - 1, i + 1)];
    let tx = pNext.x - pPrev.x;
    let tz = pNext.z - pPrev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const nx0 = -tz;
    const nz0 = tx;
    const c = centerPts[i];
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const vx = ca * nx0;
      const vy = sa;
      const vz = ca * nz0;
      positions.push(c.x + mm(tubeR) * vx, c.y + mm(tubeR) * vy, c.z + mm(tubeR) * vz);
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
  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  railGeo.setIndex(indices);
  addMesh(group, railGeo, mats.stainlessSteel, {
    name: 'ssd102_handrail',
    label: 'Additional Handrail (SSD 102-B)',
    dimsMm: `Ø40 × 1.5 thk × ~${Math.round(endXMm - startXMm)} mm (at 850 mm H)`,
    materialName: 'Grade 316 S33 Stainless Steel',
  });

  // Mounting brackets at intermediate posts (~1500mm c/c).
  // End posts receive the R40 return bends directly (SSD 102-B Section A) with no stem rod bracket beneath the elbow.
  for (const px of postXsMm) {
    if (Math.abs(px - startXMm) < 60 || Math.abs(px - endXMm) < 60) continue;

    // 5mm thk stainless backing plate flush on post front face (z = +20..+25) with 2× Ø9 bolt holes
    const backingPlateGeo = createPlateWithHolesGeoZ(40, 70, 5, [
      { x: 0, y: -17.5, r: 4.5 },
      { x: 0, y: 17.5, r: 4.5 },
    ]);
    addMesh(group, backingPlateGeo, mats.stainlessSteel, {
      x: mm(px),
      y: mm(hrY - 55),
      z: mm(22.5),
      name: 'ssd102_backing_plate',
      label: '5 mm S.S. Backing Plate (SSD 102-B)',
      dimsMm: '40 × 70 × 5 mm thk',
      materialName: 'Grade 316 S33 Stainless Steel',
    });
    // 2x M8 countersunk bolts through backing plate & post (Elevation D)
    for (const dy of [-17.5, 17.5]) {
      createCylMm(group, 6.5, 6.5, 4, mats.stainlessSteel, {
        x: mm(px),
        y: mm(hrY - 55 + dy),
        z: mm(27),
        rx: Math.PI / 2,
        name: 'ssd102_m8_bolt',
        label: 'M8 Countersunk S.S. Bolt (SSD 102-B)',
        dimsMm: 'M8 Grade A4-70',
      }, 10);
    }
    // Ø10mm S.S. curved stem rod (horizontal + upward R20 bend embedded cleanly into backing plate & rail underside)
    const stemPts = [
      [px, hrY - 55, 23],
      [px, hrY - 55, hrZ],
      [px, hrY - tubeR + 4, hrZ],
    ];
    const stemPath = makeRoundedBentTubePath(stemPts, 20);
    const stemGeo = new THREE.TubeGeometry(stemPath, 20, mm(5), 12, false);
    addMesh(group, stemGeo, mats.stainlessSteel, {
      name: 'ssd102_stem_rod',
      label: 'Ø10 mm S.S. Support Rod (SSD 102-B)',
      dimsMm: 'Ø10 mm solid rod (R20 bend)',
      materialName: 'Grade 316 S33 Stainless Steel',
    });
  }
}

/**
 * Twin horizontal welded lug bracket with vertical M16×52 S.S. bolt & nylon washer
 * per SSD 141-B Detail 1 / Section C and SSD 143 Detail Y / Plan C-C.
 * Spans z = [postFrontZ .. postFrontZ + gapZ] centered at xMm, yMm.
 */
function addRailPostLugBracket(group, xMm, yMm, postFrontZ, gapZ, mat, mats, drawingRef, { lugWidthX = 90 } = {}) {
  const zMid = postFrontZ + gapZ / 2;
  const tabThk = 10;
  // Upper horizontal tab welded to post front face (40×18 slotted hole for M16 bolt)
  addMesh(group, createPlateWithHolesGeoY(lugWidthX, tabThk, gapZ - 2, [
    { x: 0, z: 1, slotLenX: 40, slotW: 18 },
  ]), mat, {
    x: mm(xMm),
    y: mm(yMm + 8),
    z: mm(postFrontZ + (gapZ - 2) / 2),
    name: 'post_rail_lug_upper',
    label: `Upper Slotted Bracket Lug (${drawingRef})`,
    dimsMm: `${lugWidthX} × ${gapZ - 2} × ${tabThk} mm (40×18 slot)`,
  });
  // Nylon insulating washer separating post lug and rail lug
  createCylMm(group, 15, 15, 3, mats.whiteBand, {
    x: mm(xMm),
    y: mm(yMm + 1.5),
    z: mm(zMid),
    name: 'lug_nylon_washer',
    label: `Nylon Insulating Washer (${drawingRef})`,
  }, 16);
  // Lower horizontal tab welded to rail rear face (Ø18 hole for M16 bolt)
  addMesh(group, createPlateWithHolesGeoY(lugWidthX, tabThk, gapZ - 2, [
    { x: 0, z: -1, r: 9 },
  ]), mat, {
    x: mm(xMm),
    y: mm(yMm - 5),
    z: mm(postFrontZ + gapZ - (gapZ - 2) / 2),
    name: 'post_rail_lug_lower',
    label: `Lower Bracket Lug (${drawingRef})`,
    dimsMm: `${lugWidthX} × ${gapZ - 2} × ${tabThk} mm`,
  });
  // Vertical M16×52 S.S. hex bolt, washer & nut (axis = Y)
  createCylMm(group, 13.8, 13.8, 10, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm + 18),
    z: mm(zMid),
    name: 'rail_m16_head',
    label: `M16×52 S.S. Rail Bolt Head (${drawingRef})`,
    dimsMm: 'M16 × 52 mm (Grade A4-80)',
  }, 6);
  createCylMm(group, 8, 8, 52, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm + 1.5),
    z: mm(zMid),
    name: 'rail_m16_shaft',
    label: `M16×52 S.S. Bolt Shank (${drawingRef})`,
  }, 10);
  createCylMm(group, 13.8, 13.8, 13, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm - 16.5),
    z: mm(zMid),
    name: 'rail_m16_nut',
    label: `M16 S.S. Hex Nut (${drawingRef})`,
  }, 6);
}

/**
 * Adds a horizontal M16×45 bolt + nut + washers along the Z axis connecting gusset plate to UC post flange.
 */
function addHorizontalGussetBolt(group, xMm, yMm, flangeBackZ, gussetFrontZ, mats, label) {
  const lenZ = gussetFrontZ - flangeBackZ + 22;
  const zMid = (flangeBackZ + gussetFrontZ) / 2;
  // Shank spanning both flange and gusset
  createCylMm(group, 8, 8, lenZ, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm),
    z: mm(zMid),
    rx: Math.PI / 2,
    name: 'gusset_bolt_shank',
    label,
    dimsMm: 'M16 × 45 mm (Grade A4-80)',
  }, 10);
  // Head on rear face of UC flange
  createCylMm(group, 13.8, 13.8, 10, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm),
    z: mm(flangeBackZ - 5),
    rx: Math.PI / 2,
    name: 'gusset_bolt_head',
    label,
  }, 6);
  // Washer + hex nut on front face of gusset plate
  createCylMm(group, 16, 16, 3, mats.whiteBand, {
    x: mm(xMm),
    y: mm(yMm),
    z: mm(gussetFrontZ + 1.5),
    rx: Math.PI / 2,
    name: 'gusset_nylon_washer',
    label: 'Nylon Insulating Washer',
  }, 14);
  createCylMm(group, 13.8, 13.8, 13, mats.stainlessSteel, {
    x: mm(xMm),
    y: mm(yMm),
    z: mm(gussetFrontZ + 9.5),
    rx: Math.PI / 2,
    name: 'gusset_bolt_nut',
    label,
  }, 6);
}

/**
 * Steel RHS rail joint (SSD 141-B / SSD 143 Plan of Rail Joint Type I/II/IIIA & Sections G-G/J-J/L-L):
 * Internal solid steel joint block (84×35×410/450/550) + 4 Nos. M24×86 vertical S.S. through-bolts,
 * top washers & hex heads, bottom washers, hex nuts, and projecting threaded stud tails.
 */
function addSteelRailJoint(group, jointXMm, railYMm, railZCenterMm, jointType, mats, drawingRef, rIdx = 0) {
  const gapMm = jointType === 'type1' ? 10 : jointType === 'type2' ? 30 : 50;
  const blockLen = jointType === 'type1' ? 410 : jointType === 'type2' ? 450 : 550;
  const halfGap = gapMm / 2;

  // 4 Nos. M24×86 S.S. bolts: 2 on each rail side at ±(halfGap+60) and ±(halfGap+160)
  const offsets = [
    -(halfGap + 160),
    -(halfGap + 60),
    halfGap + 60,
    halfGap + 160,
  ];
  addMesh(group, createPlateWithHolesGeoY(blockLen, 35, 84, offsets.map((dx) => ({ x: dx, z: 0, r: 14 }))), mats.darkSteel, {
    x: mm(jointXMm),
    y: mm(railYMm),
    z: mm(railZCenterMm),
    name: `joint_block_${rIdx}`,
    label: `Solid Steel Joint Block (${jointType.toUpperCase()}, ${drawingRef})`,
    dimsMm: `${blockLen} × 84 × 35 mm`,
  });

  const rNut = 36 / Math.sqrt(3); // M24 AF 36 mm
  const railHalfH = 25; // 100×50×5 RHS height = 50 mm

  for (const dx of offsets) {
    const bx = jointXMm + dx;
    // Top washer + hex bolt head
    createCylMm(group, 22, 22, 3, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm + railHalfH + 1.5),
      z: mm(railZCenterMm),
      name: `joint_bolt_top_washer_${rIdx}`,
      label: `M24 S.S. Washer (${drawingRef})`,
    }, 16);
    createCylMm(group, rNut, rNut, 15, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm + railHalfH + 3 + 7.5),
      z: mm(railZCenterMm),
      name: `joint_bolt_head_${rIdx}`,
      label: `M24×86 S.S. Rail Joint Bolt (${jointType.toUpperCase()}, ${drawingRef})`,
      dimsMm: 'M24 × 86 mm (Grade A4-80)',
      materialName: 'Stainless Steel Grade A4-80',
    }, 6);
    // Vertical shank through top flange, solid joint block, and bottom flange
    createCylMm(group, 12, 12, 56, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm),
      z: mm(railZCenterMm),
      name: `joint_bolt_shank_${rIdx}`,
      label: `M24×86 Bolt Shank (${drawingRef})`,
    }, 10);
    // Bottom washer + hex nut + projecting threaded tail
    createCylMm(group, 22, 22, 3, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm - railHalfH - 1.5),
      z: mm(railZCenterMm),
      name: `joint_bolt_bot_washer_${rIdx}`,
      label: `M24 S.S. Washer (${drawingRef})`,
    }, 16);
    createCylMm(group, rNut, rNut, 19, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm - railHalfH - 3 - 9.5),
      z: mm(railZCenterMm),
      name: `joint_bolt_nut_${rIdx}`,
      label: `M24 S.S. Hex Nut (${jointType.toUpperCase()}, ${drawingRef})`,
      dimsMm: 'M24 (Grade A4-80)',
      materialName: 'Stainless Steel Grade A4-80',
    }, 6);
    createCylMm(group, 12, 12, 6, mats.stainlessSteel, {
      x: mm(bx),
      y: mm(railYMm - railHalfH - 22 - 3),
      z: mm(railZCenterMm),
      name: `joint_bolt_tail_${rIdx}`,
      label: `M24 Threaded Bolt End (${drawingRef})`,
    }, 10);
  }
}

/**
 * Aluminium elliptical rail joint (SSD 142(1)-C / SSD 144 Elevation Rail Joint Type I/II/IIIA):
 * Internal aluminium splice bar (80×14×580/580/855) + 10 staggered M16 S.S. hex head cap screws
 * & washers driven from the rear C-channel into threaded holes in the splice bar.
 */
function addAlumRailJoint(group, jointXMm, railYMm, railBackZMm, jointType, mats, drawingRef, rIdx = 0) {
  const gapMm = jointType === 'type1' ? 15 : jointType === 'type2' ? 35 : 50;
  const spliceLen = jointType === 'type3a' ? 855 : 580;
  const halfGap = gapMm / 2;
  const firstOff = jointType === 'type3a' ? 75 : 55;
  const pitch = jointType === 'type3a' ? 70 : 40;

  // 80 mm tall × 14 mm thick splice bar seated inside elliptical hollow cavity (behind rear web z=26)
  const spliceHoles = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      spliceHoles.push({
        x: side * (halfGap + firstOff + k * pitch),
        y: k % 2 === 0 ? 16 : -16,
        r: 8.5,
      });
    }
  }
  addMesh(group, createPlateWithHolesGeoZ(spliceLen, 80, 14, spliceHoles), mats.aluminium, {
    x: mm(jointXMm),
    y: mm(railYMm),
    z: mm(railBackZMm + 33),
    name: `alum_splice_bar_${rIdx}`,
    label: `Aluminium Splice Bar (${jointType.toUpperCase()}, ${drawingRef})`,
    dimsMm: `${spliceLen} × 80 × 14 mm (10 threaded M16 holes)`,
    materialName: 'Wrought Aluminium Alloy (BS 1474:1987)',
  });

  // 10 Nos. staggered M16 S.S. hex head cap screws (5 per rail side, alternating y=±16 mm)
  const rHead = 24 / Math.sqrt(3); // M16 AF 24 mm
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const bx = jointXMm + side * (halfGap + firstOff + k * pitch);
      const by = railYMm + (k % 2 === 0 ? 16 : -16);
      // Nylon insulating washer + S.S. washer seated at rear face of rail (z=railBackZMm)
      createCylMm(group, 15, 15, 2.5, mats.whiteBand, {
        x: mm(bx),
        y: mm(by),
        z: mm(railBackZMm - 1.25),
        rx: Math.PI / 2,
        name: `joint_m16_nylon_washer_${rIdx}`,
        label: `Nylon Insulating Washer (${drawingRef})`,
      }, 14);
      createCylMm(group, 14, 14, 3, mats.stainlessSteel, {
        x: mm(bx),
        y: mm(by),
        z: mm(railBackZMm - 4),
        rx: Math.PI / 2,
        name: `joint_m16_washer_${rIdx}`,
        label: `M16 S.S. Washer (${drawingRef})`,
      }, 14);
      // M16 S.S. hex bolt head protruding cleanly from rear C-channel
      createCylMm(group, rHead, rHead, 10, mats.stainlessSteel, {
        x: mm(bx),
        y: mm(by),
        z: mm(railBackZMm - 10.5),
        rx: Math.PI / 2,
        name: `joint_m16_head_${rIdx}`,
        label: `M16 S.S. Rail Joint Cap Screw (${jointType.toUpperCase()}, ${drawingRef})`,
        dimsMm: 'M16 Grade A2-70 / A4-80',
        materialName: 'Stainless Steel Grade A4-80',
      }, 6);
      // M16 shank passing through rear rail flange & into threaded splice bar
      createCylMm(group, 8, 8, 40, mats.stainlessSteel, {
        x: mm(bx),
        y: mm(by),
        z: mm(railBackZMm + 20),
        rx: Math.PI / 2,
        name: `joint_m16_shank_${rIdx}`,
        label: `M16 S.S. Cap Screw Shank (${drawingRef})`,
      }, 10);
    }
  }
}

/**
 * Adds Expamet diamond mesh infill panel (SSD 95 / SSD 99A / SSD 100A) across a vehicle parapet run.
 */
function addVehicleMeshInfillPanel(group, xStartMm, xEndMm, heightMm, zFaceMm, railYsMm, meshMat, frameMat, drawingRef) {
  const lenMm = xEndMm - xStartMm;
  if (lenMm <= 40) return;
  const cxMm = (xStartMm + xEndMm) / 2;
  const frameThick = 10;
  const frameDepth = 25;
  const meshCenterY = 20 + heightMm / 2;

  // PlaneGeometry with UV scaling matched to vertical-LW diamond (~60mm W x 120mm H repeat)
  const planeGeo = new THREE.PlaneGeometry(mm(lenMm), mm(heightMm));
  const uv = planeGeo.attributes.uv;
  const repX = lenMm / 65;
  const repY = heightMm / 130;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
  }
  addMesh(group, planeGeo, meshMat, {
    x: mm(cxMm),
    y: mm(meshCenterY),
    z: mm(zFaceMm + 4),
    name: 'expamet_mesh_infill',
    label: `Expamet Mesh Infill (${drawingRef})`,
    dimsMm: `${Math.round(lenMm)} × ${heightMm} mm (LW Vertical)`,
  });

  // Top & Bottom U-shaped frame edging (10 x 25mm)
  createBoxMm(group, lenMm, frameThick, frameDepth, frameMat, {
    x: mm(cxMm),
    y: mm(20 + heightMm),
    z: mm(zFaceMm + 4),
    name: 'mesh_u_frame_top',
    label: `U-Shaped Frame Edging (${drawingRef})`,
    dimsMm: `${Math.round(lenMm)} × 25 × 10 mm`,
  });
  // Bottom 40x40x4 L-angle rail
  createBoxMm(group, lenMm, 40, 4, frameMat, {
    x: mm(cxMm),
    y: mm(20),
    z: mm(zFaceMm + 16),
    name: 'mesh_bottom_rail_v',
    label: `40×40×4 Bottom Rail (${drawingRef})`,
    dimsMm: `${Math.round(lenMm)} × 40 × 4 mm`,
  });
  createBoxMm(group, lenMm, 4, 40, frameMat, {
    x: mm(cxMm),
    y: mm(2),
    z: mm(zFaceMm + 2),
    name: 'mesh_bottom_rail_h',
    label: `40×40×4 Bottom Rail Flange (${drawingRef})`,
    dimsMm: `${Math.round(lenMm)} × 40 × 4 mm`,
  });
  // Side U-shaped frames
  for (const ex of [xStartMm, xEndMm]) {
    createBoxMm(group, frameThick, heightMm, frameDepth, frameMat, {
      x: mm(ex),
      y: mm(meshCenterY),
      z: mm(zFaceMm + 4),
      name: 'mesh_u_frame_side',
      label: `U-Shaped Side Edging (${drawingRef})`,
      dimsMm: `10 × 25 × ${heightMm} mm`,
    });
  }
  // Intermediate brackets (2x per panel height at 0.25L and 0.75L)
  for (const bx of [xStartMm + lenMm * 0.25, xStartMm + lenMm * 0.75]) {
    for (const ry of railYsMm) {
      createBoxMm(group, 50, 20, 12, frameMat, {
        x: mm(bx),
        y: mm(ry),
        z: mm(zFaceMm - 2),
        name: 'mesh_intermediate_bracket',
        label: `Intermediate Bracket (${drawingRef})`,
        dimsMm: '50 × 20 × 4 mm thk',
      });
    }
    // Ground L-plate Type II at mid/quarter span
    createBoxMm(group, 60, 4, 160, frameMat, {
      x: mm(bx),
      y: mm(2),
      z: mm(zFaceMm - 60),
      name: 'mesh_l_plate',
      label: `L-Plate Fixing (${drawingRef})`,
      dimsMm: '60 × 200 × 4 mm thk',
    });
  }
}

/**
 * Adds a typical concrete vehicle parapet wall profile (for SSD 143 / SSD 144 top rails & SSD 161 Type PEN).
 * Profile sits in YZ plane: traffic face at +Z, bottom at y = -wallHeightMm (below baseplate top y = 0).
 */
function createPENConcreteWallGeo(lengthMm, concreteHeightMm = 800, topThickMm = 370, topSlopePct = 10, chamferMm = 20) {
  // SSD 161(1) / SSD 143 / SSD 144 Section A exact profile:
  // topSlopePct > 0: falls TOWARD traffic (+Z) — e.g. +10% on SSD 161 (rear high at y=0, traffic low at y=-37).
  // topSlopePct < 0: falls AWAY from traffic (-Z) — e.g. -2% on SSD 143/144 (traffic high at y=0, rear low at y=-7.4).
  // Both top corners carry a 20×20 mm chamfer (Section A).
  // Upper straight batter drops 500 mm tapering +53 mm toward traffic; lower kerb slope drops at 210/300 to deck;
  // true circular R250 fillet tangent to both straight slopes.
  const absDrop = (topThickMm * Math.abs(topSlopePct)) / 100;
  const yTopRear = topSlopePct >= 0 ? 0 : -absDrop;
  const yTopFront = topSlopePct >= 0 ? -absDrop : 0;
  const yTopAtZ = (z) => yTopFront + ((yTopRear - yTopFront) * (-z)) / topThickMm;

  const lowerH = Math.max(50, concreteHeightMm - 500);
  const zToe = 53 + lowerH * (210 / 300);
  const rFillet = 250;

  const pA = new THREE.Vector2(0, yTopFront);
  const pB = new THREE.Vector2(53, -500);
  const pC = new THREE.Vector2(zToe, -concreteHeightMm);
  const u = new THREE.Vector2().subVectors(pA, pB).normalize();
  const v = new THREE.Vector2().subVectors(pC, pB).normalize();
  const halfAng = Math.acos(THREE.MathUtils.clamp(u.dot(v), -0.999, 0.999)) / 2;
  const tanDist = rFillet / Math.tan(halfAng);
  const pT1 = pB.clone().addScaledVector(u, tanDist); // upper tangent point on batter
  const pT2 = pB.clone().addScaledVector(v, tanDist); // lower tangent point on kerb slope
  const bis = new THREE.Vector2().addVectors(u, v).normalize();
  const pO = pB.clone().addScaledVector(bis, rFillet / Math.sin(halfAng)); // circle center on traffic side

  let aStart = Math.atan2(pT2.y - pO.y, pT2.x - pO.x);
  let aEnd = Math.atan2(pT1.y - pO.y, pT1.x - pO.x);
  // Shortest arc sweep from T2 up to T1 (clockwise around O on the +Z traffic side)
  let delta = aEnd - aStart;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const c = Math.max(0, Math.min(chamferMm, 40));
  const batterDx = pB.x - pA.x;
  const batterDy = pB.y - pA.y;
  const batterLen = Math.hypot(batterDx, batterDy) || 1;
  const pFrontChamferBot = c > 0
    ? new THREE.Vector2(pA.x + (batterDx / batterLen) * c, pA.y + (batterDy / batterLen) * c)
    : pA.clone();

  const scaled = new THREE.Shape();
  scaled.moveTo(mm(-topThickMm), mm(-concreteHeightMm));
  scaled.lineTo(mm(zToe), mm(-concreteHeightMm));
  scaled.lineTo(mm(pT2.x), mm(pT2.y));
  const arcSegs = 20;
  for (let i = 1; i <= arcSegs; i++) {
    const a = aStart + delta * (i / arcSegs);
    scaled.lineTo(mm(pO.x + rFillet * Math.cos(a)), mm(pO.y + rFillet * Math.sin(a)));
  }
  scaled.lineTo(mm(pFrontChamferBot.x), mm(pFrontChamferBot.y));
  if (c > 0) {
    scaled.lineTo(mm(-c), mm(yTopAtZ(-c)));
    scaled.lineTo(mm(-topThickMm + c), mm(yTopAtZ(-topThickMm + c)));
    scaled.lineTo(mm(-topThickMm), mm(yTopRear - c));
  } else {
    scaled.lineTo(mm(pA.x), mm(pA.y));
    scaled.lineTo(mm(-topThickMm), mm(yTopRear));
  }
  scaled.closePath();

  const rawGeo = new THREE.ExtrudeGeometry(scaled, {
    depth: mm(lengthMm),
    bevelEnabled: false,
  });
  rawGeo.rotateY(-Math.PI / 2);
  rawGeo.translate(mm(lengthMm / 2), 0, 0);
  // Smooth only across the ~1.5° R250 arc steps while keeping top chamfers and wall corners crisp
  const geo = toCreasedNormals(rawGeo, THREE.MathUtils.degToRad(25));
  rawGeo.dispose();
  geo.userData = { pT1, pT2, pO, rFillet, zToe, yTopRear, yTopFront, chamferMm: c, topSlopePct };
  return geo;
}

/**
 * Adds a standard bridge edge concrete plinth (400..600mm wide) under vehicle parapets,
 * with top face at y = 0 and kerb edge facing traffic (+Z).
 */
function addConcretePlinth(group, lengthMm, widthMm, depthMm, mats, { zCenterMm = 0, label = 'Concrete Edge Plinth', materialName = 'Grade 30/20 Concrete Deck Plinth' } = {}) {
  const m = createBoxMm(group, lengthMm, depthMm, widthMm, mats.concreteFooting, {
    x: 0,
    y: mm(-depthMm / 2 - 2),
    z: mm(zCenterMm),
    isFooting: true,
    name: 'concrete_plinth',
    label,
    dimsMm: `${Math.round(lengthMm)} × ${widthMm} × ${depthMm} mm`,
    materialName,
  });
  m.receiveShadow = false;
  m.renderOrder = 2;
  return m;
}

// ============================================================================
// Exported Parapet Model Catalog (HyD Structures Standard Drawings — SSD)
// ============================================================================

export const PARAPET_MODELS = [
  // --------------------------------------------------------------------------
  // 1. SSD 14-F — Pedestrian Parapet Type 2
  // --------------------------------------------------------------------------
  {
    id: 'ssd14_f',
    drawingNo: 'SSD 14-F',
    title: 'Pedestrian Parapet Type 2',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD14-F.pdf',
    description: 'Standard bridge and structure pedestrian parapet with 40×40mm solid square posts, 40×15mm flat perimeter frame (R20 inner corners), Ø16mm vertical infill bars (≤125mm c/c), baseplate mounting (SSD 71-B) and optional Ø40mm stainless steel handrail (SSD 102-B).',
    specs: {
      steel: 'Grade S275J0 (BS EN 10025)',
      fasteners: 'M8 Grade A4-80 S.S. bolts with nylon washers',
      concrete: 'SSD 71-B Baseplate (150×150×15, 4×M12 S.S. bolts)',
      finish: 'Hot-dip galvanized (BS EN ISO 1461) + Paint System',
      notes: '1000mm or 1100mm min height; ≤100mm bottom clearance; ≤110mm clear infill spacing; optional SSD 102-B handrail at 850mm.',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'bayLength', label: 'Bay Length (K)', type: 'range', min: 900, max: 1500, step: 50, default: 1500, unit: 'mm' },
      { key: 'height', label: 'Overall Height (H)', type: 'select', options: [{ value: 1100, label: '1100 mm (Footbridge Standard)' }, { value: 1000, label: '1000 mm (Min Standard)' }], default: 1100 },
      { key: 'includeEndPanel', label: 'Include End Panel (3Q+35)', type: 'toggle', default: true },
      { key: 'baseType', label: 'Base Mounting', type: 'select', options: [{ value: 'baseplate', label: 'Baseplate Mounting (150×150×15)' }, { value: 'embedded', label: 'Embedded Footing' }], default: 'baseplate' },
      { key: 'addHandrail', label: 'Additional Handrail (SSD 102-B)', type: 'toggle', default: false },
      { key: 'finish', label: 'Surface Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }, { value: 'green', label: 'Painted Green (BS 262)' }, { value: 'blue', label: 'Painted Blue' }, { value: 'black', label: 'Painted Black (RAL 9017)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const K = Number(params.bayLength);
      const H = Number(params.height);
      const hasEnd = Boolean(params.includeEndPanel);
      const baseType = params.baseType || 'baseplate';
      const hasHandrail = Boolean(params.addHandrail);

      const innerLen = K - 55;
      const nSpacings = Math.ceil(innerLen / 125);
      const Q = innerLen / nSpacings;
      const endOverhang = hasEnd ? 3 * Q + 35 : 0;
      const totalL = bays * K + endOverhang;
      const startX = -totalL / 2;

      const clearance = 100;
      const frameH = H - clearance;
      const baseTopMm = baseType === 'baseplate' ? 25 : 0;
      const postBotMm = baseType === 'baseplate' ? baseTopMm : -200;
      const postTopMm = H - 35;

      const postXs = [];
      for (let i = 0; i <= bays; i++) {
        const px = startX + i * K;
        postXs.push(px);
        createBoxMm(group, 40, postTopMm - postBotMm, 40, mat, {
          x: mm(px),
          y: mm((postBotMm + postTopMm) / 2),
          name: `main_post_${i}`,
          label: '40×40 Solid Square Main Post (SSD 14-F)',
          dimsMm: `40 × 40 × ${Math.round(postTopMm - postBotMm)} mm`,
        });
        addPedParapetBase(group, px, baseType, mat, mats);

        // 3 Nos. M8 S.S. side bolts per post face
        for (const by of [200, H / 2 + 50, H - 100]) {
          if (i > 0) {
            createCylMm(group, 6.5, 6.5, 10, mats.stainlessSteel, {
              x: mm(px - 36),
              y: mm(by),
              rz: Math.PI / 2,
              name: 'm8_bolt_left',
              label: 'M8 Stainless Steel Bolt & Washer (SSD 14-F)',
              dimsMm: 'M8 (Grade A4-80)',
            }, 8);
          }
          if (i < bays || hasEnd) {
            createCylMm(group, 6.5, 6.5, 10, mats.stainlessSteel, {
              x: mm(px + 36),
              y: mm(by),
              rz: Math.PI / 2,
              name: 'm8_bolt_right',
              label: 'M8 Stainless Steel Bolt & Washer (SSD 14-F)',
              dimsMm: 'M8 (Grade A4-80)',
            }, 8);
          }
        }
      }

      const panelOuterLen = K - 40;
      const frameGeo = createPedPerimeterFrameGeo(panelOuterLen, frameH, 15, 20, 20);
      for (let b = 0; b < bays; b++) {
        const cx = startX + b * K + K / 2;
        addMesh(group, frameGeo, mat, {
          x: mm(cx),
          y: mm(clearance + frameH / 2),
          name: `panel_frame_${b}`,
          label: '40×15 Flat Perimeter Frame (SSD 14-F)',
          dimsMm: `${panelOuterLen} × ${frameH} × 40 mm (R20 inner)`,
        });
        for (let k = 1; k < nSpacings; k++) {
          createCylMm(group, 8, 8, frameH - 15, mat, {
            x: mm(cx - innerLen / 2 + k * Q),
            y: mm(clearance + frameH / 2),
            name: 'infill_bar',
            label: 'Ø16 mm Vertical Infill Bar (SSD 14-F)',
            dimsMm: `Ø16 × ${frameH - 15} mm`,
          }, 12);
        }
      }

      if (hasEnd) {
        const lastPostX = startX + bays * K;
        const endOuterLen = 3 * Q + 15;
        const rEnd = Math.max(20, Q - 15);
        const endFrameGeo = createPedPerimeterFrameGeo(endOuterLen, frameH, 15, 20, rEnd);
        addMesh(group, endFrameGeo, mat, {
          x: mm(lastPostX + 20 + endOuterLen / 2),
          y: mm(clearance + frameH / 2),
          name: 'end_panel_frame',
          label: 'End Panel Frame 3Q+35 (SSD 14-F)',
          dimsMm: `${Math.round(endOuterLen)} × ${frameH} × 40 mm (R=${Math.round(rEnd)})`,
        });
        for (let k = 1; k <= 2; k++) {
          createCylMm(group, 8, 8, frameH - 15, mat, {
            x: mm(lastPostX + 27.5 + k * Q),
            y: mm(clearance + frameH / 2),
            name: 'end_infill_bar',
            label: 'Ø16 mm End Infill Bar',
          }, 12);
        }
      }

      if (hasHandrail) {
        addSSD102Handrail(group, startX, startX + bays * K, postXs, mats);
      }

      return {
        group,
        dimensionsMm: {
          length: totalL + 40,
          width: baseType === 'baseplate' ? (hasHandrail ? 165 : 150) : 40 + (hasHandrail ? 70 : 0),
          height: H,
        },
        summary: `SSD 14-F · ${bays}×${K}mm bays, H=${H}mm · ${baseType === 'baseplate' ? 'SSD 71-B Baseplate' : 'Embedded'}${hasHandrail ? ' + SSD 102-B Handrail' : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 2. SSD 15-E — Pedestrian Parapet Type 3 (with 60×40×4 RHS Top Rail)
  // --------------------------------------------------------------------------
  {
    id: 'ssd15_e',
    drawingNo: 'SSD 15-E',
    title: 'Pedestrian Parapet Type 3',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD15-E.pdf',
    description: 'Structural pedestrian parapet featuring the continuous 60×40×4mm RHS top rail over Type 2 40×15mm flat frames and Ø16mm vertical infill bars, with optional expansion gap insert (Detail 3), baseplate (SSD 71-B), and stainless handrail (SSD 102-B).',
    specs: {
      steel: 'Grade S275J2H RHS / Grade S275J0 Flats (BS EN 10025)',
      topRail: '60×40×4 mm RHS continuous top rail (flush welded end plates)',
      fasteners: 'M8 Grade A4-80 S.S. bolts; 6mm CSK setscrews along top rail',
      finish: 'Hot-dip galvanized (BS EN ISO 1461) + Paint System',
      notes: '1000mm or 1100mm min height; ≤100mm bottom clearance; expansion joints match underlying bridge movement joints.',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'bayLength', label: 'Bay Length (K)', type: 'range', min: 900, max: 1500, step: 50, default: 1500, unit: 'mm' },
      { key: 'height', label: 'Overall Height (H)', type: 'select', options: [{ value: 1100, label: '1100 mm (Footbridge Standard)' }, { value: 1000, label: '1000 mm (Min Standard)' }], default: 1100 },
      { key: 'includeEndPanel', label: 'Include End Panel (3Q+35)', type: 'toggle', default: true },
      { key: 'showExpansionJoint', label: 'Expansion Joint Gap (Detail 3)', type: 'toggle', default: false },
      { key: 'baseType', label: 'Base Mounting', type: 'select', options: [{ value: 'baseplate', label: 'Baseplate Mounting (150×150×15)' }, { value: 'embedded', label: 'Embedded Footing' }], default: 'baseplate' },
      { key: 'addHandrail', label: 'Additional Handrail (SSD 102-B)', type: 'toggle', default: false },
      { key: 'finish', label: 'Surface Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }, { value: 'green', label: 'Painted Green (BS 262)' }, { value: 'black', label: 'Painted Black (RAL 9017)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const K = Number(params.bayLength);
      const H = Number(params.height);
      const hasEnd = Boolean(params.includeEndPanel);
      const hasExpJoint = Boolean(params.showExpansionJoint);
      const baseType = params.baseType || 'baseplate';
      const hasHandrail = Boolean(params.addHandrail);

      const innerLen = K - 55;
      const nSpacings = Math.ceil(innerLen / 125);
      const Q = innerLen / nSpacings;
      const endOverhang = hasEnd ? 3 * Q + 35 : 0;
      const totalL = bays * K + endOverhang;
      const startX = -totalL / 2;

      const clearance = 100;
      const topRailH = 40; // 60 wide (Z) x 40 high (Y)
      const frameTopMm = H - topRailH;
      const frameH = frameTopMm - clearance;
      const baseTopMm = baseType === 'baseplate' ? 25 : 0;
      const postBotMm = baseType === 'baseplate' ? baseTopMm : -200;

      const postXs = [];
      for (let i = 0; i <= bays; i++) {
        const px = startX + i * K;
        postXs.push(px);
        createBoxMm(group, 40, frameTopMm - postBotMm, 40, mat, {
          x: mm(px),
          y: mm((postBotMm + frameTopMm) / 2),
          name: `main_post_${i}`,
          label: '40×40 Solid Square Main Post (SSD 15-E)',
          dimsMm: `40 × 40 × ${Math.round(frameTopMm - postBotMm)} mm`,
        });
        addPedParapetBase(group, px, baseType, mat, mats);

        for (const by of [200, (H - 40) / 2 + 50, H - 140]) {
          if (i > 0) {
            createCylMm(group, 6.5, 6.5, 10, mats.stainlessSteel, {
              x: mm(px - 36),
              y: mm(by),
              rz: Math.PI / 2,
              name: 'm8_bolt_left',
              label: 'M8 Stainless Steel Bolt (SSD 15-E)',
              dimsMm: 'M8 (Grade A4-80)',
            }, 8);
          }
          if (i < bays || hasEnd) {
            createCylMm(group, 6.5, 6.5, 10, mats.stainlessSteel, {
              x: mm(px + 36),
              y: mm(by),
              rz: Math.PI / 2,
              name: 'm8_bolt_right',
              label: 'M8 Stainless Steel Bolt (SSD 15-E)',
              dimsMm: 'M8 (Grade A4-80)',
            }, 8);
          }
        }
      }

      const panelOuterLen = K - 40;
      const frameGeo = createPedPerimeterFrameGeo(panelOuterLen, frameH, 15, 20, 20);
      for (let b = 0; b < bays; b++) {
        const cx = startX + b * K + K / 2;
        addMesh(group, frameGeo, mat, {
          x: mm(cx),
          y: mm(clearance + frameH / 2),
          name: `panel_frame_${b}`,
          label: '40×15 Flat Perimeter Frame (SSD 15-E)',
          dimsMm: `${panelOuterLen} × ${frameH} × 40 mm`,
        });
        for (let k = 1; k < nSpacings; k++) {
          createCylMm(group, 8, 8, frameH - 15, mat, {
            x: mm(cx - innerLen / 2 + k * Q),
            y: mm(clearance + frameH / 2),
            name: 'infill_bar',
            label: 'Ø16 mm Vertical Infill Bar (SSD 15-E)',
          }, 12);
        }
      }

      if (hasEnd) {
        const lastPostX = startX + bays * K;
        const endOuterLen = 3 * Q + 15;
        const rEnd = Math.max(20, Q - 15);
        const endFrameGeo = createPedPerimeterFrameGeo(endOuterLen, frameH, 15, 20, rEnd);
        addMesh(group, endFrameGeo, mat, {
          x: mm(lastPostX + 20 + endOuterLen / 2),
          y: mm(clearance + frameH / 2),
          name: 'end_panel_frame',
          label: 'End Panel Frame 3Q+35 (SSD 15-E)',
        });
        for (let k = 1; k <= 2; k++) {
          createCylMm(group, 8, 8, frameH - 15, mat, {
            x: mm(lastPostX + 27.5 + k * Q),
            y: mm(clearance + frameH / 2),
            name: 'end_infill_bar',
            label: 'Ø16 mm End Infill Bar',
          }, 12);
        }
      }

      // Continuous 60×40×4 RHS Top Rail across posts + panels
      const railStartMm = startX - 20;
      const railEndMm = startX + totalL + (hasEnd ? 0 : 20);
      const railLenMm = railEndMm - railStartMm;
      const railMidX = (railStartMm + railEndMm) / 2;
      const railY = frameTopMm + topRailH / 2;

      if (hasExpJoint && bays >= 2) {
        const gapMm = 25;
        const splitX = startX + K;
        const leftLen = splitX - gapMm / 2 - railStartMm;
        const rightLen = railEndMm - (splitX + gapMm / 2);
        addMesh(group, createHollowRhsGeoX(leftLen, 40, 60, 4), mat, {
          x: mm(railStartMm + leftLen / 2),
          y: mm(railY),
          name: 'top_rail_left',
          label: '60×40×4 RHS Top Rail (SSD 15-E)',
          dimsMm: `${Math.round(leftLen)} × 60 × 40 mm`,
        });
        addMesh(group, createHollowRhsGeoX(rightLen, 40, 60, 4), mat, {
          x: mm(splitX + gapMm / 2 + rightLen / 2),
          y: mm(railY),
          name: 'top_rail_right',
          label: '60×40×4 RHS Top Rail (SSD 15-E)',
          dimsMm: `${Math.round(rightLen)} × 60 × 40 mm`,
        });
        // Solid steel sliding insert spanning the 25mm expansion gap (Detail 3)
        createBoxMm(group, 220, 30, 50, mats.stainlessSteel, {
          x: mm(splitX),
          y: mm(railY),
          name: 'sliding_insert',
          label: 'Solid Steel Sliding Insert (SSD 15-E Detail 3)',
          dimsMm: '220 × 50 × 30 mm (greased)',
          materialName: 'Solid Mild Steel Insert · Well Greased',
        });
      } else {
        addMesh(group, createHollowRhsGeoX(railLenMm, 40, 60, 4), mat, {
          x: mm(railMidX),
          y: mm(railY),
          name: 'top_rail_rhs',
          label: '60×40×4 RHS Continuous Top Rail (SSD 15-E)',
          dimsMm: `${Math.round(railLenMm)} × 60 × 40 mm`,
          materialName: 'Grade S275J2H RHS · Hot-Dip Galvanized',
        });
      }

      if (hasHandrail) {
        addSSD102Handrail(group, startX, startX + bays * K, postXs, mats);
      }

      return {
        group,
        dimensionsMm: {
          length: railLenMm,
          width: baseType === 'baseplate' ? (hasHandrail ? 165 : 150) : 60 + (hasHandrail ? 60 : 0),
          height: H,
        },
        summary: `SSD 15-E · ${bays}×${K}mm bays, H=${H}mm · 60×40×4 RHS Top Rail${hasExpJoint ? ' · Exp. Joint' : ''}${hasHandrail ? ' + SSD 102-B Handrail' : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 3. SSD 141-B — Steel Vehicle Parapet (with SSD 99A / 100A Mesh Infill)
  // --------------------------------------------------------------------------
  {
    id: 'ssd141_b',
    drawingNo: 'SSD 141-B',
    title: 'Steel Vehicle Parapet',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD141B.PDF',
    description: 'Standard Hong Kong 960mm bridge steel vehicle parapet with 120×120×6.3 SHS posts, three 100×50×5 RHS rails on the traffic face, 310×260×25 baseplates (5×M24 S.S. holding down bolts), optional curved CHS end return, and optional Expamet mesh infill (SSD 99A Type A / SSD 100A Type B).',
    specs: {
      steel: 'Grade S275J2H RHS/SHS · S275J2 Plates (BS EN 10025 / 10210)',
      rails: '3× 100×50×5 RHS (lower 240 clr, 270 gap, 300 gap → 960mm H)',
      baseplate: '310×260×25 thk · 5× M24 S.S. bolts (250mm min embed)',
      finish: 'Hot-dip galvanized (BS EN ISO 1461) + Chlorinated Rubber Paint System',
      notes: 'Max post spacing 3000mm; 10–30mm cement/sand bedding; optional SSD 99A (riveted) or SSD 100A (self-tapping) mesh infill.',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 2500, unit: 'mm' },
      { key: 'includeEndDetail', label: 'Curved End Detail (114.3×5 CHS)', type: 'toggle', default: true },
      { key: 'jointType', label: 'Rail Joint Type', type: 'select', options: [{ value: 'none', label: 'Continuous Rails' }, { value: 'type1', label: 'Type I Joint (10mm gap)' }, { value: 'type2', label: 'Type II Joint (30mm gap, ±25mm)' }, { value: 'type3a', label: 'Type IIIA Joint (50mm gap, ±40mm)' }], default: 'none' },
      { key: 'meshInfill', label: 'Mesh Infill', type: 'select', options: [{ value: 'none', label: 'None' }, { value: 'ssd99a', label: 'SSD 99A — Type A (Riveted Expamet)' }, { value: 'ssd100a', label: 'SSD 100A — Type B (Self-Tapping)' }], default: 'none' },
      { key: 'finish', label: 'Surface Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }, { value: 'green', label: 'Painted Green (BS 262)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const hasEnd = Boolean(params.includeEndDetail);
      const jointType = params.jointType || 'none';
      const meshInfill = params.meshInfill || 'none';

      const beddingH = 20;
      const bpH = 25;
      const bpTopY = beddingH + bpH; // 45mm above plinth top y=0
      const postH = 960; // top of post cap above baseplate top (per Section A: 265+320+350+25 = 960)
      const railYs = [bpTopY + 265, bpTopY + 585, bpTopY + 935]; // centers of 50mm high rails (240..290, 560..610, 910..960)
      const postFrontZ = 60; // 120×120×6.3 SHS spans z=[-60..+60]
      const bracketGapZ = 56; // 156 (post front face to traffic face) - 100 (rail depth) = 56mm bracket space
      const railZCenter = postFrontZ + bracketGapZ + 50; // +166 (traffic face = +216)

      const endOverhang = hasEnd ? 750 : 400;
      const leftOverhang = 400;
      const spanLen = bays * S;
      const startX = -spanLen / 2;
      const railStartX = startX - leftOverhang;
      const railEndX = startX + spanLen + endOverhang;
      const totalL = railEndX - railStartX;

      // Posts + 310×260×25 baseplates + 5×M24 S.S. bolts (Section B)
      const boltCoords = [
        [-120, -90],
        [120, -90],
        [-120, 100],
        [0, 100],
        [120, 100],
      ];
      // Base plate & anchor plate centered at z=+5mm, so local hole z = bz - 5
      // Section B: 5 Nos. Ø32 bolt holes + Ø50 hole centered on post CL (world z=0 -> local z=-5)
      const basePlateGeo = createPlateWithHolesGeoY(310, bpH, 260, [
        ...boltCoords.map(([bx, bz]) => ({ x: bx, z: bz - 5, r: 16 })),
        { x: 0, z: -5, r: 25 }, // Ø50 central grout hole (SSD 141-B Section B)
      ]);
      const anchorPlateGeo = createPlateWithHolesGeoY(310, 6, 260, [
        ...boltCoords.map(([bx, bz]) => ({ x: bx, z: bz - 5, r: 16 })),
        { x: 0, z: 0, r: 50 }, // Ø100 central hole (SSD 141-B Section A)
      ]);
      for (let i = 0; i <= bays; i++) {
        const px = startX + i * S;
        // 120×120×6.3 SHS post
        createBoxMm(group, 120, postH - 6, 120, mat, {
          x: mm(px),
          y: mm(bpTopY + (postH - 6) / 2),
          name: `parapet_post_${i}`,
          label: '120×120×6.3 SHS Parapet Post (SSD 141-B)',
          dimsMm: `120 × 120 × ${postH} mm`,
          materialName: 'Grade S275J2H SHS · Hot-Dip Galvanized',
        });
        // 120×120×6 top cap plate
        createBoxMm(group, 120, 6, 120, mat, {
          x: mm(px),
          y: mm(bpTopY + postH - 3),
          name: `post_cap_${i}`,
          label: '120×120×6 Top Cap Plate',
          dimsMm: '120 × 120 × 6 mm thk',
        });
        // Bedding mortar (follows 310(X) × 260(Z) centered at z=+5mm per Section B)
        createBoxMm(group, 330, beddingH, 280, mats.mortarBed, {
          x: mm(px),
          y: mm(beddingH / 2),
          z: mm(5),
          name: `bedding_${i}`,
          label: 'Cement/Sand Grout Bedding (SSD 141-B)',
          dimsMm: '330 × 280 × 20 mm (10–30 mm spec)',
        });
        // 310(X) × 260(Z) × 25 baseplate (Section B: 35|120|120|35 along X; 35|90|100|35 along Z -> z=[-125..+135])
        addMesh(group, basePlateGeo, mat, {
          x: mm(px),
          y: mm(beddingH + bpH / 2),
          z: mm(5),
          name: `base_plate_${i}`,
          label: '310×260×25 Steel Base Plate (SSD 141-B Section B)',
          dimsMm: '310 × 260 × 25 mm thk',
        });
        // 5 Nos. M24 S.S. holding down bolts (Section B: 2 rear at z=-90, 3 front at z=+100)
        for (const [bx, bz] of boltCoords) {
          addAnchorBoltSet(group, px + bx, bz, bpTopY, bpTopY + 253, 24, mats, {
            label: 'M24 Holding Down Bolt (SSD 141-B Section B)',
            anchorPlateBottomY: -253,
          });
        }
        // Anchor plate embedded 250 min below plinth top (310×260×6 centered at z=+5)
        addMesh(group, anchorPlateGeo, mats.galvanizedSteel, {
          x: mm(px),
          y: mm(-250),
          z: mm(5),
          isFooting: true,
          name: `anchor_plate_${i}`,
          label: '310×260×6 Anchor Plate (SSD 141-B)',
          dimsMm: '310 × 260 × 6 mm thk',
        });
        // Twin horizontal welded lug brackets + vertical M16×52 S.S. bolt (Detail 1 & Section C)
        for (const ry of railYs) {
          addRailPostLugBracket(group, px, ry, postFrontZ, bracketGapZ, mat, mats, 'SSD 141-B Detail 1', {
            lugWidthX: 90,
          });
        }
      }

      // 3 Nos. 100×50×5 RHS Parapet Rails (optional joint gap at mid-span)
      const hasJoint = jointType !== 'none' && bays >= 1;
      const gapMm = jointType === 'type1' ? 10 : jointType === 'type2' ? 30 : jointType === 'type3a' ? 50 : 0;
      const jointX = startX + S / 2; // mid-bay (always clear of posts for S=1000..3000)
      const lastPostX = startX + spanLen;
      const chsRadiusMm = 57.15; // 114.3 mm OD CHS
      // Per PLAN OF END DETAIL: 750 mm from last post CL to outer face of 114.3×5 CHS
      const chsCenterX = lastPostX + endOverhang - chsRadiusMm;
      const straightEndX = hasEnd ? lastPostX : railEndX;
      const straightTotalL = straightEndX - railStartX;

      for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
        const ry = railYs[rIdx];
        if (hasJoint) {
          const leftLen = jointX - gapMm / 2 - railStartX;
          const rightLen = straightEndX - (jointX + gapMm / 2);
          addMesh(group, createHollowRhsGeoX(leftLen, 50, 100, 5), mat, {
            x: mm(railStartX + leftLen / 2),
            y: mm(ry),
            z: mm(railZCenter),
            name: `rail_${rIdx}_left`,
            label: '100×50×5 RHS Parapet Rail (SSD 141-B)',
            dimsMm: `${Math.round(leftLen)} × 100 × 50 mm`,
          });
          addMesh(group, createHollowRhsGeoX(rightLen, 50, 100, 5), mat, {
            x: mm(jointX + gapMm / 2 + rightLen / 2),
            y: mm(ry),
            z: mm(railZCenter),
            name: `rail_${rIdx}_right`,
            label: '100×50×5 RHS Parapet Rail (SSD 141-B)',
            dimsMm: `${Math.round(rightLen)} × 100 × 50 mm`,
          });
          // Internal solid steel joint block + 4× M24×86 S.S. bolts, washers & hex nuts
          addSteelRailJoint(group, jointX, ry, railZCenter, jointType, mats, 'SSD 141-B', rIdx);
        } else {
          addMesh(group, createHollowRhsGeoX(straightTotalL, 50, 100, 5), mat, {
            x: mm((railStartX + straightEndX) / 2),
            y: mm(ry),
            z: mm(railZCenter),
            name: `rail_${rIdx}`,
            label: '100×50×5 RHS Parapet Rail (SSD 141-B)',
            dimsMm: `${Math.round(straightTotalL)} × 100 × 50 mm`,
          });
        }
      }

      // Optional curved end detail (PLAN OF END DETAIL: rails curve rearward over 750mm into 114.3×5 CHS on post CL z=0)
      if (hasEnd) {
        const endDxMm = chsCenterX - lastPostX;
        const curvedGeo = createCurvedRhsGeoXZ(endDxMm, railZCenter, 0, 50, 100, 9);
        const { rMm, zcMm, thetaEnd } = curvedGeo.userData;
        const drainArcDistMm = 72; // just outside CHS outer wall
        const tDrain = Math.max(0, thetaEnd - drainArcDistMm / rMm);
        const drainLz = 30;
        const drainX = lastPostX + (rMm + drainLz) * Math.sin(tDrain);
        const drainZ = zcMm + (rMm + drainLz) * Math.cos(tDrain);

        for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
          const ry = railYs[rIdx];
          addMesh(group, curvedGeo, mat, {
            x: mm(lastPostX),
            y: mm(ry),
            z: 0,
            name: `end_curved_rail_${rIdx}`,
            label: 'Curved 100×50×5 RHS End Return (SSD 141-B)',
            dimsMm: `100 × 50 × 5 thk · R=${Math.round(rMm)} mm`,
            materialName: 'Grade S275J2H RHS · Curved End Return',
          });
          // 12 mm dia drain hole on underside near CHS end pipe
          createCylMm(group, 6, 6, 1.5, mats.darkSteel, {
            x: mm(drainX),
            y: mm(ry - 25.1),
            z: mm(drainZ),
            name: `end_drain_hole_${rIdx}`,
            label: 'Ø12 Drain Hole at End of Rail (SSD 141-B)',
            dimsMm: 'Ø12 mm',
          }, 12);
        }

        createCylMm(group, chsRadiusMm, chsRadiusMm, railYs[2] - railYs[0] + 50, mat, {
          x: mm(chsCenterX),
          y: mm((railYs[0] + railYs[2]) / 2),
          z: 0,
          name: 'end_chs_pipe',
          label: '114.3×5 CHS End Return Pipe (SSD 141-B)',
          dimsMm: `Ø114.3 × 5 thk × ${railYs[2] - railYs[0] + 50} mm`,
        }, 24);
        // Welded 5mm end caps
        for (const ey of [railYs[0] - 25, railYs[2] + 25]) {
          createCylMm(group, chsRadiusMm, chsRadiusMm, 5, mat, {
            x: mm(chsCenterX),
            y: mm(ey),
            z: 0,
            name: 'end_chs_cap',
            label: '5 mm End Cap Plate',
          }, 24);
        }
      }

      // Optional Expamet Mesh Infill (SSD 99A Type A or SSD 100A Type B)
      if (meshInfill !== 'none') {
        const ref = meshInfill === 'ssd99a' ? 'SSD 99A' : 'SSD 100A';
        const meshMat = mats.expametGalv;
        for (let b = 0; b < bays; b++) {
          const bx0 = startX + b * S + 15;
          const bx1 = startX + (b + 1) * S - 15;
          addVehicleMeshInfillPanel(group, bx0, bx1, 950, postFrontZ + bracketGapZ + 100, railYs, meshMat, mat, ref);
        }
      }

      // Concrete edge plinth (400mm min wide, 250+ embedment depth, aligned with traffic face)
      addConcretePlinth(group, totalL + (hasEnd ? 450 : 300), 420, 320, mats, {
        zCenterMm: 10,
        label: 'Concrete Edge Plinth (≥400 mm wide, SSD 141-B)',
      });

      return {
        group,
        dimensionsMm: { length: totalL, width: 420, height: bpTopY + postH },
        summary: `SSD 141-B · ${bays}×${S}mm bays · 3×100×50×5 RHS${hasEnd ? ' · Curved CHS End' : ''}${hasJoint ? ` · ${jointType.toUpperCase()} Joint` : ''}${meshInfill !== 'none' ? ` + ${meshInfill.toUpperCase()} Mesh` : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 4. SSD 142(1)-C / 142(2)-A — Aluminium Vehicle Parapet (with SSD 95 Mesh)
  // --------------------------------------------------------------------------
  {
    id: 'ssd142_c',
    drawingNo: 'SSD 142(1)-C',
    title: 'Aluminium Vehicle Parapet',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD142(1)C.PDF',
    description: 'Wrought aluminium alloy (BS 1474:1987) 950mm vehicle parapet featuring exact elliptical hollow rails (x²/48² + y²/120² = 1), tapered aluminium I-section posts with lower web stiffener plate, 94×30×6 spacer blocks, clamp bars, optional inclined struts (SSD 142(2)-A), and optional Expamet aluminium mesh infill (SSD 95).',
    specs: {
      material: 'Wrought Aluminium Alloy (BS 1474:1987, 220 N/mm² 0.2% proof)',
      rails: '3× Elliptical Hollow Section (120×96 mm, Eq.1: x²/48²+y²/120²=1)',
      posts: 'Tapered Aluminium I-Section (80mm top depth, 190mm web plate)',
      baseplate: '310×272×25 thk Aluminium · 5× M24 S.S. bolts (250mm embed)',
      notes: 'Max post spacing 3000mm; nylon insulating washers at all S.S./Alum interfaces; optional SSD 95 mesh infill (937.5mm frame height).',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 2500, unit: 'mm' },
      { key: 'inclinedStruts', label: 'Inclined Bracing Struts (SSD 142(2)-A)', type: 'toggle', default: false },
      { key: 'jointType', label: 'Rail Joint Type', type: 'select', options: [{ value: 'none', label: 'Continuous Rails' }, { value: 'type1', label: 'Type I Joint (15mm gap)' }, { value: 'type2', label: 'Type II Joint (35mm gap, ±25mm)' }, { value: 'type3a', label: 'Type IIIA Joint (50mm gap, ±40mm)' }], default: 'none' },
      { key: 'meshInfill', label: 'Aluminium Mesh Infill (SSD 95)', type: 'toggle', default: false },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const alum = mats.aluminium;
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const hasStruts = Boolean(params.inclinedStruts);
      const jointType = params.jointType || 'none';
      const hasMesh = Boolean(params.meshInfill);

      const beddingH = 20;
      const bpH = 25;
      const bpTopY = beddingH + bpH;
      const postH = 925; // top of post at 950mm above bedding top
      const railYs = [bpTopY + 285, bpTopY + 585, bpTopY + 900]; // 285 + 300 + 315 (+ 50 = 950)
      const postFrontZ = 68; // base twin legs span z=[-68..+68] (136mm deep per Elevation F)
      const spacerD = 30; // 94x30x6 hollow spacer block (Detail 3)
      const railBackZ = postFrontZ + spacerD; // +98
      const trafficFaceZ = railBackZ + 120; // +218 (150mm forward of post front face!)

      const leftOverhang = 400;
      const rightOverhang = 400;
      const spanLen = bays * S;
      const startX = -spanLen / 2;
      const railStartX = startX - leftOverhang;
      const railEndX = startX + spanLen + rightOverhang;
      const totalL = railEndX - railStartX;

      for (let i = 0; i <= bays; i++) {
        const px = startX + i * S;

        // Tapered Aluminium I-section post (136mm base depth tapering to 80mm top depth; 160mm flange width)
        const uc = createTaperedUCGeoY(postH, 160, 136, 80, 12, 10, postFrontZ);
        addMesh(group, uc.frontFlange, alum, {
          x: mm(px),
          y: mm(bpTopY),
          name: `alum_post_ff_${i}`,
          label: 'Tapered Aluminium I-Section Post (SSD 142(1)-C)',
          dimsMm: `160 × 136→80 × ${postH} mm`,
        });
        addMesh(group, uc.webGeo, alum, {
          x: mm(px),
          y: mm(bpTopY),
          name: `alum_post_web_${i}`,
          label: 'Tapered Aluminium Post Web',
        });
        addMesh(group, uc.rearFlange, alum, {
          x: mm(px),
          y: mm(bpTopY),
          name: `alum_post_rf_${i}`,
          label: 'Tapered Aluminium Post Rear Flange',
        });

        // Twin vertical base socket legs (Elevation G: 18mm thick each, 18mm gap -> x=±18mm, 190mm tall, 136mm deep along Z)
        for (const lx of [-18, 18]) {
          createBoxMm(group, 18, 190, 136, alum, {
            x: mm(px + lx),
            y: mm(bpTopY + 95),
            z: 0,
            name: `base_socket_leg_${i}`,
            label: '18 mm Twin Base Socket Leg (Elev. G)',
            dimsMm: '18 × 136 × 190 mm',
          });
        }
        // 4× M24 S.S. cross-bolts running along X through the twin base legs (Elevation F)
        for (const bz of [-38, 38]) {
          for (const by of [bpTopY + 30, bpTopY + 160]) {
            createCylMm(group, 12, 12, 74, mats.stainlessSteel, {
              x: mm(px),
              y: mm(by),
              z: mm(bz),
              rz: Math.PI / 2,
              name: 'post_m24_cross_bolt',
              label: 'M24 S.S. Cross-Bolt & Nut (Elev. F)',
              dimsMm: 'M24 (4 Nos. along X)',
            }, 6);
          }
        }

        // Bedding mortar + 272(X) × 310(Z) × 25 aluminium baseplate (Plan of Base Plate)
        createBoxMm(group, 292, beddingH, 330, mats.mortarBed, {
          x: mm(px),
          y: mm(beddingH / 2),
          name: `bedding_${i}`,
          label: 'Cement/Sand Grout Bedding (SSD 142(1)-C)',
          dimsMm: '292 × 330 × 20 mm',
        });
        // 5× M24 S.S. holding down bolts (Plan of Base Plate: 36|100|100|36 along X; 36|238|36 along Z)
        // Rear row (z=-119): 2 bolts at x=±100; Front row (z=+119): 3 bolts at x=-100, 0, +100
        const boltCoords = [
          [-100, -119],
          [100, -119],
          [-100, 119],
          [0, 119],
          [100, 119],
        ];
        const boltHoles = boltCoords.map(([bx, bz]) => ({ x: bx, z: bz, r: 13 })); // 5 Nos. Ø26 holes (Plan of Base Plate)
        addMesh(group, createPlateWithHolesGeoY(272, bpH, 310, boltHoles), alum, {
          x: mm(px),
          y: mm(beddingH + bpH / 2),
          name: `base_plate_${i}`,
          label: '272×310×25 Aluminium Base Plate (Plan of Base Plate)',
          dimsMm: '272 × 310 × 25 mm thk',
        });
        for (const [bx, bz] of boltCoords) {
          addAnchorBoltSet(group, px + bx, bz, bpTopY, bpTopY + 253, 24, mats, {
            label: 'M24 Holding Down Bolt (SSD 142(1)-C)',
            anchorPlateBottomY: -253,
          });
        }
        addMesh(group, createPlateWithHolesGeoY(272, 6, 310, [
          ...boltHoles,
          { x: 0, z: 0, r: 50 }, // Ø100 central hole (Elevation B)
        ]), mats.galvanizedSteel, {
          x: mm(px),
          y: mm(-250),
          isFooting: true,
          name: `anchor_plate_${i}`,
          label: '272×310×6 M.S. Anchor Plate',
          dimsMm: '272 × 310 × 6 mm thk',
        });

        // Exact Detail 3 twin-chamber 94×30×6×156 aluminium hollow section + Elevation J 42×19×160 clamp bars + 4×M12 S.S. cap screws
        const spacerGeo = createAlumSpacerSectionGeoX(156);
        const clampBarGeo = createAlumClampBarGeoX(160);
        for (const ry of railYs) {
          addMesh(group, spacerGeo, alum, {
            x: mm(px),
            y: mm(ry),
            z: mm(postFrontZ),
            name: 'rail_spacer_hollow',
            label: '94×30×6×156 Aluminium Hollow Section (Detail 3)',
            dimsMm: '156 × 30 × 94 mm (6 thk twin-chamber, central web)',
            materialName: 'Wrought Aluminium Alloy (BS 1474:1987)',
          });
          // 2× stepped dovetail rail clamp bars (Elevation J: 42×19, 160mm long) mirrored symmetrically across y=0 inside rail rear groove
          for (const dy of [-21, 21]) {
            addMesh(group, clampBarGeo, alum, {
              x: mm(px),
              y: mm(ry + dy),
              z: mm(railBackZ),
              rz: dy < 0 ? Math.PI : 0,
              name: 'rail_clamp_bar',
              label: 'Aluminium Rail Clamp Bar (Elevation J)',
              dimsMm: '160 × 19 × 42 mm (approx. 1.5 kg/m)',
              materialName: 'Wrought Aluminium Alloy (BS 1474:1987)',
            });
          }
          // Exact Section C + Clamp Bar Elevation: 4 Nos. M12 S.S. hex head cap screws (x=±55, y=±21)
          for (const bx of [-55, 55]) {
            for (const dy of [-21, 21]) {
              // Nylon insulating washer on rear face of post front flange (z = postFrontZ - 12)
              createCylMm(group, 12, 12, 2.5, mats.whiteBand, {
                x: mm(px + bx),
                y: mm(ry + dy),
                z: mm(postFrontZ - 13.25),
                rx: Math.PI / 2,
                name: 'm12_nylon_washer',
                label: 'Nylon Insulating Washer (Note 7)',
              }, 14);
              // S.S. hex bolt head on rear face of flange
              createCylMm(group, 10.4, 10.4, 8, mats.stainlessSteel, {
                x: mm(px + bx),
                y: mm(ry + dy),
                z: mm(postFrontZ - 18.5),
                rx: Math.PI / 2,
                name: 'rail_m12_cap_screw',
                label: 'M12 S.S. Hex Head Cap Screw (Detail 3 / Section C)',
                dimsMm: 'M12 × 61 mm (4 Nos., 110 c/c × 42 c/c)',
              }, 6);
              // Shank spanning flange (12) + twin-chamber spacer (30) + into clamp bar (19)
              createCylMm(group, 6, 6, 60, mats.stainlessSteel, {
                x: mm(px + bx),
                y: mm(ry + dy),
                z: mm(postFrontZ + 18),
                rx: Math.PI / 2,
                name: 'rail_m12_shank',
                label: 'M12 S.S. Cap Screw Shank (Detail 3)',
              }, 10);
            }
          }
        }
      }

      // 3 Nos. exact elliptical wrought aluminium parapet rails (optional mid-bay joint Type I/II/IIIA)
      const hasJoint = jointType !== 'none' && bays >= 1;
      const gapMm = jointType === 'type1' ? 15 : jointType === 'type2' ? 35 : jointType === 'type3a' ? 50 : 0;
      const jointX = startX + S / 2;
      if (hasJoint) {
        const leftLen = jointX - gapMm / 2 - railStartX;
        const rightLen = railEndX - (jointX + gapMm / 2);
        const leftGeo = createAlumEllipticalRailGeoX(leftLen);
        const rightGeo = createAlumEllipticalRailGeoX(rightLen);
        for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
          const ry = railYs[rIdx];
          addMesh(group, leftGeo, alum, {
            x: mm(railStartX + leftLen / 2),
            y: mm(ry),
            z: mm(railBackZ),
            name: `alum_elliptical_rail_${rIdx}_left`,
            label: 'Elliptical Aluminium Parapet Rail (SSD 142(1)-C)',
            dimsMm: `${Math.round(leftLen)} × 120 × 96 mm`,
            materialName: 'Wrought Aluminium Alloy (BS 1474:1987, ~5.5 kg/m)',
          });
          addMesh(group, rightGeo, alum, {
            x: mm(jointX + gapMm / 2 + rightLen / 2),
            y: mm(ry),
            z: mm(railBackZ),
            name: `alum_elliptical_rail_${rIdx}_right`,
            label: 'Elliptical Aluminium Parapet Rail (SSD 142(1)-C)',
            dimsMm: `${Math.round(rightLen)} × 120 × 96 mm`,
            materialName: 'Wrought Aluminium Alloy (BS 1474:1987, ~5.5 kg/m)',
          });
          addAlumRailJoint(group, jointX, ry, railBackZ, jointType, mats, 'SSD 142(1)-C', rIdx);
        }
      } else {
        const railGeo = createAlumEllipticalRailGeoX(totalL);
        for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
          addMesh(group, railGeo, alum, {
            x: mm((railStartX + railEndX) / 2),
            y: mm(railYs[rIdx]),
            z: mm(railBackZ),
            name: `alum_elliptical_rail_${rIdx}`,
            label: 'Elliptical Aluminium Parapet Rail (SSD 142(1)-C)',
            dimsMm: `${Math.round(totalL)} × 120 × 96 mm (Eq.1: x²/48²+y²/120²=1)`,
            materialName: 'Wrought Aluminium Alloy (BS 1474:1987, ~5.5 kg/m)',
          });
        }
      }

      // Optional SSD 142(2)-A Inclined Bracing Struts (100×100×5 SHS)
      if (hasStruts && bays >= 1) {
        const strutStart = new THREE.Vector3(mm(startX + 40), mm(bpTopY + postH - 120), mm(-20));
        const strutEnd = new THREE.Vector3(mm(startX + Math.min(900, S * 0.45)), mm(bpTopY + 30), mm(-20));
        const dir = new THREE.Vector3().subVectors(strutEnd, strutStart);
        const strutLen = dir.length();
        const mid = new THREE.Vector3().addVectors(strutStart, strutEnd).multiplyScalar(0.5);
        const strutGeo = new THREE.BoxGeometry(strutLen, mm(100), mm(100));
        const mesh = addMesh(group, strutGeo, mats.galvanizedSteel, {
          x: mid.x,
          y: mid.y,
          z: mid.z,
          name: 'inclined_strut',
          label: '100×100×5 SHS Inclined Strut (SSD 142(2)-A)',
          dimsMm: `100 × 100 × ${Math.round(strutLen * 1000)} mm`,
          materialName: 'Grade S355J0H Steel · Hot-Dip Galvanized',
        });
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
      }

      // Optional SSD 95 Expamet Aluminium Mesh Infill
      if (hasMesh) {
        for (let b = 0; b < bays; b++) {
          const bx0 = startX + b * S + 15;
          const bx1 = startX + (b + 1) * S - 15;
          addVehicleMeshInfillPanel(group, bx0, bx1, 937.5, trafficFaceZ, railYs, mats.expametAlum, alum, 'SSD 95');
        }
      }

      addConcretePlinth(group, totalL + 300, 450, 320, mats, {
        zCenterMm: -10,
        label: 'Concrete Edge Plinth (≥450 mm wide, SSD 142(1)-C)',
      });

      return {
        group,
        dimensionsMm: { length: totalL, width: 450, height: bpTopY + postH + 25 },
        summary: `SSD 142(1)-C · ${bays}×${S}mm bays · 3× Elliptical Alum Rails (120×96mm)${hasStruts ? ' + Strut' : ''}${hasMesh ? ' + SSD 95 Mesh' : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 5. SSD 143 — Steel Top Rail for Concrete Vehicle Parapet
  // --------------------------------------------------------------------------
  {
    id: 'ssd143',
    drawingNo: 'SSD 143',
    title: 'Steel Top Rail for Concrete Vehicle Parapet',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD143.PDF',
    description: '300mm steel top rail assembly mounted atop a concrete vehicle parapet, featuring 90×50×5 RHS posts, 100×50×5 RHS horizontal rail flush with the traffic face, 180×160×25 baseplates (4×M16 S.S. anchor bolts), and optional monolithic concrete end block (300mm flat + 2800mm ramp).',
    specs: {
      steel: 'Grade S275J2H RHS · Hot-Dip Galvanized (BS EN ISO 1461)',
      rail: '100×50×5 RHS (CL at 275mm, top at 300mm above concrete parapet)',
      baseplate: '180×160×25 thk · 4× M16 S.S. bolts (180mm min embed)',
      notes: 'Max post spacing 3000mm; rail end sealed with 10mm welded plate abutting a raised concrete end block (300mm flat + 2800mm ramp).',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 2500, unit: 'mm' },
      { key: 'includeSlopedEnd', label: 'Concrete End Block (300+2800mm)', type: 'toggle', default: true },
      { key: 'jointType', label: 'Rail Joint Type', type: 'select', options: [{ value: 'none', label: 'Continuous Rail' }, { value: 'type1', label: 'Type I Joint (10mm gap)' }, { value: 'type2', label: 'Type II Joint (30mm gap, ±25mm)' }, { value: 'type3a', label: 'Type IIIA Joint (50mm gap, ±40mm)' }], default: 'none' },
      { key: 'showConcreteWall', label: 'Show Concrete Parapet Base', type: 'toggle', default: true },
      { key: 'finish', label: 'Surface Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const hasEnd = Boolean(params.includeSlopedEnd);
      const jointType = params.jointType || 'none';
      const showWall = Boolean(params.showConcreteWall);

      const wallH = showWall ? 800 : 0;
      const beddingH = 12;
      const bpH = 25;
      const bpTopY = wallH + beddingH + bpH;
      const postH = 255; // bpTopY (wallH+40) + 255 + 5 cap plate = wallH + 300mm exact!
      const railH = 50;
      const railDepth = 100;
      const railCL = wallH + 275; // 250..300mm above concrete top, flush w/ post top
      const postFrontZ = 25; // 90(X)×50(Z) RHS post spans z=[-25..+25]
      const bracketGapZ = 55; // twin lug bracket gap (Plan C-C / Detail Y)
      const railCenterZ = postFrontZ + bracketGapZ + railDepth / 2; // +130 (traffic face = +180)

      const endFlatLen = 300;
      const endRampLen = 2800;
      const endJointGap = 25;
      const realEndLen = hasEnd ? endJointGap + endFlatLen + endRampLen : 0;
      const leftOverhang = 300;
      const spanLen = bays * S;
      const startX = -(spanLen + realEndLen) / 2;
      const railStartX = startX - leftOverhang;
      const railFlatEndX = startX + spanLen + 300; // steel rail stops 300mm past last post CL
      const totalRailEndX = hasEnd ? railFlatEndX + realEndLen : railFlatEndX;
      const totalL = totalRailEndX - railStartX;

      const ssd143BoltHoles = [
        { x: -66, z: -56, r: 10 },
        { x: 66, z: -56, r: 10 },
        { x: -66, z: 56, r: 10 },
        { x: 66, z: 56, r: 10 },
      ];
      const ssd143BasePlateGeo = createPlateWithHolesGeoY(180, bpH, 160, [
        ...ssd143BoltHoles,
        { x: 0, z: 0, r: 12.5 }, // Ø25 central grout hole (SSD 143 Section B-B)
      ]);
      const ssd143AnchorPlateGeo = createPlateWithHolesGeoY(180, 6, 160, [
        ...ssd143BoltHoles,
        { x: 0, z: 0, r: 25 }, // Ø50 central hole (SSD 143 Section A-A)
      ]);
      for (let i = 0; i <= bays; i++) {
        const px = startX + i * S;
        createBoxMm(group, 90, postH, 50, mat, {
          x: mm(px),
          y: mm(bpTopY + postH / 2),
          name: `top_rail_post_${i}`,
          label: '90×50×5 RHS Parapet Post (SSD 143)',
          dimsMm: `90 × 50 × ${postH} mm`,
        });
        createBoxMm(group, 90, 5, 50, mat, {
          x: mm(px),
          y: mm(bpTopY + postH + 2.5),
          name: `post_cap_${i}`,
          label: '90×50×5 Welded Top Plate',
        });
        const bedSink = showWall ? 6 : 0;
        createBoxMm(group, 200, beddingH + bedSink, 180, mats.mortarBed, {
          x: mm(px),
          y: mm(wallH + (beddingH - bedSink) / 2),
          name: `bedding_${i}`,
          label: 'Grout Bedding (10–30 mm, SSD 143)',
        });
        // Section B-B: 180(X) × 160(Z) × 25 thk baseplate
        addMesh(group, ssd143BasePlateGeo, mat, {
          x: mm(px),
          y: mm(wallH + beddingH + bpH / 2),
          name: `base_plate_${i}`,
          label: '180×160×25 Steel Base Plate (SSD 143 Section B-B)',
          dimsMm: '180 × 160 × 25 mm thk',
        });
        // Section B-B: 4× M16 S.S. bolts (24|132|24 along X -> ±66; 24|56|56|24 along Z -> ±56)
        for (const bx of [-66, 66]) {
          for (const bz of [-56, 56]) {
            addAnchorBoltSet(group, px + bx, bz, bpTopY, bpTopY - (wallH - 183), 16, mats, {
              label: 'M16 Holding Down Bolt (SSD 143 Section B-B)',
              anchorPlateBottomY: wallH - 183,
            });
          }
        }
        addMesh(group, ssd143AnchorPlateGeo, mats.galvanizedSteel, {
          x: mm(px),
          y: mm(wallH - 180),
          isFooting: true,
          name: `anchor_plate_${i}`,
          label: '180×160×6 Anchor Plate (SSD 143)',
        });
        // Twin horizontal welded lug bracket + vertical M16×52 bolt (Detail Y / Plan C-C)
        addRailPostLugBracket(group, px, railCL, postFrontZ, bracketGapZ, mat, mats, 'SSD 143 Detail Y', {
          lugWidthX: 70,
        });
      }

      // Horizontal 100×50×5 RHS rail (optional mid-bay joint Type I/II/IIIA; stops straight — NEVER bent down!)
      const hasJoint = jointType !== 'none' && bays >= 1;
      const gapMm = jointType === 'type1' ? 10 : jointType === 'type2' ? 30 : jointType === 'type3a' ? 50 : 0;
      if (hasJoint) {
        const jointX = startX + S / 2;
        const leftLen = jointX - gapMm / 2 - railStartX;
        const rightLen = railFlatEndX - (jointX + gapMm / 2);
        addMesh(group, createHollowRhsGeoX(leftLen, railH, railDepth, 5), mat, {
          x: mm(railStartX + leftLen / 2),
          y: mm(railCL),
          z: mm(railCenterZ),
          name: 'steel_top_rail_left',
          label: '100×50×5 RHS Top Rail (SSD 143)',
          dimsMm: `${Math.round(leftLen)} × 100 × 50 mm`,
        });
        addMesh(group, createHollowRhsGeoX(rightLen, railH, railDepth, 5), mat, {
          x: mm(jointX + gapMm / 2 + rightLen / 2),
          y: mm(railCL),
          z: mm(railCenterZ),
          name: 'steel_top_rail_right',
          label: '100×50×5 RHS Top Rail (SSD 143)',
          dimsMm: `${Math.round(rightLen)} × 100 × 50 mm`,
        });
        addSteelRailJoint(group, jointX, railCL, railCenterZ, jointType, mats, 'SSD 143', 0);
      } else {
        const flatLen = railFlatEndX - railStartX;
        addMesh(group, createHollowRhsGeoX(flatLen, railH, railDepth, 5), mat, {
          x: mm(railStartX + flatLen / 2),
          y: mm(railCL),
          z: mm(railCenterZ),
          name: 'steel_top_rail',
          label: '100×50×5 RHS Top Rail (SSD 143)',
          dimsMm: `${Math.round(flatLen)} × 100 × 50 mm`,
        });
      }

      // 10mm steel end plate welded all round and ground flat at the rail termination
      createBoxMm(group, 10, railH, railDepth, mat, {
        x: mm(railFlatEndX + 5),
        y: mm(railCL),
        z: mm(railCenterZ),
        name: 'end_seal_plate',
        label: '10 mm Sealed End Plate (SSD 143)',
        dimsMm: '100 × 50 × 10 mm thk (welded & ground flat)',
      });

      // Authentic SSD 143 Monolithic Concrete End Block (25mm joint -> 300mm flat crest -> 2800mm ramp, tapered 303->250mm)
      if (hasEnd) {
        const blockStartX = railFlatEndX + endJointGap;
        const blockGeo = createSSD143ConcreteEndBlockGeo(endFlatLen, endRampLen, 308, 303, 250);
        const blockMesh = addMesh(group, blockGeo, mats.concreteExposed, {
          x: mm(blockStartX),
          y: mm(wallH - 8), // extends 8mm into 2% sloped top surface so rear face sits 100% seamless with zero gap
          z: mm(180),       // flush with traffic face of concrete wall & steel rail
          name: 'concrete_end_block',
          label: 'Concrete End Block (SSD 143 Plan of End Detail)',
          dimsMm: '3100 × 303→250 × 300 mm (300 flat + 2800 ramp)',
          materialName: 'Grade 40/20 Reinforced Concrete Parapet',
        });
        blockMesh.receiveShadow = true;
      }

      if (showWall) {
        // Traffic face of concrete parapet aligned flush with rail front face (+180mm per Note 17, 303mm top width, 2% fall away from traffic)
        if (hasEnd) {
          const blockStartX = railFlatEndX + endJointGap;
          const leftStartX = railStartX - 100;
          const rightEndX = totalRailEndX + 100;
          const leftLen = blockStartX - leftStartX;
          const rightLen = rightEndX - blockStartX;
          const leftWallGeo = createPENConcreteWallGeo(leftLen, 800, 303, -2, 20);
          const leftWallMesh = addMesh(group, leftWallGeo, mats.concreteExposed, {
            x: mm((leftStartX + blockStartX) / 2),
            y: mm(wallH),
            z: mm(180),
            name: 'concrete_vehicle_parapet',
            label: 'Concrete Vehicle Parapet Base (Ref. SSD 143)',
            dimsMm: `${Math.round(leftLen)} × 513 max × 800 mm`,
            materialName: 'Grade 40/20 Reinforced Concrete Parapet',
          });
          leftWallMesh.receiveShadow = true;

          // Unchamfered wall under monolithic concrete end block (cast together with flat front/rear faces)
          const rightWallGeo = createPENConcreteWallGeo(rightLen, 800, 303, -2, 0);
          const rightWallMesh = addMesh(group, rightWallGeo, mats.concreteExposed, {
            x: mm((blockStartX + rightEndX) / 2),
            y: mm(wallH),
            z: mm(180),
            name: 'concrete_vehicle_parapet_end',
            label: 'Concrete Parapet Base at End Block (No Top Chamfer, SSD 143)',
            dimsMm: `${Math.round(rightLen)} × 513 max × 800 mm (flat top edges)`,
            materialName: 'Grade 40/20 Reinforced Concrete Parapet',
          });
          rightWallMesh.receiveShadow = true;
        } else {
          const wallGeo = createPENConcreteWallGeo(totalL + 200, 800, 303, -2, 20);
          const wallMesh = addMesh(group, wallGeo, mats.concreteExposed, {
            x: mm((railStartX + totalRailEndX) / 2),
            y: mm(wallH),
            z: mm(180),
            name: 'concrete_vehicle_parapet',
            label: 'Concrete Vehicle Parapet Base (Ref. SSD 143)',
            dimsMm: `${Math.round(totalL + 200)} × 513 max × 800 mm`,
            materialName: 'Grade 40/20 Reinforced Concrete Parapet',
          });
          wallMesh.receiveShadow = true;
        }
      } else {
        addConcretePlinth(group, totalL + 200, 303, 220, mats, {
          zCenterMm: 28.5,
          label: 'Concrete Parapet Top Edge',
        });
      }

      return {
        group,
        dimensionsMm: { length: totalL, width: showWall ? 513 : 200, height: wallH + 300 },
        summary: `SSD 143 · ${bays}×${S}mm bays · 300mm Steel Top Rail (100×50×5 RHS)${hasEnd ? ' + Concrete End Block' : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 6. SSD 144 — Aluminium Top Rail for Concrete Vehicle Parapet
  // --------------------------------------------------------------------------
  {
    id: 'ssd144',
    drawingNo: 'SSD 144',
    title: 'Aluminium Top Rail for Concrete Vehicle Parapet',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD144.PDF',
    description: '290mm wrought aluminium top rail mounted on concrete vehicle parapets, using the HyD elliptical hollow rail (x²/48² + y²/120² = 1), tapered aluminium posts with 200×90 (intermediate) and 200×150 (end) baseplates, and optional monolithic concrete end block (300mm flat + 2800mm ramp).',
    specs: {
      material: 'Wrought Aluminium Alloy (BS 1474:1987)',
      rail: 'Elliptical Hollow Section (120×96 mm, ~5.5 kg/m)',
      baseplate: '200×90×18 int. (2×M20) · 200×150×18 end (4×M20)',
      notes: '290mm nominal height above bedding; 2% crossfall; rail end cap pop-riveted in two places abutting a raised concrete end block (300mm flat + 2800mm ramp).',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 2500, unit: 'mm' },
      { key: 'includeSlopedEnd', label: 'Concrete End Block (300+2800mm)', type: 'toggle', default: true },
      { key: 'jointType', label: 'Rail Joint Type', type: 'select', options: [{ value: 'none', label: 'Continuous Rail' }, { value: 'type1', label: 'Type I Joint (15mm gap)' }, { value: 'type2', label: 'Type II Joint (35mm gap, ±25mm)' }, { value: 'type3a', label: 'Type IIIA Joint (50mm gap, ±40mm)' }], default: 'none' },
      { key: 'showConcreteWall', label: 'Show Concrete Parapet Base', type: 'toggle', default: true },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const alum = mats.aluminium;
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const hasEnd = Boolean(params.includeSlopedEnd);
      const jointType = params.jointType || 'none';
      const showWall = Boolean(params.showConcreteWall);

      const wallH = showWall ? 800 : 0;
      const beddingH = 12;
      const bpH = 18; // exact Typical Section: 18mm thick baseplate
      const bpTopY = wallH + beddingH + bpH;
      const postH = 272; // 18 + 272 = 290mm total from baseplate bottom
      const railTopOffset = beddingH + 290; // 305mm above concrete parapet top
      const railCL = wallH + railTopOffset - 48; // top of elliptical rail (semi-h=48) flush at 290mm above bedding
      const webBackZ = 3; // 103 - 100 = +3mm
      const webFrontZ = 15; // 12mm thick vertical upper web
      const railBackZ = webFrontZ; // rail rear ears sit flush against post front face (+15mm) -> traffic face = +135mm (Detail X)
      const trafficFaceZ = railBackZ + 120; // +135mm

      const endFlatLen = 300;
      const endRampLen = 2800;
      const endJointGap = 25;
      const realEndLen = hasEnd ? endJointGap + endFlatLen + endRampLen : 0;
      const leftOverhang = 300;
      const spanLen = bays * S;
      const startX = -(spanLen + realEndLen) / 2;
      const railStartX = startX - leftOverhang;
      const railFlatEndX = startX + spanLen + 300; // rail stops 300mm past end post CL
      const totalRailEndX = hasEnd ? railFlatEndX + realEndLen : railFlatEndX;
      const totalL = totalRailEndX - railStartX;

      // Extruded single-web tapered aluminium post profile (per Typical Section: 103|32|65=200 base, 12mm upper web, 170mm haunch)
      const makePostGeo = (widthXMm) => {
        const s = new THREE.Shape();
        // Shape coords: sx = Z (-100..+100), sy = Y (0..272 above baseplate top)
        s.moveTo(mm(webBackZ), mm(postH));
        s.lineTo(mm(webFrontZ), mm(postH));
        s.lineTo(mm(webFrontZ), mm(170)); // straight 102mm top clamping zone
        s.quadraticCurveTo(mm(20), mm(85), mm(35), mm(0)); // curved R300/1:5 front haunch to 32mm base (z=+35)
        s.lineTo(mm(-3), mm(0)); // slight rear haunch (17:1)
        s.lineTo(mm(webBackZ), mm(170));
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: mm(widthXMm), bevelEnabled: false, curveSegments: 12 });
        geo.rotateY(-Math.PI / 2);
        geo.translate(mm(widthXMm / 2), 0, 0);
        return geo;
      };
      const intPostGeo = makePostGeo(90);
      const endPostGeo = makePostGeo(150);
      const clampBarGeo = createAlumClampBarGeoX(60); // Elevation E-E: 60 mm wide clamp bars

      for (let i = 0; i <= bays; i++) {
        const px = startX + i * S;
        const isEndPost = i === 0 || i === bays;
        const bpX = isEndPost ? 150 : 90;

        addMesh(group, isEndPost ? endPostGeo : intPostGeo, alum, {
          x: mm(px),
          y: mm(bpTopY),
          name: `alum_post_${i}`,
          label: `${isEndPost ? 'End' : 'Intermediate'} Tapered Aluminium Post (SSD 144)`,
          dimsMm: `${bpX} × 32→12 × ${postH} mm`,
        });

        // Bedding mortar + 200mm deep × 18mm thick baseplate centered at z=0
        const bedSink = showWall ? 6 : 0;
        createBoxMm(group, bpX + 20, beddingH + bedSink, 220, mats.mortarBed, {
          x: mm(px),
          y: mm(wallH + (beddingH - bedSink) / 2),
          z: 0,
          name: `bedding_${i}`,
          label: 'Grout Bedding (SSD 144)',
        });
        // Section C-C: 30mm edge margins -> z=±70; end x=±45 (4 bolts), int x=0 (2 bolts)
        const bxList = isEndPost ? [-45, 45] : [0];
        const bpHoles = [];
        for (const bx of bxList) {
          for (const bz of [-70, 70]) {
            bpHoles.push({ x: bx, z: bz, r: 12 });
          }
        }
        addMesh(group, createPlateWithHolesGeoY(bpX, bpH, 200, bpHoles), alum, {
          x: mm(px),
          y: mm(wallH + beddingH + bpH / 2),
          z: 0,
          name: `base_plate_${i}`,
          label: `${isEndPost ? 'End' : 'Intermediate'} Base Plate (SSD 144 Section C-C)`,
          dimsMm: `${bpX} × 200 × 18 mm`,
        });
        for (const bx of bxList) {
          for (const bz of [-70, 70]) {
            addAnchorBoltSet(group, px + bx, bz, bpTopY, 200, 20, mats, {
              label: 'M20 Holding Down Bolt (SSD 144 Section C-C)',
            });
          }
        }
        // Detail X / Elevation E-E: 2× mirrored 60mm aluminium rail clamp bars inside the rear C-groove
        for (const dy of [-21, 21]) {
          addMesh(group, clampBarGeo, alum, {
            x: mm(px),
            y: mm(railCL + dy),
            z: mm(railBackZ),
            rz: dy < 0 ? Math.PI : 0,
            name: 'ssd144_clamp_bar',
            label: 'Aluminium Rail Clamp Bar (SSD 144 Detail X / Elev. E-E)',
            dimsMm: '60 × 19 × 42 mm',
            materialName: 'Wrought Aluminium Alloy (BS 1474:1987)',
          });
          // Nylon insulating washer + M12 S.S. hex head cap screw passing through 12mm web into clamp bar
          createCylMm(group, 12, 12, 2.5, mats.whiteBand, {
            x: mm(px),
            y: mm(railCL + dy),
            z: mm(webBackZ - 1.25),
            rx: Math.PI / 2,
            name: 'ssd144_nylon_washer',
            label: 'Nylon Insulating Washer (Note 6, SSD 144)',
          }, 14);
          createCylMm(group, 9.5, 9.5, 8, mats.stainlessSteel, {
            x: mm(px),
            y: mm(railCL + dy),
            z: mm(webBackZ - 6.5),
            rx: Math.PI / 2,
            name: 'ssd144_m12_screw',
            label: `M12×${dy > 0 ? 45 : 25} S.S. Hex Head Cap Screw (Detail X)`,
            dimsMm: `M12 × ${dy > 0 ? 45 : 25} mm (insulated w/ nylon washer)`,
          }, 6);
          const shankLen = dy > 0 ? 45 : 25;
          createCylMm(group, 6, 6, shankLen, mats.stainlessSteel, {
            x: mm(px),
            y: mm(railCL + dy),
            z: mm(webBackZ + shankLen / 2),
            rx: Math.PI / 2,
            name: 'ssd144_m12_shank',
            label: `M12×${shankLen} S.S. Screw Shank (Detail X)`,
          }, 8);
        }
      }

      // Horizontal elliptical aluminium rail (optional mid-bay joint Type I/II/IIIA; stops straight — NEVER bent down!)
      const hasJoint = jointType !== 'none' && bays >= 1;
      const gapMm = jointType === 'type1' ? 15 : jointType === 'type2' ? 35 : jointType === 'type3a' ? 50 : 0;
      if (hasJoint) {
        const jointX = startX + S / 2;
        const leftLen = jointX - gapMm / 2 - railStartX;
        const rightLen = railFlatEndX - (jointX + gapMm / 2);
        addMesh(group, createAlumEllipticalRailGeoX(leftLen), alum, {
          x: mm(railStartX + leftLen / 2),
          y: mm(railCL),
          z: mm(railBackZ),
          name: 'alum_elliptical_top_rail_left',
          label: 'Elliptical Aluminium Top Rail (SSD 144)',
          dimsMm: `${Math.round(leftLen)} × 120 × 96 mm`,
        });
        addMesh(group, createAlumEllipticalRailGeoX(rightLen), alum, {
          x: mm(jointX + gapMm / 2 + rightLen / 2),
          y: mm(railCL),
          z: mm(railBackZ),
          name: 'alum_elliptical_top_rail_right',
          label: 'Elliptical Aluminium Top Rail (SSD 144)',
          dimsMm: `${Math.round(rightLen)} × 120 × 96 mm`,
        });
        addAlumRailJoint(group, jointX, railCL, railBackZ, jointType, mats, 'SSD 144', 0);
      } else {
        const flatLen = railFlatEndX - railStartX;
        addMesh(group, createAlumEllipticalRailGeoX(flatLen), alum, {
          x: mm(railStartX + flatLen / 2),
          y: mm(railCL),
          z: mm(railBackZ),
          name: 'alum_elliptical_top_rail',
          label: 'Elliptical Aluminium Top Rail (SSD 144)',
          dimsMm: `${Math.round(flatLen)} × 120 × 96 mm`,
        });
      }

      // Pop-riveted aluminium elliptical end cap sealing rail termination (SSD 144 Front Elevation)
      const capShape = new THREE.Shape();
      capShape.moveTo(0, mm(48));
      capShape.lineTo(0, mm(-48));
      for (let k = 1; k < 20; k++) {
        const theta = -Math.PI / 2 + (Math.PI * k) / 20;
        capShape.lineTo(mm(120 * Math.cos(theta)), mm(48 * Math.sin(theta)));
      }
      capShape.closePath();
      const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: mm(6), bevelEnabled: false, curveSegments: 12 });
      capGeo.rotateY(-Math.PI / 2);
      capGeo.translate(mm(3), 0, 0);
      addMesh(group, capGeo, alum, {
        x: mm(railFlatEndX + 3),
        y: mm(railCL),
        z: mm(railBackZ),
        name: 'alum_rail_end_cap',
        label: 'Pop-Riveted Aluminium Rail End Cap (SSD 144)',
        dimsMm: '120 × 96 × 6 mm thk (pop-riveted in 2 places)',
      });

      // Shared SSD 143/144 Monolithic Concrete End Block (25mm joint -> 300mm flat crest -> 2800mm ramp, tapered 303->250mm)
      if (hasEnd) {
        const blockStartX = railFlatEndX + endJointGap;
        const blockGeo = createSSD143ConcreteEndBlockGeo(endFlatLen, endRampLen, 308, 303, 250);
        const blockMesh = addMesh(group, blockGeo, mats.concreteExposed, {
          x: mm(blockStartX),
          y: mm(wallH - 8), // extends 8mm into 2% sloped top surface so rear face sits seamless with zero gap
          z: mm(trafficFaceZ), // flush with traffic face of concrete wall & elliptical rail nose (+135mm)
          name: 'concrete_end_block',
          label: 'Concrete End Block (SSD 143/144 Plan of End Detail)',
          dimsMm: '3100 × 303→250 × 300 mm (300 flat + 2800 ramp)',
          materialName: 'Grade 40/20 Reinforced Concrete Parapet',
        });
        blockMesh.receiveShadow = true;
      }

      if (showWall) {
        // Align traffic face of concrete wall flush with elliptical rail nose (+135mm per Note 8, 303mm top width, 2% fall away from traffic)
        if (hasEnd) {
          const blockStartX = railFlatEndX + endJointGap;
          const leftStartX = railStartX - 100;
          const rightEndX = totalRailEndX + 100;
          const leftLen = blockStartX - leftStartX;
          const rightLen = rightEndX - blockStartX;
          const leftWallGeo = createPENConcreteWallGeo(leftLen, 800, 303, -2, 20);
          addMesh(group, leftWallGeo, mats.concreteExposed, {
            x: mm((leftStartX + blockStartX) / 2),
            y: mm(wallH),
            z: mm(trafficFaceZ),
            name: 'concrete_vehicle_parapet',
            label: 'Concrete Vehicle Parapet Base (Ref. SSD 144)',
            dimsMm: `${Math.round(leftLen)} × 513 max × 800 mm`,
          });

          // Unchamfered wall under monolithic concrete end block (cast together with flat front/rear faces)
          const rightWallGeo = createPENConcreteWallGeo(rightLen, 800, 303, -2, 0);
          addMesh(group, rightWallGeo, mats.concreteExposed, {
            x: mm((blockStartX + rightEndX) / 2),
            y: mm(wallH),
            z: mm(trafficFaceZ),
            name: 'concrete_vehicle_parapet_end',
            label: 'Concrete Parapet Base at End Block (No Top Chamfer, SSD 144)',
            dimsMm: `${Math.round(rightLen)} × 513 max × 800 mm (flat top edges)`,
          });
        } else {
          const wallGeo = createPENConcreteWallGeo(totalL + 200, 800, 303, -2, 20);
          addMesh(group, wallGeo, mats.concreteExposed, {
            x: mm((railStartX + totalRailEndX) / 2),
            y: mm(wallH),
            z: mm(trafficFaceZ),
            name: 'concrete_vehicle_parapet',
            label: 'Concrete Vehicle Parapet Base (Ref. SSD 144)',
            dimsMm: `${Math.round(totalL + 200)} × 513 max × 800 mm`,
          });
        }
      } else {
        addConcretePlinth(group, totalL + 200, 303, 220, mats, {
          zCenterMm: trafficFaceZ - 151.5,
          label: 'Concrete Parapet Top Edge',
        });
      }

      return {
        group,
        dimensionsMm: { length: totalL, width: showWall ? 513 : 220, height: wallH + railTopOffset },
        summary: `SSD 144 · ${bays}×${S}mm bays · 290mm Elliptical Alum Top Rail${hasEnd ? ' + Concrete End Block' : ''}`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 7. SSD 161 — L3 Combined Double Rail Concrete Parapet (Type PEN)
  // --------------------------------------------------------------------------
  {
    id: 'ssd161',
    drawingNo: 'SSD 161(1)',
    title: 'L3 Combined Double Rail Concrete Parapet (Type PEN)',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD161-1.PDF',
    description: 'High-containment Level L3 combined concrete parapet (800mm shaped wall with R250 kerb curve, 370mm min top thickness & 10% crossfall) topped with 700mm min double steel rails (2× 100×100×8 SHS) on fabricated tapered 152×152×23 UC posts and 500×250×25 baseplates (6×M24 S.S. anchor bolts).',
    specs: {
      steel: 'Grade S355J0 UC Posts · S355J0H SHS Rails (BS EN 10025 / 10210)',
      concrete: 'Grade 40/20 (100kNm/m int., 133kNm/m end resistance)',
      rails: '2× 100×100×8 SHS (215 clr, 250 gap → 700mm min above concrete)',
      baseplate: '500×250×25 thk · 6× M24 S.S. bolts (350mm min embed)',
      notes: 'Total height 1500mm (800mm concrete + 700mm double rail); max post spacing 3000mm; vertical concrete joints at ≥3000mm.',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 3000, unit: 'mm' },
      { key: 'showConcreteJoint', label: 'Vertical Concrete Joint', type: 'toggle', default: true },
      { key: 'finish', label: 'Steel Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const showJoint = Boolean(params.showConcreteJoint);

      const wallH = 800;
      const beddingH = 3; // rear wall top at z=-262 is wallH-7 -> 803 - 793 = 10mm MIN bedding per Section A!
      const bpH = 25;
      const bpTopY = wallH + beddingH + bpH; // 828mm
      const railYs = [bpTopY + 265, bpTopY + 615]; // 100×100×8 SHS: 215..315, 565..665 (top = 1510mm)
      const postH = 657; // post cap (8mm) top sits flush with top of upper rail (bpTopY + 665 = 1510mm)
      const zTraffic = 38; // concrete parapet top traffic face = rail front face
      const postFrontZ = zTraffic - 108; // -70 (100 rail + 8 gusset = 108mm behind traffic face)
      const railCenterZ = postFrontZ + 8 + 50; // -12 (rail front = +38, flush w/ concrete)
      const bpFrontZ = zTraffic - 50; // -12 (Section D: 50mm behind traffic face)
      const bpBackZ = bpFrontZ - 250; // -262
      const bpCenterZ = (bpFrontZ + bpBackZ) / 2; // -137
      const rearBoltZ = bpBackZ + 35; // -227
      const frontBoltZ = bpFrontZ - 35; // -47

      const overhang = 500;
      const spanLen = bays * S;
      const totalL = spanLen + overhang * 2;
      const startX = -spanLen / 2;

      // Exact shaped Grade 40/20 Concrete Parapet (800mm H, 370mm top, R250 kerb curve, 53 batter)
      const wallGeo = createPENConcreteWallGeo(totalL, wallH, 370);
      addMesh(group, wallGeo, mats.concreteExposed, {
        x: 0,
        y: mm(wallH),
        z: mm(zTraffic), // flush with 100mm rail front face (+38)
        name: 'pen_concrete_parapet',
        label: 'L3 Concrete Parapet Wall — Grade 40/20 (SSD 161)',
        dimsMm: `${totalL} × 633 base / 370 top × 800 mm`,
        materialName: 'Grade 40/20 Reinforced Concrete (100 kNm/m)',
      });

      if (showJoint) {
        const jointGeo = createPENConcreteWallGeo(14, wallH + 2, 372);
        addMesh(group, jointGeo, mats.paintedCharcoal, {
          x: 0,
          y: mm(wallH + 1),
          z: mm(zTraffic + 1),
          name: 'concrete_movement_joint',
          label: 'Vertical Concrete Joint (Note 19, SSD 161)',
          dimsMm: '14 mm sealed joint (follows wall profile)',
          materialName: 'Elastomeric Movement Joint Sealant',
        });
      }

      // Fabricated tapered 152×152×23 UC posts + gussets + 500×250×25 baseplates
      for (let i = 0; i <= bays; i++) {
        const px = startX + i * S;
        const uc = createTaperedUCGeoY(postH, 152.4, 135, 100, 6.8, 5.8, postFrontZ);
        addMesh(group, uc.frontFlange, mat, {
          x: mm(px),
          y: mm(bpTopY),
          name: `pen_post_ff_${i}`,
          label: 'Fabricated 152×152×23 UC Post — S355J0 (SSD 161)',
          dimsMm: `152.4 × 135→100 × ${postH} mm`,
        });
        addMesh(group, uc.webGeo, mat, {
          x: mm(px),
          y: mm(bpTopY),
          name: `pen_post_web_${i}`,
          label: 'Tapered Post Web (6.8 mm)',
        });
        addMesh(group, uc.rearFlange, mat, {
          x: mm(px),
          y: mm(bpTopY),
          name: `pen_post_rf_${i}`,
          label: 'Tapered Post Rear Flange',
        });
        // 8 thk post capping flush w/ top of upper rail (railYs[1] + 50 = bpTopY + 665)
        const railTopY = railYs[1] + 50;
        const topGussetCenterZ = postFrontZ + 8 + 50 - 65; // spans [-142 .. -12]
        const topBoltZ = topGussetCenterZ - 65 + 30;
        const capCenterZ = postFrontZ - 50;
        addMesh(group, createPlateWithHolesGeoY(152.4, 8, 100, [
          { x: -33, z: topBoltZ - capCenterZ, r: 10 },
          { x: 33, z: topBoltZ - capCenterZ, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(bpTopY + postH + 4),
          z: mm(capCenterZ),
          name: `post_cap_${i}`,
          label: '8 thk Post Capping Plate (S355J0)',
        });
        // Plan C: 130×130×8 top horizontal gusset (80mm over post + 50mm welded onto rail top)
        addMesh(group, createPlateWithHolesGeoY(130, 8, 130, [
          { x: -33, z: topBoltZ - topGussetCenterZ, r: 10 },
          { x: 33, z: topBoltZ - topGussetCenterZ, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(railTopY + 4),
          z: mm(topGussetCenterZ),
          name: `top_gusset_${i}`,
          label: '130×130×8 Top Gusset Plate (Plan C, SSD 161)',
          dimsMm: '130 × 130 × 8 mm thk',
        });
        // 2× M16×50 vertical S.S. bolts through top gusset & post capping (Plan C: x=±33, 30mm from rear edge)
        for (const bx of [-33, 33]) {
          createCylMm(group, 13.8, 13.8, 10, mats.stainlessSteel, {
            x: mm(px + bx),
            y: mm(railTopY + 13),
            z: mm(topBoltZ),
            name: 'top_gusset_m16_head',
            label: 'M16×50 S.S. Bolt (Plan C, SSD 161)',
          }, 6);
          createCylMm(group, 8, 8, 36, mats.stainlessSteel, {
            x: mm(px + bx),
            y: mm(railTopY - 4),
            z: mm(topBoltZ),
            name: 'top_gusset_m16_shank',
            label: 'M16×50 S.S. Bolt (Plan C, SSD 161)',
          }, 8);
        }

        // Lower Rail (Rail 0) — 240×130×8 gusset + 4× M16×45 bolts (Elevation B: x=±33, y=ry±85)
        addMesh(group, createPlateWithHolesGeoZ(130, 240, 8, [
          { x: -33, y: -85, r: 10 },
          { x: -33, y: 85, r: 10 },
          { x: 33, y: -85, r: 10 },
          { x: 33, y: 85, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(railYs[0]),
          z: mm(postFrontZ + 4),
          name: 'rail_gusset_lower',
          label: '240×130×8 Rail Gusset Plate — S355J0 (Elev. B)',
          dimsMm: '130 × 240 × 8 mm thk',
        });
        for (const bx of [-33, 33]) {
          for (const dy of [-85, 85]) {
            addHorizontalGussetBolt(group, px + bx, railYs[0] + dy, postFrontZ - 6.8, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (Elev. B, SSD 161)');
          }
        }

        // Upper Rail (Rail 1) — 170×130×8 gusset (flush w/ rail top, 70mm below) + 2× M16×45 bolts (Elev. B)
        addMesh(group, createPlateWithHolesGeoZ(130, 170, 8, [
          { x: -33, y: -50, r: 10 },
          { x: 33, y: -50, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(railYs[1] - 35),
          z: mm(postFrontZ + 4),
          name: 'rail_gusset_upper',
          label: '170×130×8 Rail Gusset Plate — S355J0 (Elev. B)',
          dimsMm: '130 × 170 × 8 mm thk',
        });
        for (const bx of [-33, 33]) {
          addHorizontalGussetBolt(group, px + bx, railYs[1] - 85, postFrontZ - 6.8, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (Elev. B, SSD 161)');
        }

        // Exact tapered cement/sand grout bedding following the 10% crossfall (10mm min at rear baseplate edge)
        const zRearWall = zTraffic - 370;
        const yWallAtZ = (z) => wallH - 0.1 * (z - zRearWall);
        const yBpBot = wallH + beddingH;
        const mBackTop = bpBackZ;
        const mFrontTop = bpFrontZ;
        const mBackBot = bpBackZ - 12;
        const mFrontBot = bpFrontZ + 14;
        const mShape = new THREE.Shape();
        mShape.moveTo(mm(mBackBot), mm(yWallAtZ(mBackBot) - 0.5));
        mShape.lineTo(mm(mFrontBot), mm(yWallAtZ(mFrontBot) - 0.5));
        mShape.lineTo(mm(mFrontTop), mm(yBpBot));
        mShape.lineTo(mm(mBackTop), mm(yBpBot));
        mShape.closePath();
        const mortarGeo = new THREE.ExtrudeGeometry(mShape, { depth: mm(516), bevelEnabled: false });
        mortarGeo.rotateY(-Math.PI / 2);
        mortarGeo.translate(mm(258), 0, 0);
        addMesh(group, mortarGeo, mats.mortarBed, {
          x: mm(px),
          y: 0,
          z: 0,
          name: `bedding_${i}`,
          label: 'Cement/Sand Grout Bedding (10–30 mm tapered, SSD 161)',
          dimsMm: '516 × 250→276 × 10 mm min (rear) tapered on 10% slope',
        });

        // Section D: 6 Nos. M24 S.S. holding down bolts (2 rear at x=±210; 4 front at x=±210, ±110)
        const boltCoords = [
          [-210, rearBoltZ],
          [210, rearBoltZ],
          [-210, frontBoltZ],
          [-110, frontBoltZ],
          [110, frontBoltZ],
          [210, frontBoltZ],
        ];
        addMesh(group, createPlateWithHolesGeoY(500, bpH, 250, boltCoords.map(([bx, bz]) => ({
          x: bx,
          z: bz - bpCenterZ,
          r: 14,
        }))), mat, {
          x: mm(px),
          y: mm(wallH + beddingH + bpH / 2),
          z: mm(bpCenterZ),
          name: `base_plate_${i}`,
          label: '500×250×25 Base Plate — S355J0 (Section D)',
          dimsMm: '500 × 250 × 25 mm thk',
        });
        for (const [bx, bz] of boltCoords) {
          addAnchorBoltSet(group, px + bx, bz, bpTopY, 375, 24, mats, {
            label: 'M24 Holding Down Bolt (SSD 161 Section D)',
            anchorPlateBottomY: wallH - 362.5,
          });
        }
        // Section E: 2× 500×70×25 anchor plates + 3 cross bars (12×12 at x=±160, 20×12 at x=0)
        const rearAnchorGeo = createPlateWithHolesGeoY(500, 25, 70, [
          { x: -210, z: 0, r: 14 },
          { x: 210, z: 0, r: 14 },
        ]);
        const frontAnchorGeo = createPlateWithHolesGeoY(500, 25, 70, [
          { x: -210, z: 0, r: 14 },
          { x: -110, z: 0, r: 14 },
          { x: 110, z: 0, r: 14 },
          { x: 210, z: 0, r: 14 },
        ]);
        for (const [bz, aGeo] of [[rearBoltZ, rearAnchorGeo], [frontBoltZ, frontAnchorGeo]]) {
          addMesh(group, aGeo, mats.galvanizedSteel, {
            x: mm(px),
            y: mm(wallH - 350),
            z: mm(bz),
            isFooting: true,
            name: `anchor_plate_${i}`,
            label: '500×70×25 Anchor Plate (Section E)',
          });
        }
        for (const [cbx, cbw] of [[-160, 12], [0, 20], [160, 12]]) {
          createBoxMm(group, cbw, 12, 110, mats.galvanizedSteel, {
            x: mm(px + cbx),
            y: mm(wallH - 331.5),
            z: mm(bpCenterZ),
            isFooting: true,
            name: `anchor_cross_bar_${i}`,
            label: `${cbw}×12 Anchor Cross Bar (Section E)`,
          });
        }
      }

      // 2 Nos. 100×100×8 SHS Parapet Rails (Grade S355J0H)
      for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
        addMesh(group, createHollowRhsGeoX(totalL, 100, 100, 8), mat, {
          x: 0,
          y: mm(railYs[rIdx]),
          z: mm(railCenterZ),
          name: `pen_shs_rail_${rIdx}`,
          label: '100×100×8 SHS Parapet Rail — S355J0H (SSD 161)',
          dimsMm: `${totalL} × 100 × 100 mm`,
          materialName: 'Grade S355J0H SHS · Hot-Dip Galvanized',
        });
      }

      return {
        group,
        dimensionsMm: { length: totalL, width: 633, height: 1515 },
        summary: `SSD 161(1) · L3 PEN · ${bays}×${S}mm bays · 800mm Concrete + 700mm Double 100×100×8 SHS Rails`,
      };
    },
  },

  // --------------------------------------------------------------------------
  // 8. SSD 164(1) / 165 — L3 4-Rail Steel Parapet (Type PDN)
  // --------------------------------------------------------------------------
  {
    id: 'ssd164',
    drawingNo: 'SSD 164(1)',
    title: 'L3 4-Rail Steel Parapet (Type PDN)',
    category: 'Bridge & Road Parapets',
    pdfUrl: 'https://www.hyd.gov.hk/en/technical_references/standard_drawings/structures_standard_drawings/doc/SSD164-1.PDF',
    description: 'High-containment Level L3 full-height 4-rail steel parapet (1500mm min above finished road surface) with 152×152×37 UC posts (Grade S355J0), 4× 150×100×5 RHS horizontal rails, 410×430×40 baseplates (8×M30 S.S. anchor bolts), optional inclined bracing struts (150×100×6.3 RHS), and optional SSD 165 end drop transition.',
    specs: {
      steel: 'Grade S355J0 152×152×37 UC Posts · S355J0H 150×100×5 RHS Rails',
      rails: '4× 150×100×5 RHS (195 | 365 | 385 | 385 c/c → 1380mm top above bp)',
      baseplate: '410×430×40 thk · 8× M30 S.S. bolts (400mm min embed)',
      finish: 'Hot-dip galvanized (BS EN ISO 1461) + Chlorinated Rubber Paint System',
      notes: '600mm min concrete plinth; 50–100mm kerb upstand; max post spacing 3000mm; optional SSD 165 end transition down to 3-rail SSD 141-B.',
    },
    params: [
      { key: 'bays', label: 'Number of Bays', type: 'range', min: 1, max: 4, step: 1, default: 2, unit: 'bays' },
      { key: 'postSpacing', label: 'Post Spacing', type: 'range', min: 1000, max: 3000, step: 250, default: 3000, unit: 'mm' },
      { key: 'inclinedStruts', label: 'Inclined Bracing Struts (150×100×6.3)', type: 'toggle', default: false },
      { key: 'includeEndTransition', label: 'SSD 165 End Drop Transition Bay', type: 'toggle', default: false },
      { key: 'finish', label: 'Surface Finish', type: 'select', options: [{ value: 'galv', label: 'Hot-Dip Galvanized' }, { value: 'grey', label: 'Painted Grey (BS 18B19)' }], default: 'galv' },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const mat = getFinishMat(mats, params.finish);
      const bays = Number(params.bays);
      const S = Number(params.postSpacing);
      const hasStruts = Boolean(params.inclinedStruts);
      const hasEndTrans = Boolean(params.includeEndTransition);

      const beddingH = 25;
      const bpH = 40;
      const bpTopY = beddingH + bpH; // 65mm above plinth top
      const postH = 1372; // + 8mm cap plate = 1380mm flush w/ top of 4th rail!
      // 4× 150×100×5 RHS (100 tall × 150 deep, verified by direct drawing measurement!)
      const railYs = [bpTopY + 195, bpTopY + 560, bpTopY + 945, bpTopY + 1330];
      const ucDepth = 161.8;
      const ucWidth = 154.4;
      const flangeThk = 11.5;
      const postFrontZ = ucDepth / 2; // +80.9
      const railCenterZ = postFrontZ + 8 + 75; // +8 gusset + half of 150mm rail depth = +163.9

      const transLen = hasEndTrans ? 3000 : 0;
      const overhang = 500;
      const endTransOverhang = 300;
      const spanLen = bays * S;
      const startX = -(spanLen + transLen) / 2;
      const lastFullPostX = startX + spanLen;
      const endTransPostX = lastFullPostX + transLen;
      const totalRailStart = startX - overhang;
      const lowerRailEnd = hasEndTrans ? endTransPostX + endTransOverhang : lastFullPostX + overhang;
      const totalRailEnd = hasEndTrans ? lastFullPostX : lastFullPostX + overhang;
      const totalL = lowerRailEnd - totalRailStart;

      // Full-height 152×152×37 UC posts (Section D: 1380mm top) + optional SSD 165 Section C 3-rail post (995mm top)
      // + exact Elevation E/G trapezoidal stiffener plates + 410×430×40 baseplates + 8×M30 S.S. bolts
      const ucGeo = createUCProfileGeoY(postH, ucWidth, ucDepth, flangeThk, 8.0);
      const postHC = 995 - 8; // 987 + 8mm cap = 995mm flush w/ top of Rail 3 (SSD 165 Section C)
      const ucGeoC = hasEndTrans ? createUCProfileGeoY(postHC, ucWidth, ucDepth, flangeThk, 8.0) : null;
      const makeTrapezoidPlateX = (ptsMm, thkMm = 10, holes = []) => {
        const s = new THREE.Shape();
        ptsMm.forEach(([x, y], idx) => {
          if (idx === 0) s.moveTo(mm(x), mm(y));
          else s.lineTo(mm(x), mm(y));
        });
        s.closePath();
        for (const h of holes) {
          const hole = new THREE.Path();
          hole.absarc(mm(h.x), mm(h.y), mm(h.r), 0, Math.PI * 2, true);
          s.holes.push(hole);
        }
        const geo = new THREE.ExtrudeGeometry(s, { depth: mm(thkMm), bevelEnabled: false, curveSegments: 16 });
        geo.translate(0, 0, -mm(thkMm / 2)); // centered on z=0
        return geo;
      };
      // Elevation G: Rear (-Z) outer flange 10mm trapezoid (300 base -> 160 top, 215 tall)
      const rearStiffGeo = makeTrapezoidPlateX([[-150, 0], [150, 0], [80, 215], [-80, 215]], 10);
      // Elevation E / Section H: Front (+Z) inner flange 10mm split trapezoid wings (flanking 8mm UC web: ±4..±150, taper to ±65 @ 260, straight neck +55 -> 315)
      // Holes match Rail 1 gusset M16 bolts at y = (railYs[0] ± 81) - bpTopY = 114, 276 mm
      const rail1BoltYLow = railYs[0] - 81 - bpTopY;
      const rail1BoltYHigh = railYs[0] + 81 - bpTopY;
      const frontStiffLeftGeo = makeTrapezoidPlateX([[-150, 0], [-4, 0], [-4, 315], [-65, 315], [-65, 260]], 10, [
        { x: -33, y: rail1BoltYLow, r: 10 },
        { x: -33, y: rail1BoltYHigh, r: 10 },
      ]);
      const frontStiffRightGeo = makeTrapezoidPlateX([[4, 0], [150, 0], [65, 260], [65, 315], [4, 315]], 10, [
        { x: 33, y: rail1BoltYLow, r: 10 },
        { x: 33, y: rail1BoltYHigh, r: 10 },
      ]);

      const postEntries = [];
      for (let i = 0; i <= bays; i++) {
        postEntries.push({ i, px: startX + i * S, isSectionC: false, pH: postH });
      }
      if (hasEndTrans) {
        postEntries.push({ i: bays + 1, px: endTransPostX, isSectionC: true, pH: postHC });
      }

      for (const { i, px, isSectionC, pH } of postEntries) {
        addMesh(group, isSectionC ? ucGeoC : ucGeo, mat, {
          x: mm(px),
          y: mm(bpTopY),
          name: isSectionC ? 'ssd165_section_c_post' : `pdn_uc_post_${i}`,
          label: isSectionC
            ? '152×152×37 kg/m UC Post — Section C (SSD 165)'
            : '152×152×37 kg/m UC Post — S355J0 (SSD 164)',
          dimsMm: `154.4 × 161.8 × ${pH} mm`,
          materialName: 'Grade S355J0 UC · Hot-Dip Galvanized',
        });
        // Elevation G: 10mm trapezoidal stiffener welded flat to rear (-Z) outer flange face
        addMesh(group, rearStiffGeo, mat, {
          x: mm(px),
          y: mm(bpTopY),
          z: mm(-(ucDepth / 2 + 5)),
          name: `flange_stiff_rear_${i}`,
          label: '10 thk Rear Trapezoidal Stiffener Plate (Elev. G)',
          dimsMm: '300→160 × 215 × 10 mm thk',
          materialName: 'Grade S355J0 Mild Steel · Hot-Dip Galvanized',
        });
        // Elevation E / Section H: 10mm split trapezoidal stiffener wings welded flat to front (+Z) inner flange face
        addMesh(group, frontStiffLeftGeo, mat, {
          x: mm(px),
          y: mm(bpTopY),
          z: mm(postFrontZ - flangeThk - 5),
          name: `flange_stiff_front_l_${i}`,
          label: '10 thk Front Trapezoidal Stiffener Wing (Elev. E / Sec. H)',
          dimsMm: '146→61 × 315 × 10 mm thk',
          materialName: 'Grade S355J0 Mild Steel · Hot-Dip Galvanized',
        });
        addMesh(group, frontStiffRightGeo, mat, {
          x: mm(px),
          y: mm(bpTopY),
          z: mm(postFrontZ - flangeThk - 5),
          name: `flange_stiff_front_r_${i}`,
          label: '10 thk Front Trapezoidal Stiffener Wing (Elev. E / Sec. H)',
          dimsMm: '146→61 × 315 × 10 mm thk',
          materialName: 'Grade S355J0 Mild Steel · Hot-Dip Galvanized',
        });
        // 8 thk post capping flush w/ top of top rail (bpTopY + 1380 for Sec. D, bpTopY + 995 for Sec. C)
        const topRailTopY = railYs[isSectionC ? 2 : 3] + 50;
        const topGussetCenterZ = postFrontZ + 8 + 50 - 65; // spans [+8.9 .. +138.9]
        const topBoltZ = topGussetCenterZ - 65 + 30;
        addMesh(group, createPlateWithHolesGeoY(ucWidth, 8, ucDepth, [
          { x: -33, z: topBoltZ, r: 10 },
          { x: 33, z: topBoltZ, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(bpTopY + pH + 4),
          name: `post_cap_${i}`,
          label: '8 thk Post Capping Plate',
        });
        // Plan C: 130×130×8 top horizontal gusset (80mm over post + 50mm welded onto top rail)
        addMesh(group, createPlateWithHolesGeoY(130, 8, 130, [
          { x: -33, z: topBoltZ - topGussetCenterZ, r: 10 },
          { x: 33, z: topBoltZ - topGussetCenterZ, r: 10 },
        ]), mat, {
          x: mm(px),
          y: mm(topRailTopY + 4),
          z: mm(topGussetCenterZ),
          name: `top_gusset_${i}`,
          label: `130×130×8 Top Gusset Plate (Plan C, ${isSectionC ? 'SSD 165' : 'SSD 164'})`,
          dimsMm: '130 × 130 × 8 mm thk',
        });
        for (const bx of [-33, 33]) {
          createCylMm(group, 13.8, 13.8, 10, mats.stainlessSteel, {
            x: mm(px + bx),
            y: mm(topRailTopY + 13),
            z: mm(topBoltZ),
            name: 'top_gusset_m16_head',
            label: 'M16×50 S.S. Bolt (Plan C, SSD 164)',
          }, 6);
          createCylMm(group, 8, 8, 36, mats.stainlessSteel, {
            x: mm(px + bx),
            y: mm(topRailTopY - 4),
            z: mm(topBoltZ),
            name: 'top_gusset_m16_shank',
            label: 'M16×50 S.S. Bolt (Plan C, SSD 164)',
          }, 8);
        }

        const flangeBackZ = postFrontZ - flangeThk;
        const rail1GussetGeo = createPlateWithHolesGeoZ(130, 62, 8, [
          { x: -33, y: 0, r: 10 },
          { x: 33, y: 0, r: 10 },
        ]);
        const rail240GussetGeo = createPlateWithHolesGeoZ(130, 240, 8, [
          { x: -33, y: -85, r: 10 },
          { x: -33, y: 85, r: 10 },
          { x: 33, y: -85, r: 10 },
          { x: 33, y: 85, r: 10 },
        ]);
        const rail170GussetGeo = createPlateWithHolesGeoZ(130, 170, 8, [
          { x: -33, y: -50, r: 10 },
          { x: 33, y: -50, r: 10 },
        ]);
        // Rail 1 (Bottom): 2× 130×62×8 vertical gussets + 2× 130×50×8 horizontal gussets (Elev. B / Sec. A) + 4× M16 bolts through stiffener+flange+gusset
        for (const dy of [-81, 81]) {
          addMesh(group, rail1GussetGeo, mat, {
            x: mm(px),
            y: mm(railYs[0] + dy),
            z: mm(postFrontZ + 4),
            name: 'rail1_gusset',
            label: '130×62×8 Rail Gusset Plate — S355J0 (Elev. B)',
            dimsMm: '130 × 62 × 8 mm thk',
          });
          for (const bx of [-33, 33]) {
            addHorizontalGussetBolt(group, px + bx, railYs[0] + dy, flangeBackZ - 10, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (Elev. B, SSD 164)');
          }
        }
        for (const hy of [-54, 54]) {
          createBoxMm(group, 130, 8, 50, mat, {
            x: mm(px),
            y: mm(railYs[0] + hy),
            z: mm(postFrontZ + 8 + 25),
            name: 'rail1_horiz_gusset',
            label: '130×50×8 Horizontal Gusset Plate — S355J0 (Elev. B / Sec. A)',
            dimsMm: '130 × 50 × 8 mm thk',
          });
        }
        // Rail 2 & Rail 3: 240×130×8 gussets + 4× M16×45 bolts each (on Sec. C, Rail 3 is top rail so 170×130×8 flush w/ top)
        for (const rIdx of [1, 2]) {
          if (isSectionC && rIdx === 2) {
            addMesh(group, rail170GussetGeo, mat, {
              x: mm(px),
              y: mm(railYs[2] - 35),
              z: mm(postFrontZ + 4),
              name: 'rail3_gusset',
              label: '170×130×8 Rail Gusset Plate — S355J0 (SSD 165 Sec. C)',
              dimsMm: '130 × 170 × 8 mm thk',
            });
            for (const bx of [-33, 33]) {
              addHorizontalGussetBolt(group, px + bx, railYs[2] - 85, flangeBackZ, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (SSD 165 Sec. C)');
            }
          } else {
            addMesh(group, rail240GussetGeo, mat, {
              x: mm(px),
              y: mm(railYs[rIdx]),
              z: mm(postFrontZ + 4),
              name: `rail${rIdx + 1}_gusset`,
              label: '240×130×8 Rail Gusset Plate — S355J0 (Elev. B)',
              dimsMm: '130 × 240 × 8 mm thk',
            });
            for (const bx of [-33, 33]) {
              for (const dy of [-85, 85]) {
                addHorizontalGussetBolt(group, px + bx, railYs[rIdx] + dy, flangeBackZ, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (Elev. B, SSD 164)');
              }
            }
          }
        }
        // Rail 4 (Top on Sec. D only): 170×130×8 gusset (flush w/ top, 70mm below) + 2× M16×45 bolts (Elev. B)
        if (!isSectionC) {
          addMesh(group, rail170GussetGeo, mat, {
            x: mm(px),
            y: mm(railYs[3] - 35),
            z: mm(postFrontZ + 4),
            name: 'rail4_gusset',
            label: '170×130×8 Rail Gusset Plate — S355J0 (Elev. B)',
            dimsMm: '130 × 170 × 8 mm thk',
          });
          for (const bx of [-33, 33]) {
            addHorizontalGussetBolt(group, px + bx, railYs[3] - 85, flangeBackZ, postFrontZ + 8, mats, 'M16×45 S.S. Bolt (Elev. B, SSD 164)');
          }
        }

        // Bedding mortar + 410×430×40 baseplate (Section J)
        createBoxMm(group, 430, beddingH, 450, mats.mortarBed, {
          x: mm(px),
          y: mm(beddingH / 2),
          name: `bedding_${i}`,
          label: 'Cement/Sand Grout Bedding (SSD 164)',
          dimsMm: '430 × 450 × 25 mm',
        });
        const ssd164BpHoles = [];
        for (const bx of [-150, -50, 50, 150]) {
          for (const bz of [-165, 165]) {
            ssd164BpHoles.push({ x: bx, z: bz, r: 17 });
          }
        }
        addMesh(group, createPlateWithHolesGeoY(410, bpH, 430, ssd164BpHoles), mat, {
          x: mm(px),
          y: mm(beddingH + bpH / 2),
          name: `base_plate_${i}`,
          label: '410×430×40 Base Plate — S355J0 (Section J)',
          dimsMm: '410 × 430 × 40 mm thk',
        });

        // 8 Nos. M30 S.S. holding down bolts (4 rear, 4 front: X = ±150, ±50; Z = ±165)
        for (const bx of [-150, -50, 50, 150]) {
          for (const bz of [-165, 165]) {
            addAnchorBoltSet(group, px + bx, bz, bpTopY, bpTopY + 412.5, 30, mats, {
              label: 'M30 Holding Down Bolt (SSD 164 Section J)',
              anchorPlateBottomY: -412.5,
            });
          }
        }
        // 2× 410×75×25 anchor plates + 2× 12×12 cross bars (Section K)
        const ssd164AnchorGeo = createPlateWithHolesGeoY(410, 25, 75, [
          { x: -150, z: 0, r: 17 },
          { x: -50, z: 0, r: 17 },
          { x: 50, z: 0, r: 17 },
          { x: 150, z: 0, r: 17 },
        ]);
        for (const bz of [-165, 165]) {
          addMesh(group, ssd164AnchorGeo, mats.galvanizedSteel, {
            x: mm(px),
            y: mm(-400),
            z: mm(bz),
            isFooting: true,
            name: `anchor_plate_${i}`,
            label: '410×75×25 Anchor Plate (Section K)',
          });
        }
        for (const cbx of [-100, 100]) {
          createBoxMm(group, 12, 12, 255, mats.galvanizedSteel, {
            x: mm(px + cbx),
            y: mm(-381.5),
            z: 0,
            isFooting: true,
            name: `anchor_cross_bar_${i}`,
            label: '12×12 Anchor Cross Bar (Section K)',
          });
        }
      }

      // 4 Nos. 150×100×5 RHS Horizontal Rails (100 tall × 150 deep)
      // Per SSD 165: lower 3 rails continue straight horizontally through Section C post;
      // only Rail 4 (top) drops at 1:3 slope starting 500 mm past Section D post to land on Rail 3 mid-bay.
      for (let rIdx = 0; rIdx < railYs.length; rIdx++) {
        const rStart = totalRailStart;
        const rEnd = rIdx < 3 ? lowerRailEnd : totalRailEnd;
        const rLen = rEnd - rStart;
        addMesh(group, createHollowRhsGeoX(rLen, 100, 150, 5), mat, {
          x: mm((rStart + rEnd) / 2),
          y: mm(railYs[rIdx]),
          z: mm(railCenterZ),
          name: `pdn_rhs_rail_${rIdx}`,
          label: '150×100×5 RHS Parapet Rail — S355J0H (SSD 164)',
          dimsMm: `${Math.round(rLen)} × 150 × 100 mm`,
          materialName: 'Grade S355J0H RHS · Hot-Dip Galvanized',
        });
      }

      // Optional inclined bracing strut (150×100×6.3 RHS) at bridge movement joint
      if (hasStruts && bays >= 1) {
        const sStart = new THREE.Vector3(mm(startX + S), mm(railYs[3] - 40), mm(-20));
        const sEnd = new THREE.Vector3(mm(startX + 40), mm(bpTopY + 120), mm(-20));
        const dir = new THREE.Vector3().subVectors(sEnd, sStart);
        const sLen = dir.length();
        const mid = new THREE.Vector3().addVectors(sStart, sEnd).multiplyScalar(0.5);
        const sGeo = createHollowRhsGeoX(sLen * 1000, 100, 150, 6.3);
        const sMesh = addMesh(group, sGeo, mat, {
          x: mid.x,
          y: mid.y,
          z: mid.z,
          name: 'pdn_inclined_strut',
          label: '150×100×6.3 RHS Inclined Strut (SSD 164)',
          dimsMm: `${Math.round(sLen * 1000)} × 150 × 100 mm`,
        });
        sMesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
      }

      // Optional SSD 165 End Transition Bay (Detail 2):
      // Rail 4 runs 500 mm horizontally past last full-height UC post (Sec. D), then drops at 1:3 slope
      // to terminate flush on top of Rail 3 mid-bay between Sec. D and Sec. C posts (1339..1655 mm past Sec. D).
      if (hasEndTrans) {
        const x0 = lastFullPostX;
        const yTop4 = railYs[3] + 50; // bpTopY + 1380
        const yBot4 = railYs[3] - 50; // bpTopY + 1280
        const yTop3 = railYs[2] + 50; // bpTopY + 995
        const kneeDx = 500; // per SSD 165 Detail 2
        const xKnee = x0 + kneeDx;
        const slope = 1 / 3; // 1 vertical : 3 horizontal per Detail 2
        const alpha = Math.atan(slope);
        // Miter bisector keeps exact 100.0 mm perpendicular RHS height along both horizontal and 1:3 legs
        const miterOff = 100 * Math.tan(alpha / 2); // ~16.23 mm
        const xBotKnee = xKnee - miterOff;
        const xTopFoot = xKnee + (yTop4 - yTop3) / slope; // x0 + 500 + 3*385 = x0 + 1655 (Detail 4)
        const xBotFoot = xTopFoot - 100 * Math.sqrt(10); // x0 + 1338.77 (Detail 3)

        const makeRailSidePolyX = (ptsXYMm, depthZMm = 150) => {
          const s = new THREE.Shape();
          ptsXYMm.forEach(([x, y], idx) => {
            if (idx === 0) s.moveTo(mm(x), mm(y));
            else s.lineTo(mm(x), mm(y));
          });
          s.closePath();
          const geo = new THREE.ExtrudeGeometry(s, { depth: mm(depthZMm), bevelEnabled: false });
          geo.translate(0, 0, -mm(depthZMm / 2));
          return geo;
        };

        // 500 mm horizontal mitered stub past Section D post
        addMesh(group, makeRailSidePolyX([
          [x0, yBot4],
          [xBotKnee, yBot4],
          [xKnee, yTop4],
          [x0, yTop4],
        ], 150), mat, {
          x: 0,
          y: 0,
          z: mm(railCenterZ),
          name: 'ssd165_rail4_stub',
          label: 'Rail 4 Horizontal Stub — 500 mm (SSD 165 Detail 2)',
          dimsMm: '500 × 150 × 100 mm (mitered end)',
          materialName: 'Grade S355J0H RHS · Hot-Dip Galvanized',
        });

        // 1:3 sloped top rail drop landing flush on top of Rail 3 mid-bay
        addMesh(group, makeRailSidePolyX([
          [xBotKnee, yBot4],
          [xBotFoot, yTop3],
          [xTopFoot, yTop3],
          [xKnee, yTop4],
        ], 150), mat, {
          x: 0,
          y: 0,
          z: mm(railCenterZ),
          name: 'ssd165_rail4_drop',
          label: '1:3 Sloped Rail 4 Drop to Rail 3 (SSD 165 Detail 2–4)',
          dimsMm: '1:3 slope · 150 × 100 × 5 RHS (lands mid-bay)',
          materialName: 'Grade S355J0H RHS · Hot-Dip Galvanized',
        });
      }

      // 600mm min concrete edge plinth (SSD 164 Section J)
      addConcretePlinth(group, totalL + (hasEndTrans ? 500 : 300), 620, 460, mats, {
        zCenterMm: 30,
        label: 'Concrete Edge Plinth (≥600 mm wide, SSD 164)',
      });

      return {
        group,
        dimensionsMm: { length: totalL, width: 620, height: bpTopY + postH + 20 },
        summary: `SSD 164(1) · L3 PDN · ${bays}×${S}mm bays · 4×150×100×5 RHS${hasStruts ? ' + Strut' : ''}${hasEndTrans ? ' + SSD 165 Mid-Bay Drop' : ''}`,
      };
    },
  },
];
