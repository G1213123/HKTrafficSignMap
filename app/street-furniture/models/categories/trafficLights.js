import * as THREE from 'three';
import {
  mm,
  addMesh,
  createBoxMm,
  createCylMm,
  createDomeCapMm,
  createConcreteFootingMm,
} from '../geometryHelpers.js';

// Official HK TS 234 ("Light Signal Crossing") Red/Green Man silhouettes normalized to 512×512 canvas (r=240 around 256,256)
const TS234_RED_MAN_PATH = 'M216.7,295.3L216.7,298.0L211.4,298.0L208.8,295.3L206.2,295.3L203.5,284.9L203.5,282.2L203.5,277.0L200.9,269.1L198.3,258.6L193.0,242.9L190.4,235.0L187.8,224.5L187.8,221.9L187.8,203.5L190.4,195.7L190.4,187.8L190.4,182.6L190.4,177.3L193.0,174.7L193.0,166.8L195.7,161.6L198.3,159.0L198.3,153.7L203.5,145.8L206.2,143.2L214.0,138.0L216.7,138.0L219.3,135.3L221.9,135.3L224.5,135.3L229.8,132.7L237.6,130.1L240.3,127.5L237.6,124.9L235.0,117.0L232.4,109.1L232.4,106.5L229.8,101.2L229.8,96.0L229.8,93.4L232.4,88.1L232.4,85.5L237.6,77.6L237.6,75.0L242.9,72.4L242.9,69.8L248.1,69.8L250.8,67.1L258.6,67.1L263.9,67.1L269.1,69.8L277.0,72.4L279.6,72.4L284.9,77.6L284.9,80.3L287.5,88.1L287.5,93.4L287.5,96.0L287.5,98.6L287.5,109.1L284.9,111.7L284.9,114.4L282.2,117.0L282.2,119.6L282.2,124.9L282.2,127.5L282.2,130.1L287.5,132.7L292.7,132.7L298.0,135.3L300.6,138.0L305.8,140.6L311.1,145.8L316.3,151.1L319.0,159.0L321.6,166.8L324.2,174.7L326.8,182.6L329.4,187.8L329.4,195.7L329.4,206.2L329.4,214.0L329.4,240.3L329.4,248.1L326.8,256.0L326.8,263.9L324.2,269.1L319.0,274.4L313.7,279.6L316.3,287.5L316.3,290.1L316.3,295.3L316.3,298.0L308.5,303.2L305.8,303.2L303.2,300.6L298.0,300.6L298.0,303.2L300.6,329.4L303.2,360.9L311.1,421.2L313.7,423.9L316.3,426.5L321.6,429.1L324.2,431.7L329.4,437.0L321.6,439.6L298.0,439.6L277.0,439.6L271.7,408.1L269.1,376.7L263.9,342.6L258.6,311.1L256.0,342.6L253.4,376.7L248.1,408.1L245.5,439.6L221.9,439.6L190.4,439.6L190.4,431.7L193.0,429.1L195.7,426.5L203.5,421.2L211.4,418.6L216.7,358.3L219.3,326.8L221.9,298.0L216.7,295.3L219.3,292.7L216.7,295.3ZM224.5,237.6L227.1,224.5L227.1,219.3L227.1,214.0L227.1,198.3L229.8,182.6L224.5,185.2L224.5,187.8L221.9,195.7L221.9,198.3L219.3,203.5L219.3,208.8L219.3,216.7L216.7,227.1L216.7,232.4L216.7,237.6L219.3,245.5L219.3,253.4L221.9,256.0L221.9,258.6L224.5,261.2L224.5,250.8L224.5,237.6ZM292.7,221.9L292.7,235.0L292.7,250.8L292.7,266.5L295.3,266.5L298.0,261.2L298.0,258.6L300.6,250.8L300.6,227.1L303.2,211.4L303.2,206.2L300.6,200.9L298.0,187.8L298.0,185.2L295.3,182.6L292.7,179.9L292.7,208.8L292.7,221.9Z';
const TS234_GREEN_MAN_PATH = 'M248.1,68.7L256.0,68.7L258.6,68.7L261.3,68.7L263.9,68.7L266.5,68.7L269.2,71.4L274.5,74.0L277.1,76.7L277.1,79.3L279.7,81.9L279.7,84.6L279.7,87.2L282.4,87.2L282.4,89.8L282.4,92.5L282.4,95.1L285.0,100.4L285.0,105.7L285.0,108.3L287.6,108.3L285.0,118.9L285.0,121.5L279.7,121.5L277.1,124.1L274.5,126.8L274.5,129.4L274.5,132.0L274.5,137.3L287.6,142.6L292.9,145.2L295.6,147.9L300.8,150.5L303.5,153.1L303.5,155.8L306.1,158.4L308.7,161.1L314.0,169.0L319.3,176.9L321.9,182.2L324.6,187.4L329.8,190.1L332.5,195.3L335.1,198.0L343.0,205.9L350.9,211.2L356.2,213.8L361.5,216.4L369.4,219.1L380.0,221.7L382.6,224.4L387.9,227.0L390.5,229.6L390.5,232.3L390.5,234.9L390.5,237.5L387.9,240.2L385.2,242.8L382.6,245.5L380.0,245.5L377.3,245.5L374.7,245.5L369.4,245.5L364.1,245.5L358.9,245.5L353.6,242.8L343.0,240.2L332.5,234.9L324.6,229.6L319.3,227.0L308.7,219.1L298.2,208.5L295.6,216.4L295.6,221.7L292.9,232.3L292.9,277.1L298.2,292.9L303.5,308.7L311.4,324.6L316.7,337.8L324.6,353.6L332.5,366.8L343.0,380.0L353.6,393.1L356.2,393.1L358.9,390.5L361.5,390.5L364.1,387.9L366.8,387.9L369.4,387.9L372.0,387.9L374.7,387.9L374.7,390.5L377.3,390.5L377.3,393.1L374.7,395.8L374.7,398.4L372.0,401.1L369.4,406.3L361.5,411.6L356.2,419.5L348.3,424.8L340.4,432.7L337.8,430.1L335.1,427.4L332.5,422.2L327.2,414.2L314.0,398.4L300.8,377.3L285.0,353.6L271.8,335.1L258.6,316.7L253.4,308.7L248.1,303.5L242.8,314.0L234.9,327.2L216.4,358.9L205.9,374.7L198.0,390.5L195.3,395.8L192.7,401.1L190.1,406.3L190.1,409.0L190.1,411.6L192.7,414.2L198.0,419.5L200.6,422.2L200.6,424.8L203.3,424.8L203.3,427.4L200.6,430.1L198.0,430.1L198.0,432.7L195.3,432.7L192.7,430.1L187.4,430.1L184.8,430.1L176.9,424.8L169.0,422.2L161.1,416.9L155.8,414.2L150.5,411.6L153.1,403.7L158.4,393.1L163.7,380.0L171.6,366.8L192.7,319.3L198.0,311.4L200.6,303.5L203.3,295.6L205.9,290.3L208.5,282.4L208.5,274.5L211.2,266.5L213.8,258.6L213.8,248.1L216.4,234.9L216.4,229.6L216.4,224.4L216.4,216.4L216.4,211.2L216.4,205.9L216.4,203.3L216.4,200.6L216.4,195.3L213.8,192.7L213.8,190.1L211.2,190.1L208.5,192.7L203.3,198.0L200.6,203.3L198.0,205.9L195.3,211.2L192.7,216.4L190.1,221.7L187.4,227.0L184.8,248.1L182.2,258.6L182.2,266.5L182.2,269.2L179.5,271.8L179.5,274.5L176.9,274.5L174.2,277.1L171.6,277.1L166.3,277.1L166.3,274.5L163.7,274.5L163.7,271.8L161.1,271.8L161.1,269.2L161.1,266.5L158.4,263.9L158.4,261.3L158.4,253.4L155.8,248.1L158.4,242.8L158.4,234.9L158.4,229.6L158.4,224.4L161.1,216.4L161.1,211.2L163.7,203.3L163.7,198.0L166.3,192.7L169.0,187.4L171.6,182.2L174.2,179.5L198.0,153.1L205.9,145.2L211.2,142.6L213.8,140.0L219.1,137.3L224.4,134.7L229.6,132.0L232.3,132.0L234.9,132.0L242.8,132.0L242.8,126.8L242.8,121.5L237.5,118.9L234.9,110.9L234.9,108.3L232.3,105.7L232.3,103.0L232.3,100.4L232.3,95.1L232.3,92.5L232.3,87.2L234.9,84.6L234.9,81.9L237.5,76.7L240.2,74.0L242.8,74.0L245.5,71.4L248.1,68.7Z';

// High-res circular Fresnel-style LED lens texture for HK standing Red Man / walking Green Man (TS 234)
function createPedAspectTexture(isGreen, isLit) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx || !ctx.arc) return null;

  const cx = 256;
  const cy = 256;
  ctx.fillStyle = '#0e1114';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle circular radial glow
  const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 240);
  if (isLit) {
    grad.addColorStop(0, isGreen ? '#0b6e3c' : '#6e0d0d');
    grad.addColorStop(1, isGreen ? '#042615' : '#240505');
  } else {
    grad.addColorStop(0, '#1e2328');
    grad.addColorStop(1, '#0c0f12');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  // Concentric Fresnel optical rings
  ctx.strokeStyle = isLit ? (isGreen ? 'rgba(60,255,150,0.16)' : 'rgba(255,80,70,0.16)') : 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 3;
  for (let r = 60; r <= 230; r += 26) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const fg = isLit ? (isGreen ? '#25ff8c' : '#ff3b30') : (isGreen ? '#1b4731' : '#4a1b1b');
  ctx.fillStyle = fg;
  if (typeof Path2D !== 'undefined') {
    const manPath = new Path2D(isGreen ? TS234_GREEN_MAN_PATH : TS234_RED_MAN_PATH);
    ctx.fill(manPath, 'evenodd');
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Solid thick-walled circular Fresnel-style LED texture for vehicular aspects
function createVehLensTexture(rgbHex, dimHex, isLit) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx || !ctx.arc) return null;

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  if (isLit) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.22, rgbHex);
    grad.addColorStop(1, dimHex);
  } else {
    grad.addColorStop(0, dimHex);
    grad.addColorStop(1, '#101316');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle honeycomb / LED array dots
  ctx.fillStyle = isLit ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.05)';
  for (let y = 24; y < 236; y += 22) {
    for (let x = 24; x < 236; x += 22) {
      if (Math.hypot(x - 128, y - 128) < 112) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Outer bevel ring
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Helper: Extrude a shallow flat-backed SWARCO Futurit Mondial polycarbonate housing module
function createChamferedHousingGeo(frontW, rearW, depthMm, heightMm, cornerR = 12, bevel = 3) {
  const fw = mm(frontW / 2);
  const rw = mm(rearW / 2);
  const d = mm(depthMm);
  const cr = mm(Math.min(cornerR, frontW * 0.08));
  const fShoulder = mm(Math.min(52, depthMm * 0.36)); // straight front door lip before subtle side taper

  const shape = new THREE.Shape();
  shape.moveTo(-fw + cr, 0);
  shape.lineTo(fw - cr, 0);
  shape.quadraticCurveTo(fw, 0, fw, cr);
  shape.lineTo(fw, fShoulder);
  shape.lineTo(rw, d - cr * 0.8);
  shape.quadraticCurveTo(rw, d, rw - cr * 0.8, d);
  shape.lineTo(-rw + cr * 0.8, d);
  shape.quadraticCurveTo(-rw, d, -rw, d - cr * 0.8);
  shape.lineTo(-fw, fShoulder);
  shape.lineTo(-fw, cr);
  shape.quadraticCurveTo(-fw, 0, -fw + cr, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mm(heightMm),
    bevelEnabled: true,
    bevelThickness: mm(bevel),
    bevelSize: mm(bevel),
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, mm(heightMm / 2), 0);
  geo.rotateY(Math.PI);
  geo.translate(0, 0, mm(depthMm));
  geo.computeVertexNormals();
  return geo;
}

// Helper: Right-edge full-height hinge pin + bottom-left quarter-turn latch knob (Mondial photo detail)
function addMondialDoorHardwareMm(parent, wMm, hMm, zFrontMm, yMm, mat, namePrefix) {
  // Vertical cylindrical hinge pin along right (+X) front door seam
  createCylMm(parent, 5, 5, hMm - 18, mat, {
    x: mm(wMm / 2 - 4),
    y: mm(yMm),
    z: mm(zFrontMm - 3),
    name: `${namePrefix}_hinge_pin`,
    label: 'Door Hinge Pin (Right Edge)',
  }, 10);
  // Bottom-left (-X) quarter-turn latch knob
  createCylMm(parent, 6.5, 6.5, 10, mat, {
    x: mm(-wMm / 2 + 24),
    y: mm(yMm - hMm / 2 + 24),
    z: mm(zFrontMm + 5),
    rx: Math.PI / 2,
    name: `${namePrefix}_latch_knob`,
    label: 'Quarter-Turn Door Latch Knob',
  }, 12);
}

// Helper: Solid thick-walled TOP-mounted cutaway signal visor (cowl/hood) — guaranteed symmetric on +Y (TOP)!
function addTopSignalVisorMm(parent, lensRadiusMm, depthMm, zFrontMm, mat, yMm, name, label) {
  const innerR = mm(lensRadiusMm + 3);
  const wallT = mm(5);
  const outerR = innerR + wallT;
  // Angle measured from +Y (top = 0 rad): spans -110° to +110° (220° hood wrapping TOP & upper sides, open at BOTTOM!)
  const halfArc = (110 * Math.PI) / 180;
  const startA = Math.PI / 2 - halfArc; // right side (lower-right end of arch)
  const endA = Math.PI / 2 + halfArc;   // left side (lower-left end of arch)

  const arch = new THREE.Shape();
  arch.absarc(0, 0, outerR, startA, endA, false);
  arch.absarc(0, 0, innerR, endA, startA, true);
  arch.closePath();

  const geo = new THREE.ExtrudeGeometry(arch, {
    depth: mm(depthMm),
    bevelEnabled: false,
    curveSegments: 28,
  });
  // Cutaway side slope: pull front vertices (z = depth) smoothly back as y goes downward from top (+outerR)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z > mm(depthMm * 0.5)) {
      const y = pos.getY(i);
      // t = 0 at very top (+outerR), t = 1 at bottom tips (-outerR * 0.34)
      const t = Math.max(0, Math.min(1, (outerR - y) / (outerR * 1.45)));
      pos.setZ(i, z * (1 - 0.62 * t));
    }
  }
  geo.computeVertexNormals();

  addMesh(parent, geo, mat, {
    y: mm(yMm),
    z: mm(zFrontMm),
    name,
    label,
    dimsMm: `Ø${Math.round((lensRadiusMm + 8) * 2)} × ${Math.round(depthMm)} mm thick-walled hood`,
  });

  // Molded chamfered circular bezel ring framing each lens pocket
  const bezShape = new THREE.Shape();
  bezShape.absarc(0, 0, outerR + mm(6), 0, Math.PI * 2, false);
  const bezHole = new THREE.Path();
  bezHole.absarc(0, 0, mm(lensRadiusMm - 1), 0, Math.PI * 2, true);
  bezShape.holes.push(bezHole);
  const bezGeo = new THREE.ExtrudeGeometry(bezShape, {
    depth: mm(16),
    bevelEnabled: true,
    bevelThickness: mm(4),
    bevelSize: mm(3),
    bevelSegments: 2,
    curveSegments: 28,
  });
  addMesh(parent, bezGeo, mat, {
    y: mm(yMm),
    z: mm(zFrontMm - 4),
    name: `${name}_bezel`,
    label: 'Chamfered Circular Aspect Bezel Pod',
  });
}

// Simple hot-dip galvanized mild steel (GMS) L-bracket connecting pole to TOP or BOTTOM of signal module stack
// (Matches SWARCO Futurit Mondial side drawing & HK street installation with S.S. strap bands + bottom/top spigot)
function addGmsLBracketMm(parent, poleDiaMm, mountSurfaceY, isTop, ry, headBackZ, headD, housingMat, gmsMat, boltMat, namePrefix) {
  const g = new THREE.Group();
  g.rotation.y = ry;
  const r = poleDiaMm / 2;
  const armW = 54;
  const plateT = 6;
  const vertLegH = 72;
  const spigotH = 22;
  const spigotZ = headBackZ + headD * 0.5;
  const dir = isTop ? 1 : -1;

  // 1. Moulded flat mounting flange + round spigot boss on the module's top or bottom face
  createBoxMm(g, 118, 8, Math.min(headD - 24, 112), housingMat, {
    y: mm(mountSurfaceY + dir * 4),
    z: mm(spigotZ),
    name: `${namePrefix}_flange`,
    label: 'Module Mounting Flange Plate',
  });
  createCylMm(g, 26, 28, spigotH, housingMat, {
    y: mm(mountSurfaceY + dir * (spigotH / 2)),
    z: mm(spigotZ),
    name: `${namePrefix}_spigot`,
    label: 'Signal Head Mounting Spigot',
  }, 20);

  // 2. GMS L-bracket horizontal leg resting flush against outer end of spigot
  const horizY = mountSurfaceY + dir * (spigotH + plateT / 2);
  const armStartZ = r;
  const armEndZ = spigotZ + 32;
  const armLen = armEndZ - armStartZ;
  createBoxMm(g, armW, plateT, armLen, gmsMat, {
    y: mm(horizY),
    z: mm(armStartZ + armLen / 2),
    name: `${namePrefix}_arm`,
    label: 'GMS L-Bracket Horizontal Arm',
    dimsMm: `${armW} × ${Math.round(armLen)} × ${plateT} mm`,
  });

  // 3. Outer S.S. fixing bolt / washer clamping the horizontal leg into the spigot
  createCylMm(g, 11, 11, 7, boltMat, {
    y: mm(horizY + dir * (plateT / 2 + 3.5)),
    z: mm(spigotZ),
    name: `${namePrefix}_spigot_bolt`,
    label: 'Spigot Fixing Bolt & Washer',
  }, 6);

  // 4. GMS L-bracket vertical leg running flush against pole (upward for top bracket, downward for bottom bracket)
  const vertCenterY = mountSurfaceY + dir * (spigotH + plateT + vertLegH / 2 - plateT);
  createBoxMm(g, armW, vertLegH, plateT, gmsMat, {
    y: mm(vertCenterY),
    z: mm(r + plateT / 2),
    name: `${namePrefix}_vertical_leg`,
    label: 'GMS L-Bracket Vertical Leg',
    dimsMm: `${armW} × ${vertLegH} × ${plateT} mm`,
  });

  // 5. Twin stainless-steel strap bands: smooth tensioned Band-It curve wrapping tangentially around pole & vertical leg
  const bandT = 2.5;
  const bandH = 12;
  const halfLeg = armW / 2;
  const cornerR = 3.5;

  // Build smooth closed convex strap curve (offset = 0 inner, offset = bandT outer)
  const sampleTensionedStrapPts = (offsetMm) => {
    const rad = r + offsetMm;
    const rc = cornerR + offsetMm;
    const cY = r + plateT - cornerR; // center Y of the 2 rounded front corners
    const cX = halfLeg - cornerR;    // center ±X of the 2 rounded front corners
    const d = Math.hypot(cX, cY);
    const phi = Math.atan2(cY, cX);
    // Exact external tangent angle between corner circle (cX, cY, rc) and pole circle (0, 0, rad)
    const cosT = Math.max(-1, Math.min(1, (rad - rc) / d));
    const beta = Math.acos(cosT);
    const tanAngRight = phi - beta;           // right-side tangent angle (measured from +X toward +Z)
    const tanAngLeft = Math.PI - tanAngRight; // symmetric left-side tangent angle

    const pts = [];
    // Front-right rounded corner: from top (+PI/2) down to right tangent angle
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI / 2 - ((Math.PI / 2 - tanAngRight) * i) / 6;
      pts.push([mm(cX + rc * Math.cos(a)), mm(cY + rc * Math.sin(a))]);
    }
    // Right tangent straight onto pole -> smooth arc around back/sides -> left tangent
    const endArc = tanAngLeft - Math.PI * 2;
    const arcSteps = 40;
    for (let i = 0; i <= arcSteps; i++) {
      const a = tanAngRight + ((endArc - tanAngRight) * i) / arcSteps;
      pts.push([mm(rad * Math.cos(a)), mm(rad * Math.sin(a))]);
    }
    // Front-left rounded corner: from left tangent angle up to top (+PI/2)
    for (let i = 0; i <= 6; i++) {
      const a = tanAngLeft - ((tanAngLeft - Math.PI / 2) * i) / 6;
      pts.push([mm(-cX + rc * Math.cos(a)), mm(cY + rc * Math.sin(a))]);
    }
    return pts;
  };

  const makeBandShape = () => {
    const outerPts = sampleTensionedStrapPts(bandT);
    const innerPts = sampleTensionedStrapPts(0).reverse(); // opposite winding for clean hole
    const s = new THREE.Shape();
    outerPts.forEach(([px, py], i) => (i === 0 ? s.moveTo(px, py) : s.lineTo(px, py)));
    s.closePath();
    const h = new THREE.Path();
    innerPts.forEach(([px, py], i) => (i === 0 ? h.moveTo(px, py) : h.lineTo(px, py)));
    h.closePath();
    s.holes.push(h);
    return s;
  };
  const bandGeo = new THREE.ExtrudeGeometry(makeBandShape(), {
    depth: mm(bandH),
    bevelEnabled: false,
    curveSegments: 16,
  });
  bandGeo.rotateX(Math.PI / 2);
  bandGeo.translate(0, mm(bandH / 2), 0);

  for (const frac of [0.28, 0.72]) {
    const bandY = mountSurfaceY + dir * (spigotH + vertLegH * frac);
    addMesh(g, bandGeo, boltMat, {
      y: mm(bandY),
      name: `${namePrefix}_band`,
      label: 'Stainless Steel Pole Strap Band (Over Vertical Leg)',
    });
  }

  parent.add(g);
}

// Sculpted 3-aspect vehicular signal head — SWARCO Futurit Mondial housing (280/811/160 for Ø200; 360/1081/217 for Ø300)
function addVehicularSignalHead(group, poleDiaMm, headBottomY, lensDiaMm, phase, showBackingBoard, mats) {
  const is300 = lensDiaMm === 300;
  const modGap = 2;
  const modBevel = is300 ? 4 : 3;
  const headW = is300 ? 360 : 280;
  const rearW = is300 ? 322 : 248;
  const modTotalH = is300 ? 359 : 269; // 3×269 + 2×2 = 811mm (Ø200/210) | 3×359 + 2×2 = 1081mm (Ø300)
  const pitch = modTotalH + modGap;
  const headH = is300 ? 1081 : 811;
  const headD = is300 ? 217 : 160;
  const visorD = is300 ? 235 : 195;
  const poleR = poleDiaMm / 2;
  const armLen = 48;
  const headBackZ = poleR + armLen;
  const headFrontZ = headBackZ + headD;
  const headCenterY = headBottomY + headH / 2;

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x22262a,
    roughness: 0.48,
    metalness: 0.14,
    userData: { materialLabel: 'UV-Stabilized Polycarbonate (RAL 9005 Black, IP54, IR3)' },
  });
  const podMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d21,
    roughness: 0.46,
    metalness: 0.14,
    userData: { materialLabel: 'SWARCO Futurit Mondial Door Rim, Hinge & Visor' },
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0x626b63,
    roughness: 0.48,
    metalness: 0.36,
    userData: { materialLabel: 'L-Shaped Two-Point Mounting Bracket (Ref. Mondial)' },
  });

  // Two-point GMS L-shaped mounting brackets connected to the TOP and BOTTOM faces of the signal head stack
  addGmsLBracketMm(group, poleDiaMm, headBottomY, false, 0, headBackZ, headD, podMat, mats.galvanizedSteel, mats.stainlessSteel, 'veh_mount_bot');
  addGmsLBracketMm(group, poleDiaMm, headBottomY + headH, true, 0, headBackZ, headD, podMat, mats.galvanizedSteel, mats.stainlessSteel, 'veh_mount_top');

  // Optional pill-shaped black contrast backing board seated behind the front door lip (clears ped head & zero rear z-fighting)
  if (showBackingBoard) {
    const sidePad = is300 ? 185 : 175;
    const topBotPad = is300 ? 210 : 195;
    const bbW = headW + sidePad * 2;
    const bbH = headH + topBotPad * 2;
    const borderW = 50;
    const bbZ = headBackZ + headD - 20;

    const makePillPath = (wMm, hMm, isHole = false) => {
      const r = mm(Math.min(wMm, hMm) / 2);
      const halfStraight = mm(Math.max(0, hMm / 2 - Math.min(wMm, hMm) / 2));
      const p = isHole ? new THREE.Path() : new THREE.Shape();
      if (!isHole) {
        p.absarc(0, halfStraight, r, 0, Math.PI, false);
        p.absarc(0, -halfStraight, r, Math.PI, Math.PI * 2, false);
      } else {
        p.absarc(0, halfStraight, r, Math.PI, 0, true);
        p.absarc(0, -halfStraight, r, 0, -Math.PI, true);
      }
      p.closePath();
      return p;
    };

    const boardGeo = new THREE.ExtrudeGeometry(makePillPath(bbW, bbH, false), {
      depth: mm(6),
      bevelEnabled: false,
      curveSegments: 36,
    });
    addMesh(group, boardGeo, mats.paintedBlack, {
      y: mm(headCenterY),
      z: mm(bbZ),
      name: 'veh_backing_board',
      label: 'Contrast Signal Backing Board (Pill Shape)',
      dimsMm: `${bbW} × ${bbH} × 6 mm`,
    });

    const borderShape = makePillPath(bbW, bbH, false);
    borderShape.holes.push(makePillPath(bbW - borderW * 2, bbH - borderW * 2, true));
    const borderGeo = new THREE.ExtrudeGeometry(borderShape, {
      depth: mm(2),
      bevelEnabled: false,
      curveSegments: 36,
    });
    addMesh(group, borderGeo, mats.whiteBand, {
      y: mm(headCenterY),
      z: mm(bbZ + 6),
      name: 'veh_backing_border',
      label: 'Backing Board White Border (50 mm nominal)',
      dimsMm: `${borderW} mm border`,
    });
  }

  // 3 modular SWARCO Futurit Mondial aspect housings with 2mm hairline maintenance seams
  const headGroup = new THREE.Group();
  headGroup.position.set(0, mm(headCenterY), 0);
  const modBodyH = modTotalH - modBevel * 2;
  const modGeo = createChamferedHousingGeo(headW - modBevel * 2, Math.max(rearW - modBevel * 2, 40), headD, modBodyH, is300 ? 8 : 6, modBevel);

  // Recessed inter-module mounting/cable connector necks bridging the 2mm seams
  for (const gy of [pitch / 2, -pitch / 2]) {
    createCylMm(headGroup, is300 ? 28 : 24, is300 ? 28 : 24, modGap + modBevel * 2 + 8, podMat, {
      y: mm(gy),
      z: mm(headBackZ + headD * 0.5),
      name: 'veh_module_connector',
      label: 'Inter-Module Cable / Hinge Spigot',
    }, 20);
  }

  // 3 circular cylindrical aspect pods (Red top, Amber middle, Green bottom) + Mondial hinge/latch + TOP visors
  const lensSpecs = [
    { key: 'red', y: pitch, hex: '#ff2b1c', dim: '#4d100e', emissive: 0xff2b1c, label: `Red Aspect (Ø${lensDiaMm} mm)` },
    { key: 'amber', y: 0, hex: '#ffad00', dim: '#523508', emissive: 0xffaa00, label: `Amber Aspect (Ø${lensDiaMm} mm)` },
    { key: 'green', y: -pitch, hex: '#14e874', dim: '#0c3d22', emissive: 0x10dc6c, label: `Green Aspect (Ø${lensDiaMm} mm)` },
  ];
  for (const sp of lensSpecs) {
    addMesh(headGroup, modGeo, housingMat, {
      y: mm(sp.y),
      z: mm(headBackZ),
      name: `veh_signal_housing_${sp.key}`,
      label: `${sp.key.toUpperCase()} Mondial Module (Ø${lensDiaMm} mm)`,
      dimsMm: `${headW} × ${headD} × ${modTotalH} mm`,
    });
    addMondialDoorHardwareMm(headGroup, headW, modTotalH, headFrontZ, sp.y, podMat, `veh_${sp.key}`);

    const isLit = phase === sp.key;
    // Slight forward cylindrical pod shoulder
    createCylMm(headGroup, lensDiaMm / 2 + 18, lensDiaMm / 2 + 24, 24, housingMat, {
      y: mm(sp.y),
      z: mm(headFrontZ + 4),
      rx: Math.PI / 2,
      name: `veh_pod_${sp.key}`,
      label: `${sp.key.toUpperCase()} Aspect Pod`,
    }, 28);
    // Circular Fresnel LED lens
    const tex = createVehLensTexture(sp.hex, sp.dim, isLit);
    const lensMat = new THREE.MeshStandardMaterial({
      map: tex || undefined,
      color: tex ? 0xffffff : (isLit ? sp.emissive : 0x22262b),
      emissive: isLit ? sp.emissive : 0x000000,
      emissiveIntensity: isLit ? 1.1 : 0,
      roughness: 0.2,
      metalness: 0.08,
      userData: { materialLabel: `LED Signal Lens — ${sp.label}` },
    });
    createCylMm(headGroup, lensDiaMm / 2, lensDiaMm / 2, 10, lensMat, {
      y: mm(sp.y),
      z: mm(headFrontZ + 12),
      rx: Math.PI / 2,
      name: `veh_lens_${sp.key}`,
      label: sp.label,
    }, 28);
    // Thick-walled TOP-mounted cutaway visor hood
    addTopSignalVisorMm(headGroup, lensDiaMm / 2, visorD, headFrontZ + 14, podMat, sp.y, `veh_visor_${sp.key}`, `${sp.key.toUpperCase()} Signal Visor Hood`);
  }

  group.add(headGroup);
  return { headW, headH, headD, headTopY: headBottomY + headH };
}

// Sculpted 2-aspect pedestrian signal head — SWARCO Futurit Mondial 2-aspect (280/531/160 mm, Ø200 lens)
function addPedestrianHeadAndButton(group, poleDiaMm, pedBottomY, pedPhase, pedSide, mats) {
  const dir = pedSide === 'left' ? -1 : 1; // right (+X) default
  const ry = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
  const poleR = poleDiaMm / 2;
  const armLen = 88;
  const lensDia = 200;
  const pedGap = 2;
  const pedBevel = 3;
  const pedW = 280;
  const rearW = 248;
  const pedModTotalH = 264.5; // 2×264.5 + 2 = 531mm exact Mondial 2-aspect height
  const pedPitch = pedModTotalH + pedGap;
  const pedH = 531;
  const pedD = 160;
  const visorD = 155;

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x22262a,
    roughness: 0.48,
    metalness: 0.14,
    userData: { materialLabel: 'UV-Stabilized Polycarbonate (RAL 9005 Black, IP54, IR3)' },
  });
  const podMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d21,
    roughness: 0.46,
    metalness: 0.14,
    userData: { materialLabel: 'SWARCO Futurit Mondial Door Rim, Hinge & Visor' },
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0x626b63,
    roughness: 0.48,
    metalness: 0.36,
    userData: { materialLabel: 'L-Shaped Two-Point Mounting Bracket (Ref. Mondial)' },
  });

  // Two-point GMS L-shaped mounting brackets connected to the TOP and BOTTOM faces of the pedestrian head stack
  const pedCenterY = pedBottomY + pedH / 2;
  const headBackZ = poleR + armLen;
  const headFrontZ = headBackZ + pedD;
  addGmsLBracketMm(group, poleDiaMm, pedBottomY, false, ry, headBackZ, pedD, podMat, mats.galvanizedSteel, mats.stainlessSteel, 'ped_mount_bot');
  addGmsLBracketMm(group, poleDiaMm, pedBottomY + pedH, true, ry, headBackZ, pedD, podMat, mats.galvanizedSteel, mats.stainlessSteel, 'ped_mount_top');

  const pedGroup = new THREE.Group();
  pedGroup.position.set(0, mm(pedCenterY), 0);
  pedGroup.rotation.y = ry;

  // 2 modular SWARCO Futurit Mondial pedestrian aspect housings with 2mm hairline seam
  const pedModBodyH = pedModTotalH - pedBevel * 2;
  const pedModGeo = createChamferedHousingGeo(pedW - pedBevel * 2, Math.max(rearW - pedBevel * 2, 40), pedD, pedModBodyH, 6, pedBevel);

  createCylMm(pedGroup, 22, 22, pedGap + pedBevel * 2 + 8, podMat, {
    z: mm(headBackZ + pedD * 0.5),
    name: 'ped_module_connector',
    label: 'Inter-Module Cable / Hinge Spigot',
  }, 20);

  for (const [key, yOff, isGreen] of [['red', pedPitch / 2, false], ['green', -pedPitch / 2, true]]) {
    addMesh(pedGroup, pedModGeo, housingMat, {
      y: mm(yOff),
      z: mm(headBackZ),
      name: `ped_signal_housing_${key}`,
      label: `${isGreen ? 'Green' : 'Red'} Man Mondial Module (Ø${lensDia} mm)`,
      dimsMm: `${pedW} × ${pedD} × ${pedModTotalH} mm`,
    });
    addMondialDoorHardwareMm(pedGroup, pedW, pedModTotalH, headFrontZ, yOff, podMat, `ped_${key}`);

    const isLit = pedPhase === key;
    // Cylindrical pod shoulder
    createCylMm(pedGroup, lensDia / 2 + 16, lensDia / 2 + 21, 22, housingMat, {
      y: mm(yOff),
      z: mm(headFrontZ + 3),
      rx: Math.PI / 2,
      name: `ped_pod_${key}`,
      label: `${isGreen ? 'Green' : 'Red'} Man Aspect Pod`,
    }, 28);
    // CIRCULAR Red Man / Green Man Fresnel lens disc (NOT square!)
    const tex = createPedAspectTexture(isGreen, isLit);
    const lensMat = new THREE.MeshStandardMaterial({
      map: tex || undefined,
      color: tex ? 0xffffff : (isLit ? (isGreen ? 0x22ff88 : 0xff3b30) : 0x22252a),
      emissive: isLit ? (isGreen ? 0x16a34a : 0xdc2626) : 0x000000,
      emissiveIntensity: isLit ? 0.8 : 0,
      roughness: 0.22,
      userData: { materialLabel: isGreen ? 'Walking Green Man Circular Aspect' : 'Standing Red Man Circular Aspect' },
    });
    const lensDiscGeo = new THREE.CircleGeometry(mm(lensDia / 2), 32);
    addMesh(pedGroup, lensDiscGeo, lensMat, {
      y: mm(yOff),
      z: mm(headFrontZ + 16),
      name: `ped_lens_${key}`,
      label: isGreen ? 'Walking Green Man Circular Aspect' : 'Standing Red Man Circular Aspect',
      dimsMm: `Ø${lensDia} mm circular lens`,
    });
    // Thick-walled TOP-mounted cutaway visor hood
    addTopSignalVisorMm(pedGroup, lensDia / 2, visorD, headFrontZ + 14, podMat, yOff, `ped_visor_${key}`, `${isGreen ? 'Green' : 'Red'} Man Visor Hood`);
  }
  group.add(pedGroup);

  // Exact DWG curved pie-sector speaker unit (matches AutoCAD screenshot):
  // Top view: concave inner arc hugging Ø114.3 pole, straight flaring side walls, convex circular outer arc.
  // Curved front face: top ~28% solid slate-grey fascia + 3 horizontal rows of crisp vertical acoustic slots.
  const createSpeakerGrilleTexture = () => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx || !ctx.fillRect) return null;

    // Dark slate-grey curved front fascia
    ctx.fillStyle = '#484d55';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle outer bezel border blending cleanly with matching outer shell
    ctx.strokeStyle = '#535861';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 504);

    // 3 horizontal bands of vertical acoustic louver slots (lower ~72%, matching DWG render)
    const rowTops = [152, 270, 388];
    const rowH = 92;
    const slotCount = 34;
    const padX = 28;
    const usableW = 512 - padX * 2;
    const pitch = usableW / slotCount;
    const slotW = Math.max(4, pitch * 0.56);

    for (const ry0 of rowTops) {
      for (let i = 0; i < slotCount; i++) {
        const sx = padX + i * pitch + (pitch - slotW) / 2;
        ctx.fillStyle = '#14171a';
        ctx.fillRect(sx, ry0, slotW, rowH);
        // Subtle metallic inner edge highlight so slots read crisp against dark fascia
        ctx.fillStyle = 'rgba(215, 222, 232, 0.35)';
        ctx.fillRect(sx + slotW - 1.5, ry0, 1.5, rowH);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const spkBodyMat = new THREE.MeshStandardMaterial({
    color: 0x484d55,
    roughness: 0.46,
    metalness: 0.25,
    userData: { materialLabel: 'Audible Speaker Wedge Housing (Dark Slate Grey)' },
  });
  const spkGrilleTex = createSpeakerGrilleTexture();
  const spkFrontMat = new THREE.MeshStandardMaterial({
    map: spkGrilleTex || undefined,
    color: spkGrilleTex ? 0xffffff : 0x3b4046,
    roughness: 0.46,
    metalness: 0.25,
    side: THREE.DoubleSide,
    userData: { materialLabel: 'Speaker Curved Slotted Acoustic Face' },
  });

  // 1. Audible Speaker Unit (y = 1995..2235 mm, H = 240 mm, arc-tapered sector wedge on pedestrian side)
  const spkY = 2115;
  const spkH = 240;
  const rInner = poleR - 1; // snug flush seat against Ø114.3 pole cylinder
  const rOuter = 225;
  const halfAngIn = (46 * Math.PI) / 180;  // concave arc hugging pole side
  const halfAngOut = (27 * Math.PI) / 180; // convex arc width ≈ 204 mm

  const spkShape = new THREE.Shape();
  // Build in 2D XY (which maps to XZ around +X after rotateX(+PI/2))
  spkShape.absarc(0, 0, mm(rOuter), -halfAngOut, halfAngOut, false);
  spkShape.lineTo(mm(rInner * Math.cos(halfAngIn)), mm(rInner * Math.sin(halfAngIn)));
  spkShape.absarc(0, 0, mm(rInner), halfAngIn, -halfAngIn, true);
  spkShape.closePath();

  const spkGeo = new THREE.ExtrudeGeometry(spkShape, {
    depth: mm(spkH),
    bevelEnabled: false,
    curveSegments: 28,
  });
  spkGeo.rotateX(Math.PI / 2);
  spkGeo.translate(0, mm(spkH / 2), 0);
  spkGeo.computeVertexNormals();

  // Build exact curved front grille arc strip with clean 0..1 UVs (0.8 mm proud of rOuter -> zero z-fighting!)
  const arcSegs = 28;
  const gR = mm(rOuter + 0.8);
  const gHalfH = mm(spkH / 2 - 4);
  const gHalfA = halfAngOut * 0.96;
  const gPos = [];
  const gUv = [];
  const gIdx = [];
  for (let i = 0; i <= arcSegs; i++) {
    const t = i / arcSegs;
    const a = -gHalfA + gHalfA * 2 * t;
    const gx = gR * Math.cos(a);
    const gz = gR * Math.sin(a);
    // Bottom vertex (v = 0) & top vertex (v = 1)
    gPos.push(gx, -gHalfH, gz, gx, gHalfH, gz);
    gUv.push(t, 0, t, 1);
    if (i < arcSegs) {
      const k = i * 2;
      gIdx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const grilleGeo = new THREE.BufferGeometry();
  grilleGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  grilleGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUv, 2));
  grilleGeo.setIndex(gIdx);
  grilleGeo.computeVertexNormals();

  const spkGroup = new THREE.Group();
  spkGroup.position.set(0, mm(spkY), 0);
  spkGroup.rotation.y = dir === 1 ? 0 : Math.PI; // points straight along +X (right) or -X (left)
  addMesh(spkGroup, spkGeo, spkBodyMat, {
    name: 'speaker_wedge_body',
    label: 'Audible Speaker Unit (Arc-Tapered Sector Wedge, H = 240mm)',
    dimsMm: `Ø${Math.round(rOuter * 2)} arc × ${spkH} H mm`,
    materialName: 'Weatherproof Cast Aluminium Housing · Traffic Grey',
  });
  addMesh(spkGroup, grilleGeo, spkFrontMat, {
    name: 'speaker_curved_grille',
    label: 'Speaker Curved 3-Band Acoustic Grille',
  });
  group.add(spkGroup);

  // 2. Yellow Touch Sensor / Push-Button Unit (EXACT DWG curved fin/teardrop profile — NO text, NO real button!)
  // Measured from Civil 3D Object Sheet Side Elevation:
  //   y = 994..1185 mm (H = 196 mm), max projection = 43 mm, mounted flush on vehicular (+Z) side of pole!
  //   Side profile (height above bottom : projection mm): 0:31, 6:37, 37:43, 68:43, 98:43, 129:37, 160:25, 190:6
  const btnMat = new THREE.MeshStandardMaterial({
    color: 0xeeb422,
    roughness: 0.36,
    metalness: 0.08,
    userData: { materialLabel: 'Yellow Touch Sensor Housing (BS 381C Yellow)' },
  });
  const btnBaseY = 994;
  const btnWidthMm = 88;
  const btnShape = new THREE.Shape();
  // Cross-section in XY where X = projection from pole surface (0 = flush into pole), Y = height from bottom (0..196)
  btnShape.moveTo(mm(-14), mm(0));
  btnShape.lineTo(mm(31), mm(0));
  btnShape.quadraticCurveTo(mm(40), mm(4), mm(43), mm(37));
  btnShape.lineTo(mm(43), mm(98));
  btnShape.bezierCurveTo(mm(43), mm(136), mm(24), mm(174), mm(6), mm(190));
  btnShape.quadraticCurveTo(mm(0), mm(196), mm(-14), mm(196));
  btnShape.closePath();

  const btnGeo = new THREE.ExtrudeGeometry(btnShape, {
    depth: mm(btnWidthMm),
    bevelEnabled: true,
    bevelThickness: mm(6),
    bevelSize: mm(5),
    bevelSegments: 3,
    curveSegments: 16,
  });
  // Center width along Z, then rotate so projection (+X) points straight out along +Z (vehicular head side)
  btnGeo.translate(0, 0, -mm(btnWidthMm / 2));
  btnGeo.rotateY(-Math.PI / 2);

  addMesh(group, btnGeo, btnMat, {
    y: mm(btnBaseY),
    z: mm(poleR),
    name: 'touch_sensor_unit',
    label: 'Yellow Touch Sensor Unit (y = 994–1185mm, Curved Fin Profile)',
    dimsMm: `${btnWidthMm} × 43 × 196 mm`,
    materialName: 'Moulded Polymer / Die-Cast Aluminium · Safety Yellow',
  });
}

// Common pole + chamfered collar ring + dome cap + footing matching CEDD Object Sheets
function addSignalPole(group, poleDiaMm, poleTopY, mats) {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x7a8072, // authentic olive-grey finish from CEDD BIM Object Sheet renders
    metalness: 0.42,
    roughness: 0.46,
    userData: { materialLabel: '100mm NB G.I. Signal Pole (Olive-Grey)' },
  });
  const embed = 600;
  createCylMm(group, poleDiaMm / 2, poleDiaMm / 2, poleTopY + embed, poleMat, {
    y: mm((poleTopY - embed) / 2),
    name: 'signal_pole_chs',
    label: `Ø${poleDiaMm} mm (100 NB) Traffic Signal Pole`,
    dimsMm: `Ø${poleDiaMm} × ${poleTopY + embed} mm`,
    materialName: 'Galvanized Steel Tube · Painted Traffic Signal Grey',
  }, 28);
  // Stepped collar ring & rounded dome cap
  createCylMm(group, poleDiaMm / 2 + 5, poleDiaMm / 2 + 5, 22, poleMat, {
    y: mm(poleTopY - 11),
    name: 'signal_pole_cap_collar',
    label: 'Signal Pole Cap Collar',
  }, 28);
  createDomeCapMm(group, poleDiaMm * 0.56, poleDiaMm / 2 + 5, poleMat, {
    y: mm(poleTopY),
    name: 'signal_pole_cap',
    label: 'Signal Pole Top Dome Cap',
  });
  // Concrete foundation (500×500×600 Grade 20/20 per HyD H 2146 / EM(A1)-15348 reference)
  createConcreteFootingMm(group, 500, 500, embed, { w: 200, h: 8, d: 200, yOffsetFromBottom: 80 }, mats);
}

export const TRAFFIC_LIGHT_MODELS = [
  {
    id: 'ftl_tlp_veh',
    drawingNo: 'Vehicular',
    title: 'Vehicular Traffic Light',
    category: 'Traffic Lights',
    pdfUrl: 'https://www.td.gov.hk/en/transport_in_hong_kong/traffic_light/index.html',
    description: 'Standard Hong Kong vehicular traffic light pole (SWARCO Futurit Mondial housing, Ø200/Ø300mm aspects): Ø114.3mm (100mm NB) olive-grey G.I. pole with modular UV-stabilized polycarbonate housings (280×811×160mm for Ø200; 360×1081×217mm for Ø300), right-side hinge pins & bottom-left latch knobs, circular Fresnel LED lenses, top cutaway visors, two-point L-brackets, optional pill backing board, and 500×500×600 Grade 20/20 foundation.',
    specs: {
      steel: 'Ø114.3mm (100mm NB) G.I. Signal Pole + L-Brackets (105/183/240mm ref.) & M10 S.S. Bolts',
      concrete: 'Grade 20/20 Concrete Foundation (500×500×600mm, Ref. H 2146 / EM(A1)-15348)',
      finish: 'Olive-Grey Pole; SWARCO Futurit Mondial Polycarbonate (RAL 9005, IP54 EN 60529, IR3, EN 12368, Class II)',
      notes: 'Housing per SWARCO Futurit Mondial datasheet (280/811/160mm w/ Ø200 HK aspect; 360/1081/217mm for Ø300). Backing board (630×1200mm for Ø200; 730×1501mm for Ø300) has no fabrication table in TPDM Vol. 4 — sized from TPDM Vol. 2 Ch. 3 central reserve allowances (1.65m vs 1.30m for Ø200; 1.95m vs 1.40m for Ø300) with a nominal 50mm white border (UK TSRGD / BS 505: 45–55mm).',
    },
    params: [
      { key: 'poleHeight', label: 'Pole Height Above Ground', type: 'range', min: 3200, max: 4200, step: 100, default: 3600, unit: 'mm' },
      {
        key: 'lensDia',
        label: 'Aspect Diameter (TPDM Vol. 4)',
        type: 'select',
        options: [
          { value: 200, label: 'Ø200 mm (Standard Urban)' },
          { value: 300, label: 'Ø300 mm (High-Conspicuity)' },
        ],
        default: 200,
      },
      {
        key: 'phase',
        label: 'Active Signal Phase',
        type: 'select',
        options: [
          { value: 'red', label: 'Red (Stop)' },
          { value: 'amber', label: 'Amber (Caution)' },
          { value: 'green', label: 'Green (Go)' },
          { value: 'off', label: 'All Off' },
        ],
        default: 'green',
      },
      { key: 'backingBoard', label: 'Contrast Backing Board', type: 'toggle', default: false },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const poleDia = 114.3;
      const poleH = Number(params.poleHeight) || 3600;
      const lensDia = Number(params.lensDia) || 200;
      const headH = lensDia === 300 ? 1081 : 811;
      const headBotY = poleH - 120 - headH;

      addSignalPole(group, poleDia, poleH, mats);
      addVehicularSignalHead(group, poleDia, headBotY, lensDia, params.phase || 'green', Boolean(params.backingBoard), mats);

      return {
        group,
        dimensionsMm: { length: lensDia + 280, width: 520, height: poleH + 60 },
        summary: `Vehicular Traffic Light · Ø114.3 pole (${poleH}mm) · 3× Ø${lensDia} aspects`,
      };
    },
  },

  {
    id: 'ftl_tlp_veh_ped',
    drawingNo: 'Veh. & Ped.',
    title: 'Vehicular & Pedestrian Traffic Light',
    category: 'Traffic Lights',
    pdfUrl: 'https://www.td.gov.hk/en/transport_in_hong_kong/traffic_light/index.html',
    description: 'Standard Hong Kong combined vehicular and pedestrian traffic light pole (SWARCO Futurit Mondial housings, TS 234 Red/Green Man, eATS guidelines): Ø114.3mm (100mm NB) pole with 3-aspect vehicular head (280×811×160mm for Ø200; 360×1081×217mm for Ø300), perpendicular 2-aspect pedestrian head (280×531×160mm, Ø200 TS 234 lenses), 1950mm louvered eATS audible speaker, and 1050mm yellow contactless touch sensor.',
    specs: {
      steel: 'Ø114.3mm (100mm NB) G.I. Signal Pole + L-Brackets (105/183/240mm ref.) & M10 S.S. Bolts',
      concrete: 'Grade 20/20 Concrete Foundation (500×500×600mm, Ref. H 2146 / EM(A1)-15348)',
      finish: 'Olive-Grey Pole; SWARCO Futurit Mondial Polycarbonate (RAL 9005, IP54, IR3, EN 12368, Class II); Yellow eATS Unit',
      notes: 'Housings per SWARCO Futurit Mondial datasheet (280/811/160 & 280/531/160 w/ Ø200 HK aspect; 360/1081/217 for Ø300). Speaker at 1.85–2.0m (1950mm shown); touch sensor at 0.9–1.2m (1050mm shown) per TD eATS guidelines. Backing board (630×1200mm for Ø200; 730×1501mm for Ø300) sized from TPDM Vol. 2 Ch. 3 central reserve allowances (1.65m vs 1.30m for Ø200; 1.95m vs 1.40m for Ø300) with a nominal 50mm white border (UK TSRGD / BS 505: 45–55mm).',
    },
    params: [
      { key: 'poleHeight', label: 'Pole Height Above Ground', type: 'range', min: 3400, max: 4400, step: 100, default: 3700, unit: 'mm' },
      {
        key: 'lensDia',
        label: 'Vehicular Aspect Dia.',
        type: 'select',
        options: [
          { value: 200, label: 'Ø200 mm (Standard Urban)' },
          { value: 300, label: 'Ø300 mm (High-Conspicuity)' },
        ],
        default: 200,
      },
      {
        key: 'vehPhase',
        label: 'Vehicular Signal Phase',
        type: 'select',
        options: [
          { value: 'red', label: 'Red (Stop)' },
          { value: 'amber', label: 'Amber (Caution)' },
          { value: 'green', label: 'Green (Go)' },
          { value: 'off', label: 'All Off' },
        ],
        default: 'red',
      },
      {
        key: 'pedPhase',
        label: 'Pedestrian Signal Phase',
        type: 'select',
        options: [
          { value: 'green', label: 'Green Man (Walk)' },
          { value: 'red', label: 'Red Man (Do Not Walk)' },
          { value: 'off', label: 'All Off' },
        ],
        default: 'green',
      },
      {
        key: 'pedSide',
        label: 'Pedestrian Head Side',
        type: 'select',
        options: [
          { value: 'right', label: 'Right Side (+X, Object Sheet)' },
          { value: 'left', label: 'Left Side (-X)' },
        ],
        default: 'right',
      },
      { key: 'backingBoard', label: 'Vehicular Backing Board', type: 'toggle', default: false },
    ],
    build(params, mats) {
      const group = new THREE.Group();
      const poleDia = 114.3;
      const poleH = Number(params.poleHeight) || 3700;
      const lensDia = Number(params.lensDia) || 200;
      const headH = lensDia === 300 ? 1081 : 811;
      const vehBotY = poleH - 120 - headH;
      const pedBotY = Math.max(2050, vehBotY - 360);

      addSignalPole(group, poleDia, poleH, mats);
      addVehicularSignalHead(group, poleDia, vehBotY, lensDia, params.vehPhase || 'red', Boolean(params.backingBoard), mats);
      addPedestrianHeadAndButton(group, poleDia, pedBotY, params.pedPhase || 'green', params.pedSide || 'right', mats);

      return {
        group,
        dimensionsMm: { length: 680, width: 700, height: poleH + 60 },
        summary: `Vehicular & Pedestrian Traffic Light · Ø114.3 (${poleH}mm) · eATS speaker & touch sensor`,
      };
    },
  },
];
