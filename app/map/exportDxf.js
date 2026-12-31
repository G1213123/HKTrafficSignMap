import Drawing from 'dxf-writer';
import proj4 from 'proj4';
import * as turf from '@turf/turf';
import { getLineDefinition } from './lineStyles';
import { rmDimensionDict } from './layerConfig';
import { roadMarkShapes, trafficLightShapes } from './svgShapes';
import { getIconUrl, getFirebaseAssetUrl } from './mapUtils';

const EPSG_2326_DEF =
    '+proj=tmerc +lat_0=22.3121333333333 +lon_0=114.178555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,-0.067753,2.243648,1.158828,-1.094246 +units=m +no_defs +type=crs';

const EARTH_METERS_PER_DEGREE = 111320;
const YL_BOX_HATCH_SPACING_METERS = 2;

const ICON_LINE_LAYERS = new Set([
    'csdi:DTAD_RD_MARK_LINE',
    'csdi:DTAD_RD_MARK_LINE_C',
    'csdi:DTAD_LV22_LINE',
    'csdi:DTAD_TG_PATH_LINE',
    'csdi:DTAD_RAILING_LINE',
    'csdi:DTAD_RST_ZONE_LINE',
    'csdi:DTAD_YL_BOX_LINE',
]);

const ensureEpsg2326 = () => {
    try {
        proj4.defs('EPSG:2326', EPSG_2326_DEF);
    } catch {
        // Ignore if already registered
    }
};

export const projectToHkGrid = (coord) => {
    ensureEpsg2326();
    const [x, y] = proj4('WGS84', 'EPSG:2326', [Number(coord[0]), Number(coord[1])]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [x, y];
};

const normalizeElevationValue = (value) => {
    if (value === null || value === undefined || String(value).trim() === '') return 'AT-GRADE';
    return String(value).trim().toUpperCase();
};

const matchesElevationFilter = (feature, elevationFilter) => {
    if (!elevationFilter || elevationFilter === 'ALL') return true;
    return normalizeElevationValue(feature?.properties?.ELEVATION) === elevationFilter;
};

const normalizeText = (value) => String(value || '').trim().toUpperCase();

const normalizeTsSignId = (signId) => {
    const raw = String(signId || '').trim();
    if (!raw) return '';
    return raw.replace(/^TS[_-]?/i, '');
};

export const sanitizeDxfName = (name, maxLen = 64) => {
    const cleaned = String(name || 'DEFAULT')
        .toUpperCase()
        .replace(/[^A-Z0-9_-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '');
    return (cleaned || 'DEFAULT').slice(0, maxLen);
};

const shortLayerName = (typeName) =>
    sanitizeDxfName(String(typeName || 'LAYER').replace(/^csdi:/i, '').replace(/^DTAD_/i, ''), 32);

const formatNumForName = (n) => {
    const rounded = Math.round(Number(n) * 1000) / 1000;
    return String(rounded).replace('-', 'N').replace('.', 'P');
};

/**
 * Map CSS hex/keyword color to AutoCAD Color Index (ACI).
 * Uses ACI 7 (white/black adaptive foreground) for black/white/default.
 */
const colorToAci = (color) => {
    if (!color) return 7;
    const c = String(color).trim().toLowerCase();
    if (c === 'none' || c === 'transparent') return null;
    if (c === 'black' || c === 'white' || c === '#000' || c === '#000000' || c === '#fff' || c === '#ffffff') return 7;
    if (c === 'yellow' || c === '#ffef00' || c === '#ffff00' || c === '#f2d54a' || c === '#f2e221' || c === '#ffd37f') return 2;
    if (c === 'red' || c === '#ff0000' || c === '#fe0000' || c === '#ef4444' || c === '#dc3545') return 1;
    if (c === 'green' || c === '#00ff00' || c === '#22c55e' || c === '#008000') return 3;
    if (c === 'cyan' || c === '#00ffff') return 4;
    if (c === 'blue' || c === '#0000ff' || c === '#007bff') return 5;
    if (c === 'fuchsia' || c === 'magenta' || c === '#ff00ff') return 6;
    if (c === '#ff6a00' || c === 'orange') return 30;
    if (c.startsWith('#') && (c.length === 7 || c.length === 4)) {
        const hex = c.length === 4
            ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3]
            : c.slice(1);
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
            if (r > 200 && g > 190 && b < 100) return 2;
            if (r > 200 && g < 80 && b > 180) return 6;
            if (r > 180 && g < 80 && b < 80) return 1;
            if (g > 160 && r < 100 && b < 120) return 3;
            if (b > 170 && r < 90 && g < 130) return 5;
            if (r > 190 && g > 100 && b < 60) return 30;
            if (Math.abs(r - g) < 20 && Math.abs(g - b) < 20) {
                return r < 80 || r > 220 ? 7 : 8;
            }
        }
    }
    return 7;
};

/**
 * Register a dashed DXF LTYPE from lineStyles dashMeters array.
 * Positive values are dashes (m), negative values are gaps (m).
 */
export const registerDashLineType = (drawing, dashMeters) => {
    if (!Array.isArray(dashMeters) || dashMeters.length === 0) return 'CONTINUOUS';

    const clean = dashMeters
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v) && v > 0);
    if (clean.length === 0) return 'CONTINUOUS';

    // Ensure dash/gap pair if only one value is given (matches rendererLine.js)
    const pattern = clean.length === 1 ? [clean[0], clean[0]] : clean;
    const elements = pattern.map((len, idx) => (idx % 2 === 0 ? len : -len));
    // AutoCAD requires even count (or at least 2 entries) for alternating dash-gap
    if (elements.length % 2 === 1) {
        elements.push(-pattern[pattern.length - 1]);
    }

    const name = sanitizeDxfName(`DASH_${pattern.map(formatNumForName).join('_')}`, 31);
    if (!drawing.lineTypes[name]) {
        const desc = elements.map((e) => (e > 0 ? '_'.repeat(Math.min(8, Math.max(1, Math.round(e * 2)))) : ' ')).join('');
        drawing.addLineType(name, desc || 'Dashed', elements);
    }
    return name;
};

// Track drawing bounds so $EXTMIN / $EXTMAX zoom straight onto exported features
const createDxfContext = () => {
    const drawing = new Drawing();
    drawing.setUnits('Meters');
    drawing.header('LTSCALE', [[40, 1]]);
    drawing.header('CELTSCALE', [[40, 1]]);
    drawing.header('MEASUREMENT', [[70, 1]]);
    drawing.header('PLINEGEN', [[70, 1]]);

    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const layerSet = new Set();
    let entityCount = 0;

    const expandBounds = (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (x < bounds.minX) bounds.minX = x;
        if (y < bounds.minY) bounds.minY = y;
        if (x > bounds.maxX) bounds.maxX = x;
        if (y > bounds.maxY) bounds.maxY = y;
    };

    const ensureLayer = (rawName, colorAci = 7, lineTypeName = 'CONTINUOUS') => {
        const layerName = sanitizeDxfName(rawName, 64);
        if (!drawing.layers[layerName]) {
            drawing.addLayer(layerName, colorAci == null ? 7 : colorAci, lineTypeName || 'CONTINUOUS');
            layerSet.add(layerName);
        }
        drawing.setActiveLayer(layerName);
        return layerName;
    };

    const addLine = (x1, y1, x2, y2) => {
        if (![x1, y1, x2, y2].every(Number.isFinite)) return;
        if (Math.hypot(x2 - x1, y2 - y1) < 1e-6) return;
        drawing.drawLine(x1, y1, x2, y2);
        expandBounds(x1, y1);
        expandBounds(x2, y2);
        entityCount += 1;
    };

    const addPolyline = (pts, closed = false, { plinegen = false } = {}) => {
        if (!Array.isArray(pts) || pts.length < 2) return;
        const cleaned = [];
        for (const p of pts) {
            if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
            if (cleaned.length > 0) {
                const prev = cleaned[cleaned.length - 1];
                if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1e-6) continue;
            }
            cleaned.push([p[0], p[1]]);
        }
        if (closed && cleaned.length >= 2) {
            const first = cleaned[0];
            const last = cleaned[cleaned.length - 1];
            if (Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-6) {
                cleaned.pop();
            }
        }
        if (cleaned.length < 2) return;
        if (cleaned.length === 2 && !closed) {
            addLine(cleaned[0][0], cleaned[0][1], cleaned[1][0], cleaned[1][1]);
            return;
        }
        drawing.drawPolyline(cleaned, closed);
        if (plinegen && drawing.activeLayer?.shapes?.length) {
            const poly = drawing.activeLayer.shapes[drawing.activeLayer.shapes.length - 1];
            const origTags = poly.tags.bind(poly);
            const flag = closed ? 129 : 128; // Set bit 128 (PLINEGEN = 1) for continuous dash generation across vertices
            poly.tags = (manager) => {
                const startIdx = manager.lines.length;
                origTags(manager);
                for (let i = startIdx; i < manager.lines.length - 1; i += 2) {
                    if (manager.lines[i] === 70) {
                        manager.lines[i + 1] = flag;
                        break;
                    }
                }
            };
        }
        cleaned.forEach(([x, y]) => expandBounds(x, y));
        entityCount += 1;
    };

    const addCircle = (cx, cy, r) => {
        if (![cx, cy, r].every(Number.isFinite) || r <= 1e-6) return;
        drawing.drawCircle(cx, cy, r);
        expandBounds(cx - r, cy - r);
        expandBounds(cx + r, cy + r);
        entityCount += 1;
    };

    const addText = (x, y, height, rotationDeg, value, hAlign = 'center', vAlign = 'middle') => {
        if (![x, y, height, rotationDeg].every(Number.isFinite) || height <= 0) return;
        const cleanVal = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
        if (!cleanVal) return;
        drawing.drawText(x, y, height, rotationDeg, cleanVal, hAlign, vAlign);
        expandBounds(x - height, y - height);
        expandBounds(x + height, y + height);
        entityCount += 1;
    };

    const finalize = () => {
        if (Number.isFinite(bounds.minX)) {
            drawing.header('EXTMIN', [[10, bounds.minX], [20, bounds.minY], [30, 0]]);
            drawing.header('EXTMAX', [[10, bounds.maxX], [20, bounds.maxY], [30, 0]]);
        }
        return {
            dxfString: drawing.toDxfString(),
            layerCount: layerSet.size,
            entityCount,
            bounds: Number.isFinite(bounds.minX) ? bounds : null,
        };
    };

    return { drawing, ensureLayer, addLine, addPolyline, addCircle, addText, finalize };
};

/**
 * Compute a parallel offset polyline in 2D Cartesian meters (X=East, Y=North).
 * Positive offset shifts to the RIGHT of the line direction (matches MapLibre line-offset).
 */
export const offsetPolyline2D = (points, offsetMeters, miterLimit = 3) => {
    if (!Array.isArray(points) || points.length < 2 || !offsetMeters) return points;

    // Remove consecutive duplicate points
    const pts = [];
    for (const p of points) {
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
        if (pts.length === 0 || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 1e-6) {
            pts.push(p);
        }
    }
    if (pts.length < 2) return pts;

    // Unit right-hand normals for each segment: tangent (tx, ty) -> normal (ty, -tx)
    const normals = [];
    for (let i = 0; i < pts.length - 1; i += 1) {
        const dx = pts[i + 1][0] - pts[i][0];
        const dy = pts[i + 1][1] - pts[i][1];
        const len = Math.hypot(dx, dy);
        normals.push(len > 1e-9 ? [dy / len, -dx / len] : [0, 0]);
    }

    const out = [];
    for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) {
            out.push([pts[0][0] + normals[0][0] * offsetMeters, pts[0][1] + normals[0][1] * offsetMeters]);
        } else if (i === pts.length - 1) {
            const n = normals[normals.length - 1];
            out.push([pts[i][0] + n[0] * offsetMeters, pts[i][1] + n[1] * offsetMeters]);
        } else {
            const n1 = normals[i - 1];
            const n2 = normals[i];
            const bx = n1[0] + n2[0];
            const by = n1[1] + n2[1];
            const bLen = Math.hypot(bx, by);
            if (bLen < 1e-6) {
                out.push([pts[i][0] + n2[0] * offsetMeters, pts[i][1] + n2[1] * offsetMeters]);
            } else {
                const ux = bx / bLen;
                const uy = by / bLen;
                const cosHalf = ux * n2[0] + uy * n2[1];
                let scale = Math.abs(cosHalf) > 1e-3 ? offsetMeters / cosHalf : offsetMeters;
                const maxScale = Math.abs(offsetMeters) * miterLimit;
                if (Math.abs(scale) > maxScale) scale = Math.sign(scale) * maxScale;
                out.push([pts[i][0] + ux * scale, pts[i][1] + uy * scale]);
            }
        }
    }
    return out;
};

/**
 * Compute cumulative arc lengths along a 2D polyline in meters.
 */
const samplePolylineAlong = (pts, distance) => {
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segLen < 1e-9) continue;
        if (acc + segLen >= distance || i === pts.length - 2) {
            const t = Math.max(0, Math.min(1, (distance - acc) / segLen));
            const x = a[0] + (b[0] - a[0]) * t;
            const y = a[1] + (b[1] - a[1]) * t;
            // Bearing degrees clockwise from North (matches turf.bearing convention)
            const bearingDeg = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
            return { x, y, bearingDeg, tx: (b[0] - a[0]) / segLen, ty: (b[1] - a[1]) / segLen };
        }
        acc += segLen;
    }
    return null;
};

const polylineLength2D = (pts) => {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
        total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    }
    return total;
};

/**
 * Extract the sub-polyline spanning arc-length interval [startD, endD] (meters) along a 2D polyline.
 */
const slicePolylineRange2D = (pts, startD, endD) => {
    const out = [];
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segLen < 1e-9) continue;
        const segEnd = acc + segLen;
        if (segEnd <= startD + 1e-9) {
            acc = segEnd;
            continue;
        }
        if (acc >= endD - 1e-9) break;

        const t0 = Math.max(0, (startD - acc) / segLen);
        const t1 = Math.min(1, (endD - acc) / segLen);
        const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0];
        const p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];

        if (out.length === 0) {
            out.push(p0);
        } else {
            const prev = out[out.length - 1];
            if (Math.hypot(p0[0] - prev[0], p0[1] - prev[1]) > 1e-6) out.push(p0);
        }
        const last = out[out.length - 1];
        if (Math.hypot(p1[0] - last[0], p1[1] - last[1]) > 1e-6) out.push(p1);
        acc = segEnd;
    }
    return out;
};

/**
 * Slice a 2D polyline (meters) into explicit dash segments honoring dashMeters and phaseOffset
 * (`startDistance + shift`), matching rendererLine.js without AutoCAD 'A'-alignment drift.
 */
export const slicePolylineDashes2D = (pts, dashMeters, phaseOffset = 0) => {
    if (!Array.isArray(pts) || pts.length < 2 || !Array.isArray(dashMeters)) return [];
    const clean = dashMeters.map(Number).filter((v) => Number.isFinite(v) && v > 0);
    if (clean.length === 0) return [];
    const pattern = clean.length === 1 ? [clean[0], clean[0]] : clean;
    const totalLen = polylineLength2D(pts);
    if (totalLen < 1e-6) return [];

    const segments = [];
    let currentLen = Math.max(0, Number(phaseOffset) || 0);
    let idx = 0;
    while (currentLen < totalLen - 1e-6) {
        const step = pattern[idx % pattern.length];
        const isDash = idx % 2 === 0;
        const endLen = Math.min(currentLen + step, totalLen);
        if (isDash && endLen - currentLen > 1e-5) {
            const seg = slicePolylineRange2D(pts, currentLen, endLen);
            if (seg.length >= 2) segments.push(seg);
        }
        currentLen += step;
        idx += 1;
    }
    return segments;
};

// ---------------------------------------------------------------------------
// Pure-JS SVG Parser & Path Flattener (works in Browser and Node.js)
// ---------------------------------------------------------------------------

const multiplyMatrix = (m1, m2) => [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

const IDENTITY_MATRIX = [1, 0, 0, 1, 0, 0];

const applyMatrix = (m, x, y) => [
    m[0] * x + m[2] * y + m[4],
    m[1] * x + m[3] * y + m[5],
];

const parseTransform = (transformStr) => {
    if (!transformStr) return IDENTITY_MATRIX;
    let m = IDENTITY_MATRIX;
    const regex = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
    let match;
    while ((match = regex.exec(transformStr)) !== null) {
        const fn = match[1].toLowerCase();
        const nums = (match[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || []).map(Number);
        let t = IDENTITY_MATRIX;
        if (fn === 'translate') {
            t = [1, 0, 0, 1, nums[0] || 0, nums[1] || 0];
        } else if (fn === 'scale') {
            const sx = nums[0] !== undefined ? nums[0] : 1;
            const sy = nums[1] !== undefined ? nums[1] : sx;
            t = [sx, 0, 0, sy, 0, 0];
        } else if (fn === 'rotate') {
            const rad = ((nums[0] || 0) * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            if (nums.length >= 3) {
                const cx = nums[1];
                const cy = nums[2];
                t = multiplyMatrix([1, 0, 0, 1, cx, cy], multiplyMatrix([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy]));
            } else {
                t = [cos, sin, -sin, cos, 0, 0];
            }
        } else if (fn === 'skewx') {
            t = [1, 0, Math.tan(((nums[0] || 0) * Math.PI) / 180), 1, 0, 0];
        } else if (fn === 'skewy') {
            t = [1, Math.tan(((nums[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
        } else if (fn === 'matrix' && nums.length >= 6) {
            t = nums.slice(0, 6);
        }
        m = multiplyMatrix(m, t);
    }
    return m;
};

const parseAttrs = (attrText) => {
    const attrs = {};
    const regex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
    let match;
    while ((match = regex.exec(attrText)) !== null) {
        attrs[match[1]] = match[2] !== undefined ? match[2] : (match[3] !== undefined ? match[3] : match[4]);
    }
    // Promote inline style fill/stroke/display if present
    if (attrs.style) {
        attrs.style.split(';').forEach((decl) => {
            const idx = decl.indexOf(':');
            if (idx === -1) return;
            const k = decl.slice(0, idx).trim().toLowerCase();
            const v = decl.slice(idx + 1).trim();
            if (k && attrs[k] === undefined) attrs[k] = v;
        });
    }
    return attrs;
};

const parseNumberList = (str) =>
    String(str || '')
        .match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)
        ?.map(Number) || [];

const sampleCubicBezier = (p0, p1, p2, p3, segments = 8) => {
    const pts = [];
    for (let i = 1; i <= segments; i += 1) {
        const t = i / segments;
        const mt = 1 - t;
        pts.push([
            mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
            mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
        ]);
    }
    return pts;
};

const sampleQuadBezier = (p0, p1, p2, segments = 6) => {
    const pts = [];
    for (let i = 1; i <= segments; i += 1) {
        const t = i / segments;
        const mt = 1 - t;
        pts.push([
            mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
            mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
        ]);
    }
    return pts;
};

// SVG elliptical arc parameterization per W3C SVG 1.1 Appendix F.6.5 / F.6.6
const sampleSvgArc = (x1, y1, rxRaw, ryRaw, xAxisRotDeg, largeArcFlag, sweepFlag, x2, y2, segments = 12) => {
    if (Math.hypot(x2 - x1, y2 - y1) < 1e-9) return [];
    let rx = Math.abs(rxRaw);
    let ry = Math.abs(ryRaw);
    if (rx < 1e-9 || ry < 1e-9) return [[x2, y2]];

    const phi = (xAxisRotDeg * Math.PI) / 180;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const dx = (x1 - x2) / 2;
    const dy = (y1 - y2) / 2;
    const x1p = cosP * dx + sinP * dy;
    const y1p = -sinP * dx + cosP * dy;

    const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lambda > 1) {
        const s = Math.sqrt(lambda);
        rx *= s;
        ry *= s;
    }

    const num = Math.max(0, rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p);
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    const factor = den > 1e-12 ? Math.sqrt(num / den) : 0;
    const sign = largeArcFlag === sweepFlag ? -1 : 1;
    const cxp = sign * factor * ((rx * y1p) / ry);
    const cyp = sign * factor * (-(ry * x1p) / rx);

    const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
    const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

    const vecAngle = (ux, uy, vx, vy) => {
        const dot = ux * vx + uy * vy;
        const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
        const clamped = mag > 1e-12 ? Math.max(-1, Math.min(1, dot / mag)) : 1;
        const ang = Math.acos(clamped);
        return ux * vy - uy * vx < 0 ? -ang : ang;
    };

    const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dTheta = vecAngle(
        (x1p - cxp) / rx,
        (y1p - cyp) / ry,
        (-x1p - cxp) / rx,
        (-y1p - cyp) / ry
    );
    if (!sweepFlag && dTheta > 0) dTheta -= Math.PI * 2;
    if (sweepFlag && dTheta < 0) dTheta += Math.PI * 2;

    const steps = Math.max(4, Math.ceil((Math.abs(dTheta) / (Math.PI / 6)) * 2), Math.min(segments, 24));
    const pts = [];
    for (let i = 1; i <= steps; i += 1) {
        const t = theta1 + (dTheta * i) / steps;
        const ex = rx * Math.cos(t);
        const ey = ry * Math.sin(t);
        pts.push([cosP * ex - sinP * ey + cx, sinP * ex + cosP * ey + cy]);
    }
    return pts;
};

const parseSvgPathD = (d) => {
    const tokens = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
    if (!tokens) return [];

    const subpaths = [];
    let current = null;
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let lastCtrl = null;
    let lastCmd = '';
    let i = 0;
    let cmd = '';

    const isCmd = (tok) => /^[a-zA-Z]$/.test(tok);
    const readNum = () => {
        if (i >= tokens.length || isCmd(tokens[i])) return NaN;
        return Number(tokens[i++]);
    };

    while (i < tokens.length) {
        if (isCmd(tokens[i])) {
            cmd = tokens[i++];
        }
        if (!cmd) break;

        if (cmd === 'M' || cmd === 'm') {
            const x = readNum();
            const y = readNum();
            if (!Number.isFinite(x) || !Number.isFinite(y)) break;
            cx = cmd === 'm' ? cx + x : x;
            cy = cmd === 'm' ? cy + y : y;
            sx = cx;
            sy = cy;
            if (current && current.points.length >= 2) subpaths.push(current);
            current = { points: [[cx, cy]], closed: false };
            lastCtrl = null;
            lastCmd = cmd;
            cmd = cmd === 'm' ? 'l' : 'L';
        } else if (cmd === 'L' || cmd === 'l') {
            const x = readNum();
            const y = readNum();
            if (!Number.isFinite(x) || !Number.isFinite(y)) break;
            cx = cmd === 'l' ? cx + x : x;
            cy = cmd === 'l' ? cy + y : y;
            if (!current) current = { points: [[cx, cy]], closed: false };
            else current.points.push([cx, cy]);
            lastCtrl = null;
            lastCmd = cmd;
        } else if (cmd === 'H' || cmd === 'h') {
            const x = readNum();
            if (!Number.isFinite(x)) break;
            cx = cmd === 'h' ? cx + x : x;
            if (!current) current = { points: [[cx, cy]], closed: false };
            else current.points.push([cx, cy]);
            lastCtrl = null;
            lastCmd = cmd;
        } else if (cmd === 'V' || cmd === 'v') {
            const y = readNum();
            if (!Number.isFinite(y)) break;
            cy = cmd === 'v' ? cy + y : y;
            if (!current) current = { points: [[cx, cy]], closed: false };
            else current.points.push([cx, cy]);
            lastCtrl = null;
            lastCmd = cmd;
        } else if (cmd === 'C' || cmd === 'c') {
            const x1 = readNum(); const y1 = readNum();
            const x2 = readNum(); const y2 = readNum();
            const x = readNum(); const y = readNum();
            if (![x1, y1, x2, y2, x, y].every(Number.isFinite)) break;
            const p1 = cmd === 'c' ? [cx + x1, cy + y1] : [x1, y1];
            const p2 = cmd === 'c' ? [cx + x2, cy + y2] : [x2, y2];
            const p3 = cmd === 'c' ? [cx + x, cy + y] : [x, y];
            if (!current) current = { points: [[cx, cy]], closed: false };
            current.points.push(...sampleCubicBezier([cx, cy], p1, p2, p3, 8));
            lastCtrl = p2;
            cx = p3[0];
            cy = p3[1];
            lastCmd = cmd;
        } else if (cmd === 'S' || cmd === 's') {
            const x2 = readNum(); const y2 = readNum();
            const x = readNum(); const y = readNum();
            if (![x2, y2, x, y].every(Number.isFinite)) break;
            const p1 = lastCtrl && /[CcSs]/.test(lastCmd)
                ? [2 * cx - lastCtrl[0], 2 * cy - lastCtrl[1]]
                : [cx, cy];
            const p2 = cmd === 's' ? [cx + x2, cy + y2] : [x2, y2];
            const p3 = cmd === 's' ? [cx + x, cy + y] : [x, y];
            if (!current) current = { points: [[cx, cy]], closed: false };
            current.points.push(...sampleCubicBezier([cx, cy], p1, p2, p3, 8));
            lastCtrl = p2;
            cx = p3[0];
            cy = p3[1];
            lastCmd = cmd;
        } else if (cmd === 'Q' || cmd === 'q') {
            const x1 = readNum(); const y1 = readNum();
            const x = readNum(); const y = readNum();
            if (![x1, y1, x, y].every(Number.isFinite)) break;
            const p1 = cmd === 'q' ? [cx + x1, cy + y1] : [x1, y1];
            const p2 = cmd === 'q' ? [cx + x, cy + y] : [x, y];
            if (!current) current = { points: [[cx, cy]], closed: false };
            current.points.push(...sampleQuadBezier([cx, cy], p1, p2, 6));
            lastCtrl = p1;
            cx = p2[0];
            cy = p2[1];
            lastCmd = cmd;
        } else if (cmd === 'T' || cmd === 't') {
            const x = readNum(); const y = readNum();
            if (!Number.isFinite(x) || !Number.isFinite(y)) break;
            const p1 = lastCtrl && /[QqTt]/.test(lastCmd)
                ? [2 * cx - lastCtrl[0], 2 * cy - lastCtrl[1]]
                : [cx, cy];
            const p2 = cmd === 't' ? [cx + x, cy + y] : [x, y];
            if (!current) current = { points: [[cx, cy]], closed: false };
            current.points.push(...sampleQuadBezier([cx, cy], p1, p2, 6));
            lastCtrl = p1;
            cx = p2[0];
            cy = p2[1];
            lastCmd = cmd;
        } else if (cmd === 'A' || cmd === 'a') {
            const rx = readNum(); const ry = readNum();
            const rot = readNum();
            const largeArc = readNum();
            const sweep = readNum();
            const x = readNum(); const y = readNum();
            if (![rx, ry, rot, largeArc, sweep, x, y].every(Number.isFinite)) break;
            const nx = cmd === 'a' ? cx + x : x;
            const ny = cmd === 'a' ? cy + y : y;
            if (!current) current = { points: [[cx, cy]], closed: false };
            current.points.push(...sampleSvgArc(cx, cy, rx, ry, rot, largeArc !== 0, sweep !== 0, nx, ny));
            cx = nx;
            cy = ny;
            lastCtrl = null;
            lastCmd = cmd;
        } else if (cmd === 'Z' || cmd === 'z') {
            if (current) {
                current.closed = true;
                if (current.points.length >= 2) subpaths.push(current);
                current = null;
            }
            cx = sx;
            cy = sy;
            lastCtrl = null;
            lastCmd = cmd;
            cmd = '';
        } else {
            break;
        }
    }
    if (current && current.points.length >= 2) subpaths.push(current);
    return subpaths;
};

const sampleEllipsePoints = (cx, cy, rx, ry, segments = 24) => {
    const pts = [];
    for (let i = 0; i < segments; i += 1) {
        const a = (i / segments) * Math.PI * 2;
        pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    return pts;
};

const sampleRoundedRect = (x, y, w, h, rx, ry) => {
    const rX = Math.min(Math.abs(rx || 0), Math.abs(w) / 2);
    const rY = Math.min(Math.abs(ry || 0), Math.abs(h) / 2);
    if (rX < 1e-6 || rY < 1e-6) {
        return [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
        ];
    }
    const pts = [];
    const corner = (cx, cy, start, end) => {
        for (let i = 0; i <= 4; i += 1) {
            const a = start + ((end - start) * i) / 4;
            pts.push([cx + rX * Math.cos(a), cy + rY * Math.sin(a)]);
        }
    };
    corner(x + w - rX, y + rY, -Math.PI / 2, 0);
    corner(x + w - rX, y + h - rY, 0, Math.PI / 2);
    corner(x + rX, y + h - rY, Math.PI / 2, Math.PI);
    corner(x + rX, y + rY, Math.PI, (3 * Math.PI) / 2);
    return pts;
};

const SKIP_TAGS = new Set(['defs', 'clippath', 'mask', 'pattern', 'metadata', 'title', 'desc', 'style', 'namedview', 'lineargradient', 'radialgradient']);

/**
 * Parse an SVG markup string (full <svg> or fragment of shape tags) into vector primitives
 * already transformed by nested <g transform="..."> and element transforms.
 */
export const parseSvgToPrimitives = (svgText) => {
    const primitives = [];
    if (!svgText) return primitives;

    const tagRegex = /<!--[\s\S]*?-->|<\/?([a-zA-Z0-9:_-]+)([^>]*?)(\/?)>/g;
    const matrixStack = [IDENTITY_MATRIX];
    const skipStack = [false];
    const colorStack = [null];
    let match;

    while ((match = tagRegex.exec(svgText)) !== null) {
        const raw = match[0];
        if (raw.startsWith('<!--')) continue;

        const isClose = raw.startsWith('</');
        const tag = match[1].toLowerCase().replace(/^svg:/, '').replace(/^sodipodi:/, '');
        const attrText = match[2] || '';
        const isSelfClosing = match[3] === '/';

        if (isClose) {
            if (skipStack.length > 1) skipStack.pop();
            if (matrixStack.length > 1) matrixStack.pop();
            if (colorStack.length > 1) colorStack.pop();
            continue;
        }

        const attrs = parseAttrs(attrText);
        const parentSkip = skipStack[skipStack.length - 1];
        const thisSkip = parentSkip || SKIP_TAGS.has(tag) || attrs.display === 'none' || attrs.visibility === 'hidden';
        const localM = parseTransform(attrs.transform);
        const m = multiplyMatrix(matrixStack[matrixStack.length - 1], localM);

        // Determine representative color (stroke > fill > inherited)
        const strokeColor = attrs.stroke && attrs.stroke !== 'none' ? attrs.stroke : null;
        const fillColor = attrs.fill && attrs.fill !== 'none' ? attrs.fill : null;
        const chosenColor = strokeColor || fillColor || colorStack[colorStack.length - 1];

        if (!thisSkip) {
            const isUniformScale = Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 1e-4;
            const scaleFactor = Math.hypot(m[0], m[1]);

            if (tag === 'line') {
                const x1 = Number(attrs.x1 || 0);
                const y1 = Number(attrs.y1 || 0);
                const x2 = Number(attrs.x2 || 0);
                const y2 = Number(attrs.y2 || 0);
                const p1 = applyMatrix(m, x1, y1);
                const p2 = applyMatrix(m, x2, y2);
                primitives.push({ type: 'polyline', points: [p1, p2], closed: false, color: chosenColor });
            } else if (tag === 'polyline' || tag === 'polygon') {
                const nums = parseNumberList(attrs.points);
                const pts = [];
                for (let k = 0; k + 1 < nums.length; k += 2) {
                    pts.push(applyMatrix(m, nums[k], nums[k + 1]));
                }
                if (pts.length >= 2) {
                    primitives.push({ type: 'polyline', points: pts, closed: tag === 'polygon', color: chosenColor });
                }
            } else if (tag === 'rect') {
                const x = Number(attrs.x || 0);
                const y = Number(attrs.y || 0);
                const w = Number(attrs.width || 0);
                const h = Number(attrs.height || 0);
                const rx = attrs.rx !== undefined ? Number(attrs.rx) : (attrs.ry !== undefined ? Number(attrs.ry) : 0);
                const ry = attrs.ry !== undefined ? Number(attrs.ry) : rx;
                if (w > 0 && h > 0) {
                    const pts = sampleRoundedRect(x, y, w, h, rx, ry).map(([px, py]) => applyMatrix(m, px, py));
                    primitives.push({ type: 'polyline', points: pts, closed: true, color: chosenColor });
                }
            } else if (tag === 'circle') {
                const cx = Number(attrs.cx || 0);
                const cy = Number(attrs.cy || 0);
                const r = Number(attrs.r || 0);
                if (r > 0) {
                    if (isUniformScale) {
                        const c = applyMatrix(m, cx, cy);
                        primitives.push({ type: 'circle', cx: c[0], cy: c[1], r: r * scaleFactor, color: chosenColor });
                    } else {
                        const pts = sampleEllipsePoints(cx, cy, r, r, 24).map(([px, py]) => applyMatrix(m, px, py));
                        primitives.push({ type: 'polyline', points: pts, closed: true, color: chosenColor });
                    }
                }
            } else if (tag === 'ellipse') {
                const cx = Number(attrs.cx || 0);
                const cy = Number(attrs.cy || 0);
                const rx = Number(attrs.rx || 0);
                const ry = Number(attrs.ry || 0);
                if (rx > 0 && ry > 0) {
                    const pts = sampleEllipsePoints(cx, cy, rx, ry, 24).map(([px, py]) => applyMatrix(m, px, py));
                    primitives.push({ type: 'polyline', points: pts, closed: true, color: chosenColor });
                }
            } else if (tag === 'path' && attrs.d) {
                const subpaths = parseSvgPathD(attrs.d);
                subpaths.forEach((sp) => {
                    const pts = sp.points.map(([px, py]) => applyMatrix(m, px, py));
                    if (pts.length >= 2) {
                        primitives.push({ type: 'polyline', points: pts, closed: sp.closed, color: chosenColor });
                    }
                });
            }
        }

        if (!isSelfClosing && !['line', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'path', 'image', 'use'].includes(tag)) {
            skipStack.push(thisSkip);
            matrixStack.push(m);
            colorStack.push(chosenColor);
        }
    }

    return primitives;
};

const computePrimitivesBounds = (primitives) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const expand = (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    };
    primitives.forEach((p) => {
        if (p.type === 'circle') {
            expand(p.cx - p.r, p.cy - p.r);
            expand(p.cx + p.r, p.cy + p.r);
        } else if (p.points) {
            p.points.forEach(([x, y]) => expand(x, y));
        }
    });
    if (!Number.isFinite(minX)) return null;
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
};

/**
 * Transform an SVG-local coordinate (X right, Y down) into EPSG:2326 meters (E right, N up),
 * applying clockwise map rotation `cwDeg` (matching CSS `transform: rotate(cwDeg)`).
 */
const transformSvgLocalToCad = (originE, originN, sx, sy, cwDeg) => {
    const rad = (cwDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const east = sx * cos - sy * sin;
    const south = sx * sin + sy * cos;
    return [originE + east, originN - south];
};

const emitPrimitives = (ctx, baseLayerName, defaultAci, primitives, originE, originN, cwDeg, mapPointFn = null) => {
    const mapPt = mapPointFn || ((sx, sy) => transformSvgLocalToCad(originE, originN, sx, sy, cwDeg));

    primitives.forEach((prim) => {
        const primAci = prim.color ? colorToAci(prim.color) : defaultAci;
        const aci = primAci == null ? defaultAci : primAci;
        const targetLayer = aci !== defaultAci && aci !== 7
            ? `${baseLayerName}_C${aci}`
            : baseLayerName;
        ctx.ensureLayer(targetLayer, aci, 'CONTINUOUS');

        if (prim.type === 'circle') {
            const [cx, cy] = mapPt(prim.cx, prim.cy);
            ctx.addCircle(cx, cy, prim.r);
        } else if (prim.points && prim.points.length >= 2) {
            const pts = prim.points.map(([px, py]) => mapPt(px, py));
            ctx.addPolyline(pts, prim.closed === true);
        }
    });
};

// ---------------------------------------------------------------------------
// SVG Asset Fetching (with local /data/svgs fast-path + Firebase fallback)
// ---------------------------------------------------------------------------

const defaultSvgCache = new Map();

const defaultSvgTextLoader = async (typeName, refname) => {
    const cacheKey = `${typeName}::${refname}`;
    if (defaultSvgCache.has(cacheKey)) return defaultSvgCache.get(cacheKey);

    const promise = (async () => {
        let localPath = null;
        if (typeName.includes('TRAFFIC_LIGHT')) localPath = `/data/svgs/${encodeURIComponent(refname)}.svg`;
        else if (typeName.includes('DTAD_TS_')) localPath = `/data/svgs/TS_${encodeURIComponent(normalizeTsSignId(refname))}.svg`;
        else if (typeName.includes('DTAD_RD_MARK_SYM')) localPath = `/data/svgs/RM_${encodeURIComponent(refname)}.svg`;

        if (localPath && typeof fetch === 'function') {
            try {
                const res = await fetch(localPath);
                if (res.ok) return await res.text();
            } catch {
                // Fall through to Firebase Storage URL
            }
        }

        try {
            let url = null;
            if (typeName.includes('DTAD_TS_ABV')) {
                const normalized = normalizeTsSignId(refname);
                if (normalized) url = await getFirebaseAssetUrl(`/data/svgs/TS_${normalized}.svg`);
            } else {
                url = await getIconUrl(typeName, refname);
            }
            if (url) {
                const res = await fetch(url);
                if (res.ok) return await res.text();
            }
        } catch {
            // Unavailable
        }
        return null;
    })();

    defaultSvgCache.set(cacheKey, promise);
    return promise;
};

// ---------------------------------------------------------------------------
// Viewport Filtering Helper
// ---------------------------------------------------------------------------

const normalizeBoundsObj = (bounds) => {
    if (!bounds) return null;
    if (typeof bounds.getWest === 'function') {
        return { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() };
    }
    if (['west', 'south', 'east', 'north'].every((k) => Number.isFinite(bounds[k]))) {
        return bounds;
    }
    return null;
};

const collectCoords = (geom, acc = []) => {
    if (!geom || !geom.coordinates) return acc;
    const walk = (c) => {
        if (!Array.isArray(c)) return;
        if (typeof c[0] === 'number' && typeof c[1] === 'number') {
            acc.push(c);
        } else {
            c.forEach(walk);
        }
    };
    walk(geom.coordinates);
    return acc;
};

const featureIntersectsBounds = (feature, b) => {
    if (!b) return true;
    const coords = collectCoords(feature?.geometry);
    if (coords.length === 0) return false;
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of coords) {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
    }
    return maxLng >= b.west && minLng <= b.east && maxLat >= b.south && minLat <= b.north;
};

// ---------------------------------------------------------------------------
// Per-Layer Exporters
// ---------------------------------------------------------------------------

const exportLineFeature = (ctx, typeName, feature) => {
    const geom = feature.geometry;
    if (!geom || (geom.type !== 'LineString' && geom.type !== 'MultiLineString')) return 0;

    const coordsList = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
    const linetype = feature.properties?.LINETYPE || feature.properties?.REFNAME || '';
    const isAnno = typeName === 'csdi:DTAD_RD_MARK_ANNO';
    if (isAnno) return 0;

    const styles = getLineDefinition(typeName, linetype || 'DEFAULT', '#000000') || [];
    const baseName = shortLayerName(typeName);
    const ltTag = linetype ? `_${sanitizeDxfName(linetype, 20)}` : '';
    let emitted = 0;

    coordsList.forEach((rawCoords) => {
        if (!Array.isArray(rawCoords) || rawCoords.length < 2) return;
        const hkPts = rawCoords.map(projectToHkGrid).filter(Boolean);
        if (hkPts.length < 2) return;

        if (styles.length === 0) {
            ctx.ensureLayer(baseName, 7, 'CONTINUOUS');
            ctx.addPolyline(hkPts, false);
            emitted += 1;
            return;
        }

        const hasIconEntry = ICON_LINE_LAYERS.has(typeName) && styles.some(
            (s) => s && ((s.iconGeometry && s.iconInterval) || (s.iconSvg && s.iconInterval))
        );
        const hasPhaseEntry = styles.some(
            (s) => s && ((Number(s.startDistance) > 0) || (Number(s.shift) > 0))
        );
        const hasMultipleOffsetDashes =
            styles.filter((s) => s && Array.isArray(s.dashMeters) && s.dashMeters.length > 0).length > 1
            && styles.some((s) => s && s.offset);

        styles.forEach((styleConfig, idx) => {
            if (!styleConfig) return;

            // Repeating line-attached symbols (railings, crash gates, studs, bollards)
            if (ICON_LINE_LAYERS.has(typeName) && ((styleConfig.iconGeometry && styleConfig.iconInterval) || (styleConfig.iconSvg && styleConfig.iconInterval))) {
                const totalLen = polylineLength2D(hkPts);
                const rawInterval = Number(styleConfig.iconInterval);
                // Road stud SVG entries store interval in mm (e.g. 4000..18000), while railing iconGeometry uses meters
                const interval = styleConfig.iconSvg && !styleConfig.iconGeometry && rawInterval >= 1000
                    ? rawInterval / 1000
                    : Math.max(0.5, rawInterval);
                const startDist = Math.max(0, Math.min(Number(styleConfig.startDistance || 0), totalLen));
                const symAci = colorToAci(styleConfig.iconGeometry?.stroke || styleConfig.color) ?? 7;
                const symLayer = `${baseName}${ltTag}_SYM`;
                ctx.ensureLayer(symLayer, symAci, 'CONTINUOUS');

                if (styleConfig.iconGeometry?.shapes) {
                    for (let d = startDist; d < totalLen; d += interval) {
                        const sample = samplePolylineAlong(hkPts, d);
                        if (!sample) continue;
                        // Perpendicular right = (ty, -tx), along line = (tx, ty)
                        const toWorld = (lx, ly) => [
                            sample.x + (lx || 0) * sample.ty + (ly || 0) * sample.tx,
                            sample.y - (lx || 0) * sample.tx + (ly || 0) * sample.ty,
                        ];
                        styleConfig.iconGeometry.shapes.forEach((shape) => {
                            if (shape.type === 'circle') {
                                const [cx, cy] = toWorld(shape.x || 0, shape.y || 0);
                                ctx.addCircle(cx, cy, Number(shape.radius || 0.1));
                                emitted += 1;
                            } else if (shape.type === 'line') {
                                const [x1, y1] = toWorld(shape.x1, shape.y1);
                                const [x2, y2] = toWorld(shape.x2, shape.y2);
                                ctx.addLine(x1, y1, x2, y2);
                                emitted += 1;
                            }
                        });
                    }
                } else if (styleConfig.iconSvg) {
                    const prims = parseSvgToPrimitives(styleConfig.iconSvg);
                    const b = computePrimitivesBounds(prims);
                    if (b && b.width > 0 && b.height > 0) {
                        const targetSizeM = 0.25; // Clean road stud symbol size in meters
                        const scale = targetSizeM / Math.max(b.width, b.height);
                        for (let d = startDist; d < totalLen; d += interval) {
                            const sample = samplePolylineAlong(hkPts, d);
                            if (!sample) continue;
                            emitPrimitives(
                                ctx,
                                symLayer,
                                symAci,
                                prims,
                                sample.x,
                                sample.y,
                                sample.bearingDeg,
                                (sx, sy) => transformSvgLocalToCad(
                                    sample.x,
                                    sample.y,
                                    (sx - b.cx) * scale,
                                    (sy - b.cy) * scale,
                                    sample.bearingDeg
                                )
                            );
                            emitted += 1;
                        }
                    }
                }
                return;
            }

            // Dashed lines with startDistance/shift, paired repeating symbols (railings/barriers/gates),
            // or paired parallel broken lines (RM1013/RM1165) MUST be sliced in exact meters so they never
            // drift out of phase under AutoCAD 'A'-aligned LTYPEs or per-segment PLINEGEN resets.
            const hasDash = Array.isArray(styleConfig.dashMeters) && styleConfig.dashMeters.length > 0;
            const phaseOffset = Number(styleConfig.startDistance || 0) + Number(styleConfig.shift || 0);
            const mustSliceDashes = hasDash && (
                phaseOffset > 0
                || hasIconEntry
                || hasPhaseEntry
                || hasMultipleOffsetDashes
            );

            const aci = colorToAci(styleConfig.color) ?? 7;
            const offsetSuffix = styleConfig.offset ? `_O${formatNumForName(styleConfig.offset)}` : (styles.length > 1 ? `_${idx + 1}` : '');
            const layerName = `${baseName}${ltTag}${offsetSuffix}`;

            if (mustSliceDashes) {
                ctx.ensureLayer(layerName, aci, 'CONTINUOUS');
                const dashSegs = slicePolylineDashes2D(hkPts, styleConfig.dashMeters, phaseOffset);
                dashSegs.forEach((seg) => {
                    const offsetSeg = styleConfig.offset && styleConfig.offset !== 0
                        ? offsetPolyline2D(seg, Number(styleConfig.offset))
                        : seg;
                    ctx.addPolyline(offsetSeg, false);
                    emitted += 1;
                });
                return;
            }

            // Standalone styled line stroke with native DXF LTYPE + PLINEGEN=1 + exact parallel offset
            const dxfLtype = hasDash
                ? registerDashLineType(ctx.drawing, styleConfig.dashMeters)
                : 'CONTINUOUS';
            ctx.ensureLayer(layerName, aci, dxfLtype);

            const offsetPts = styleConfig.offset && styleConfig.offset !== 0
                ? offsetPolyline2D(hkPts, Number(styleConfig.offset))
                : hkPts;
            ctx.addPolyline(offsetPts, false, { plinegen: dxfLtype !== 'CONTINUOUS' });
            emitted += 1;
        });
    });

    return emitted;
};

const exportTsPolePt = (ctx, typeName, feature) => {
    const pt = projectToHkGrid(feature.geometry?.coordinates);
    if (!pt) return;
    const angle = feature.properties?.ANGLE != null ? Number(feature.properties.ANGLE) : 0;
    const cwDeg = angle + 90;
    const layer = shortLayerName(typeName);
    const prims = [
        { type: 'circle', cx: 0, cy: 0, r: 0.2, color: '#000000' },
        { type: 'polyline', points: [[0, -0.2], [0, -1]], closed: false, color: '#000000' },
        { type: 'polyline', points: [[-0.2, -1], [0.2, -1], [0, -2]], closed: true, color: '#000000' },
    ];
    emitPrimitives(ctx, layer, 7, prims, pt[0], pt[1], cwDeg);
};

const exportDsPolePt = (ctx, typeName, feature) => {
    const pt = projectToHkGrid(feature.geometry?.coordinates);
    if (!pt) return;
    const angle = feature.properties?.ANGLE != null ? Number(feature.properties.ANGLE) : 0;
    const cwDeg = angle + 90;
    const rawSize = feature.properties?.SYMBOL_SIZE != null ? Number(feature.properties.SYMBOL_SIZE) : NaN;
    const scaleY = Number.isFinite(rawSize) && rawSize > 0 ? rawSize / 5 : 1;
    const layer = shortLayerName(typeName);
    ctx.ensureLayer(layer, 7, 'CONTINUOUS');

    const mapPt = (sx, sy) => transformSvgLocalToCad(pt[0], pt[1], sx, sy * scaleY, cwDeg);
    const c1 = mapPt(-0.15, -0.375);
    const c2 = mapPt(-0.15, 0.375);
    if (Math.abs(scaleY - 1) < 1e-4) {
        ctx.addCircle(c1[0], c1[1], 0.225);
        ctx.addCircle(c2[0], c2[1], 0.225);
    } else {
        ctx.addPolyline(sampleEllipsePoints(-0.15, -0.375, 0.225, 0.225, 20).map(([x, y]) => mapPt(x, y)), true);
        ctx.addPolyline(sampleEllipsePoints(-0.15, 0.375, 0.225, 0.225, 20).map(([x, y]) => mapPt(x, y)), true);
    }
    const p1 = mapPt(-0.5, -1);
    const p2 = mapPt(-0.5, 1);
    ctx.addLine(p1[0], p1[1], p2[0], p2[1]);
};

const exportTrafficLightPt = (ctx, typeName, feature) => {
    const pt = projectToHkGrid(feature.geometry?.coordinates);
    if (!pt) return;
    const refname = String(feature.properties?.REFNAME || '').trim().toUpperCase();
    const angle = feature.properties?.ANGLE != null ? Number(feature.properties.ANGLE) : 0;
    const cwDeg = angle + 90;
    const layer = shortLayerName(typeName);

    const shapes = trafficLightShapes[refname];
    if (Array.isArray(shapes) && shapes.length > 0) {
        const prims = parseSvgToPrimitives(shapes.join('\n'));
        emitPrimitives(ctx, layer, 7, prims, pt[0], pt[1], cwDeg);
    } else {
        ctx.ensureLayer(layer, 1, 'CONTINUOUS');
        ctx.addCircle(pt[0], pt[1], 0.2);
    }
};

const exportRdMarkPoint = async (ctx, typeName, feature, svgLoader, missingSvgs) => {
    const rawCoords = feature.geometry?.coordinates;
    if (!rawCoords || !Number.isFinite(rawCoords[0]) || !Number.isFinite(rawCoords[1])) return;
    const pt = projectToHkGrid(rawCoords);
    if (!pt) return;

    const refname = feature.properties?.REFNAME ? String(feature.properties.REFNAME).replace('*', ')') : '';
    const angleProp = feature.properties?.ANGLE != null ? Number(feature.properties.ANGLE) - 90 : 0;
    const layer = refname ? `${shortLayerName(typeName)}_${sanitizeDxfName(refname, 16)}` : shortLayerName(typeName);

    // 1. Inline roadMarkShapes (e.g. 1048)
    if (refname && roadMarkShapes[refname]) {
        const prims = parseSvgToPrimitives(roadMarkShapes[refname].join('\n'));
        emitPrimitives(ctx, layer, 7, prims, pt[0], pt[1], -angleProp - 90);
        return;
    }

    // 2. External SVG vector symbol (RM_<refname>.svg)
    const svgText = refname ? await svgLoader(typeName, refname) : null;
    if (svgText) {
        const prims = parseSvgToPrimitives(svgText);
        const b = computePrimitivesBounds(prims);
        if (b && b.width > 0 && b.height > 0) {
            let angle = angleProp;
            let originE = pt[0];
            let originN = pt[1];
            let targetHeightM = 2.0; // sensible fallback in meters if no dimension entry
            let dimScale = 1;

            const dim = rmDimensionDict[refname];
            if (dim) {
                if (dim.angleCorrection) angle -= Number(dim.angleCorrection);
                if (dim.offset) {
                    const lx = Number(dim.offset.x || 0) / 1000;
                    const ly = Number(dim.offset.y || 0) / 1000;
                    const [oe, on] = transformSvgLocalToCad(originE, originN, lx, ly, -angle);
                    originE = oe;
                    originN = on;
                }
                const lengthMm = dim.length || dim.minLength || dim.maxLength;
                if (lengthMm) targetHeightM = Number(lengthMm) / 1000;
                if (dim.symbolSizeScale) dimScale = Number(dim.symbolSizeScale);
            }
            if (refname === '1140') {
                const rawSym = feature.properties?.SYMBOL_SIZE != null ? Number(feature.properties.SYMBOL_SIZE) * dimScale : NaN;
                if (Number.isFinite(rawSym) && rawSym > 0) targetHeightM = rawSym / 2;
            }

            const scale = targetHeightM / b.height;
            const cwDeg = -angle;
            emitPrimitives(
                ctx,
                layer,
                7,
                prims,
                originE,
                originN,
                cwDeg,
                (sx, sy) => transformSvgLocalToCad(
                    originE,
                    originN,
                    (sx - b.cx) * scale,
                    (sy - b.cy) * scale,
                    cwDeg
                )
            );
            return;
        }
    }

    if (refname) missingSvgs.add(`RM_${refname}.svg`);
    ctx.ensureLayer(layer, 7, 'CONTINUOUS');
    ctx.addCircle(pt[0], pt[1], 0.2);
};

const distanceInMeters2D = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

const getAttachedAbvCadPosition = (feature, allAbvPoints, poleFeatures) => {
    const origPt = projectToHkGrid(feature.geometry?.coordinates);
    if (!origPt) return null;
    const origAngle = feature.properties?.ANGLE != null ? feature.properties.ANGLE : feature.properties?.Angle;
    const fallback = { pt: origPt, angle: Number.isFinite(Number(origAngle)) ? Number(origAngle) : 0 };

    const ggName = normalizeText(feature.properties?.GG_NAME);
    if (!ggName || !Array.isArray(poleFeatures) || poleFeatures.length === 0) return fallback;

    const matchingPoles = poleFeatures
        .filter((p) => normalizeText(p.properties?.GG_NAME) === ggName && p.geometry?.type === 'Point')
        .map((p) => ({ p, pt: projectToHkGrid(p.geometry.coordinates) }))
        .filter((item) => item.pt);
    if (matchingPoles.length === 0) return fallback;

    const nearest = matchingPoles.reduce((best, cand) =>
        distanceInMeters2D(cand.pt, origPt) < distanceInMeters2D(best.pt, origPt) ? cand : best
    );

    const matchingAbv = allAbvPoints
        .filter((c) => normalizeText(c.properties?.GG_NAME) === ggName)
        .map((c) => ({ c, pt: projectToHkGrid(c.geometry?.coordinates) }))
        .filter((item) => item.pt)
        .sort((a, b) => distanceInMeters2D(nearest.pt, a.pt) - distanceInMeters2D(nearest.pt, b.pt));

    const stackIndex = Math.max(0, matchingAbv.findIndex((item) => item.c === feature));
    const firstDist = 3.5;
    const sepDist = 1.5;
    const sepCount = matchingAbv
        .slice(0, stackIndex + 1)
        .filter((item) => String(item.c.properties?.SIGNID || '').trim().toUpperCase() === 'TSSEPA')
        .length;
    const offsetDist = firstDist * (stackIndex + 1) - (firstDist - sepDist) * sepCount;

    const rawPoleAngle = nearest.p.properties?.ANGLE != null ? nearest.p.properties.ANGLE : nearest.p.properties?.Angle;
    const poleAngle = Number.isFinite(Number(rawPoleAngle)) ? Number(rawPoleAngle) : 0;
    const rad = (-poleAngle * Math.PI) / 180;
    return {
        pt: [nearest.pt[0] + Math.cos(rad) * offsetDist, nearest.pt[1] + Math.sin(rad) * offsetDist],
        angle: poleAngle,
    };
};

const exportTsAbvPt = async (ctx, typeName, feature, allAbvPoints, poleFeatures, showSymbols, symbolScale, svgLoader, missingSvgs) => {
    const signId = feature.properties?.SIGNID ? String(feature.properties.SIGNID) : '';
    const isSep = signId.trim().toUpperCase() === 'TSSEPA';
    const attached = getAttachedAbvCadPosition(feature, allAbvPoints, poleFeatures);
    if (!attached) return;

    const layer = shortLayerName(typeName);
    const cwDeg = attached.angle;
    const cadRotDeg = -cwDeg;

    if (!isSep && showSymbols) {
        const svgText = await svgLoader(typeName, signId);
        if (svgText) {
            const prims = parseSvgToPrimitives(svgText);
            const b = computePrimitivesBounds(prims);
            if (b && b.width > 0 && b.height > 0) {
                const targetSize = Math.max(0.8, Math.min(4.0, 0.45 * Number(symbolScale || 5)));
                const scale = targetSize / Math.max(b.width, b.height);
                const symCwDeg = attached.angle - 90;
                emitPrimitives(
                    ctx,
                    layer,
                    7,
                    prims,
                    attached.pt[0],
                    attached.pt[1],
                    symCwDeg,
                    (sx, sy) => transformSvgLocalToCad(
                        attached.pt[0],
                        attached.pt[1],
                        (sx - b.cx) * scale,
                        (sy - b.cy) * scale,
                        symCwDeg
                    )
                );
                return;
            }
        }
        if (signId) missingSvgs.add(`TS_${normalizeTsSignId(signId)}.svg`);
    }

    ctx.ensureLayer(layer, 7, 'CONTINUOUS');
    ctx.addText(attached.pt[0], attached.pt[1], 0.9, cadRotDeg, isSep ? '/' : (signId || 'TS'), 'center', 'middle');
};

const exportAnnoFeature = (ctx, typeName, feature) => {
    let textStr = feature.properties?.TextString;
    if (!textStr) return;
    textStr = String(textStr).replace(/<[^>]*>?/gm, '');
    const lines = textStr.split(/\r?\n|\r/).filter((l) => l.length > 0);
    if (lines.length === 0) return;

    let centroidWgs;
    let polyHeightM = null;
    try {
        const polyCoords = feature.geometry.type === 'MultiPolygon'
            ? feature.geometry.coordinates[0]
            : feature.geometry.coordinates;
        const poly = turf.polygon(polyCoords);
        centroidWgs = turf.centroid(poly).geometry.coordinates;
        const outer = (polyCoords?.[0] || []).map(projectToHkGrid).filter(Boolean);
        if (outer.length >= 3) {
            const angleRad = (Number(feature.properties?.Angle || 0) * Math.PI) / 180;
            const cos = Math.cos(-angleRad);
            const sin = Math.sin(-angleRad);
            const cx = outer.reduce((s, p) => s + p[0], 0) / outer.length;
            const cy = outer.reduce((s, p) => s + p[1], 0) / outer.length;
            let minY = Infinity;
            let maxY = -Infinity;
            outer.forEach(([x, y]) => {
                const ry = (x - cx) * sin + (y - cy) * cos;
                if (ry < minY) minY = ry;
                if (ry > maxY) maxY = ry;
            });
            if (maxY > minY) polyHeightM = maxY - minY;
        }
    } catch {
        return;
    }

    const pt = projectToHkGrid(centroidWgs);
    if (!pt) return;
    const isCjk = /[\u4E00-\u9FFF]/.test(textStr);
    const fontSizeRaw = Number(feature.properties?.FontSize || 200);
    const fallbackHeight = Math.max(0.4, Math.min(4.0, fontSizeRaw * (isCjk ? 0.008 : 0.01)));
    const textHeight = polyHeightM && polyHeightM > 0.25 && polyHeightM < 15
        ? (polyHeightM / lines.length) * 0.78
        : fallbackHeight;
    const cadRotDeg = Number(feature.properties?.Angle || 0);
    const rotRad = (cadRotDeg * Math.PI) / 180;
    const lineStep = textHeight * 1.25;

    ctx.ensureLayer(shortLayerName(typeName), 7, 'CONTINUOUS');
    lines.forEach((line, idx) => {
        const offsetAlongDown = (idx - (lines.length - 1) / 2) * lineStep;
        const x = pt[0] + Math.sin(rotRad) * offsetAlongDown;
        const y = pt[1] - Math.cos(rotRad) * offsetAlongDown;
        ctx.addText(x, y, textHeight, cadRotDeg, line, 'center', 'middle');
    });
};

const buildHatchSegmentsForPolygon = (polyFeature) => {
    const outerRings = polyFeature.geometry.type === 'Polygon'
        ? [polyFeature.geometry.coordinates[0] || []]
        : (polyFeature.geometry.coordinates || []).map((p) => p?.[0] || []);

    const hkRings = outerRings
        .map((r) => r.map(projectToHkGrid).filter(Boolean))
        .filter((r) => r.length >= 3);
    if (hkRings.length === 0) return { rings: [], hatches: [] };

    const allPts = hkRings.flat();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    allPts.forEach(([x, y]) => {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    });

    // Determine dominant edge angle for crisp junction-aligned cross-hatching
    let bestAngle = 0;
    let bestLen = 0;
    const r0 = hkRings[0];
    for (let i = 0; i < r0.length - 1; i += 1) {
        const len = Math.hypot(r0[i + 1][0] - r0[i][0], r0[i + 1][1] - r0[i][1]);
        if (len > bestLen) {
            bestLen = len;
            bestAngle = Math.atan2(r0[i + 1][1] - r0[i][1], r0[i + 1][0] - r0[i][0]);
        }
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const diagLen = Math.hypot(maxX - minX, maxY - minY) * 0.75;
    const cos = Math.cos(-bestAngle);
    const sin = Math.sin(-bestAngle);

    let rMinX = Infinity;
    let rMinY = Infinity;
    let rMaxX = -Infinity;
    let rMaxY = -Infinity;
    allPts.forEach(([x, y]) => {
        const rx = (x - cx) * cos - (y - cy) * sin;
        const ry = (x - cx) * sin + (y - cy) * cos;
        if (rx < rMinX) rMinX = rx;
        if (ry < rMinY) rMinY = ry;
        if (rx > rMaxX) rMaxX = rx;
        if (ry > rMaxY) rMaxY = ry;
    });

    const diagAngle = bestAngle - Math.atan2(rMaxY - rMinY, rMaxX - rMinX);
    const d1 = [Math.cos(diagAngle), Math.sin(diagAngle)];
    const d2 = [-Math.sin(diagAngle), Math.cos(diagAngle)];

    const centroidWgs = turf.centroid(polyFeature).geometry.coordinates;
    const lonM = EARTH_METERS_PER_DEGREE * Math.cos((centroidWgs[1] * Math.PI) / 180);
    const latM = EARTH_METERS_PER_DEGREE;
    const hkOrigin = projectToHkGrid(centroidWgs);
    const hkToWgs = ([x, y]) => [centroidWgs[0] + (x - hkOrigin[0]) / lonM, centroidWgs[1] + (y - hkOrigin[1]) / latM];

    const hatches = [];
    const addSweep = (lineDir, stepDir) => {
        const projExt = allPts.map(([x, y]) => (x - cx) * stepDir[0] + (y - cy) * stepDir[1]);
        const minO = Math.min(...projExt);
        const maxO = Math.max(...projExt);
        for (let o = Math.floor(minO / YL_BOX_HATCH_SPACING_METERS) * YL_BOX_HATCH_SPACING_METERS; o <= maxO; o += YL_BOX_HATCH_SPACING_METERS) {
            const mx = cx + stepDir[0] * o;
            const my = cy + stepDir[1] * o;
            const aHk = [mx - lineDir[0] * diagLen, my - lineDir[1] * diagLen];
            const bHk = [mx + lineDir[0] * diagLen, my + lineDir[1] * diagLen];
            const line = turf.lineString([hkToWgs(aHk), hkToWgs(bHk)]);
            let splits = null;
            try {
                splits = turf.lineSplit(line, polyFeature);
            } catch {
                splits = null;
            }
            if (splits?.features?.length) {
                splits.features.forEach((seg) => {
                    const sc = seg.geometry.coordinates;
                    if (!sc || sc.length < 2) return;
                    const mid = turf.midpoint(turf.point(sc[0]), turf.point(sc[sc.length - 1]));
                    if (turf.booleanPointInPolygon(mid, polyFeature)) {
                        const segHk = sc.map(projectToHkGrid).filter(Boolean);
                        if (segHk.length >= 2) hatches.push(segHk);
                    }
                });
            }
        }
    };

    addSweep(d1, d2);
    addSweep(d2, d1);
    return { rings: hkRings, hatches };
};

const exportYlBoxPoly = (ctx, typeName, features) => {
    const groups = new Map();
    features.forEach((f, idx) => {
        const key = f.properties?.FEATUREID ?? `__idx_${idx}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(f);
    });

    const layerOutline = `${shortLayerName(typeName)}`;
    const layerHatch = `${shortLayerName(typeName)}_HATCH`;

    groups.forEach((groupFeatures) => {
        let unioned = groupFeatures[0];
        if (groupFeatures.length > 1) {
            try {
                const fc = turf.featureCollection(
                    groupFeatures.map((f) =>
                        f.geometry.type === 'Polygon'
                            ? turf.polygon(f.geometry.coordinates)
                            : turf.multiPolygon(f.geometry.coordinates)
                    )
                );
                unioned = turf.union(fc) || groupFeatures[0];
            } catch {
                unioned = groupFeatures[0];
            }
        }
        const { rings, hatches } = buildHatchSegmentsForPolygon(unioned);
        ctx.ensureLayer(layerOutline, 2, 'CONTINUOUS');
        rings.forEach((ring) => ctx.addPolyline(ring, true));
        if (hatches.length > 0) {
            ctx.ensureLayer(layerHatch, 2, 'CONTINUOUS');
            hatches.forEach((seg) => ctx.addPolyline(seg, false));
        }
    });
};

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

/**
 * Export active CSDI traffic-aid layers to a valid AutoCAD DXF string in EPSG:2326 (meters).
 */
export const exportActiveLayersToDxf = async ({
    activeLayers = new Set(),
    layerDataMap = {},
    bounds = null,
    elevationFilter = 'ALL',
    showTsAbvSymbols = false,
    tsAbvSymbolScale = 5,
    clipToBounds = true,
    svgTextLoader = null,
} = {}) => {
    ensureEpsg2326();
    const ctx = createDxfContext();
    const svgLoader = svgTextLoader || defaultSvgTextLoader;
    const clipBounds = clipToBounds ? normalizeBoundsObj(bounds) : null;
    const layerList = Array.from(activeLayers || []);
    const missingSvgs = new Set();
    let exportedFeatures = 0;
    let skippedFeatures = 0;

    const poleFeatures = Array.isArray(layerDataMap['csdi:DTAD_TS_POLE_PT']?.features)
        ? layerDataMap['csdi:DTAD_TS_POLE_PT'].features
        : [];

    for (const typeName of layerList) {
        const fc = layerDataMap[typeName];
        if (!fc || !Array.isArray(fc.features) || fc.features.length === 0) continue;

        const filtered = fc.features.filter((f) => {
            if (!f?.geometry) return false;
            if (!matchesElevationFilter(f, elevationFilter)) return false;
            if (clipBounds && !featureIntersectsBounds(f, clipBounds)) return false;
            return true;
        });

        skippedFeatures += fc.features.length - filtered.length;
        if (filtered.length === 0) continue;

        if (typeName === 'csdi:DTAD_YL_BOX_POLY') {
            exportYlBoxPoly(ctx, typeName, filtered);
            exportedFeatures += filtered.length;
            continue;
        }

        const isAnnoLayer = typeName.includes('ANNO');
        const abvPoints = typeName === 'csdi:DTAD_TS_ABV_PT' ? filtered : [];

        for (const feature of filtered) {
            const gType = feature.geometry.type;

            if (isAnnoLayer && (gType === 'Polygon' || gType === 'MultiPolygon')) {
                exportAnnoFeature(ctx, typeName, feature);
                exportedFeatures += 1;
            } else if (gType === 'Polygon' || gType === 'MultiPolygon') {
                const polys = gType === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
                ctx.ensureLayer(shortLayerName(typeName), 7, 'CONTINUOUS');
                polys.forEach((poly) => {
                    poly.forEach((ring) => {
                        const hkRing = ring.map(projectToHkGrid).filter(Boolean);
                        if (hkRing.length >= 3) ctx.addPolyline(hkRing, true);
                    });
                });
                exportedFeatures += 1;
            } else if (gType === 'LineString' || gType === 'MultiLineString') {
                exportLineFeature(ctx, typeName, feature);
                exportedFeatures += 1;
            } else if (gType === 'Point' || gType === 'MultiPoint') {
                const pts = gType === 'Point'
                    ? [feature]
                    : feature.geometry.coordinates.map((coords) => ({ ...feature, geometry: { type: 'Point', coordinates: coords } }));

                for (const ptFeature of pts) {
                    if (typeName === 'csdi:DTAD_TS_POLE_PT') {
                        exportTsPolePt(ctx, typeName, ptFeature);
                    } else if (typeName === 'csdi:DTAD_DS_POLE_PT') {
                        exportDsPolePt(ctx, typeName, ptFeature);
                    } else if (typeName === 'csdi:DTAD_TRAFFIC_LIGHT_PT') {
                        exportTrafficLightPt(ctx, typeName, ptFeature);
                    } else if (typeName === 'csdi:DTAD_RD_MARK_SYM_PT') {
                        await exportRdMarkPoint(ctx, typeName, ptFeature, svgLoader, missingSvgs);
                    } else if (typeName === 'csdi:DTAD_TS_ABV_PT') {
                        await exportTsAbvPt(ctx, typeName, ptFeature, abvPoints, poleFeatures, showTsAbvSymbols, tsAbvSymbolScale, svgLoader, missingSvgs);
                    } else {
                        const p = projectToHkGrid(ptFeature.geometry.coordinates);
                        if (p) {
                            ctx.ensureLayer(shortLayerName(typeName), 7, 'CONTINUOUS');
                            ctx.addCircle(p[0], p[1], 0.2);
                        }
                    }
                    exportedFeatures += 1;
                }
            }
        }
    }

    const { dxfString, layerCount, entityCount, bounds: extBounds } = ctx.finalize();
    return {
        dxfString,
        stats: {
            activeLayers: layerList.length,
            layers: layerCount,
            entities: entityCount,
            features: exportedFeatures,
            skippedFeatures,
            missingSvgs: Array.from(missingSvgs),
            extents: extBounds,
        },
    };
};

export const downloadDxfFile = (dxfString, filename) => {
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const fallbackName = `hk-traffic-aids-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.dxf`;
    const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || fallbackName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
