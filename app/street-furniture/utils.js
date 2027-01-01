export function formatDrawingNo(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/\b(H\s*\d{4}(?:\/\d+)?)[A-Z]\b/g, '$1')
    .replace(/([–-]\s*\d{2})[A-Z]\b/g, '$1');
}

const DRAWING_CODE_RE = /\b(?:SSD\s*\d+(?:\(\d+\))?(?:-\d+)?[A-Z]*|H\s*\d{4}(?:\/\d+)?[A-Z]*|CL\s*\d{4}[A-Z]*)\b/gi;

function normCode(s) {
  return String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function stemCode(s) {
  return normCode(s).replace(/[A-Z]+$/, '');
}

// Explicit fallback overrides for select options whose labels omit the sub-drawing number
const EXPLICIT_OPTION_DRAWING_MAP = {
  h1111: {
    layout: { orthogonal: 'H 1111', non_orthogonal: 'H 1112' },
  },
  h2165b: {
    earthType: { rod: 'H 2165B', plate: 'H 2166B' },
  },
  h1118a: {
    variant: { e1: 'H 1118A', e2: 'H 1118A', e3: 'H 1118A' },
  },
};

function matchLinkByCode(codeStr, drawingLinks) {
  const targetNorm = normCode(codeStr);
  if (!targetNorm) return null;
  const exact = drawingLinks.find((l) => {
    const lblNorm = normCode(l.label);
    const fileNorm = normCode((l.url || '').split('/').pop()?.replace(/\.pdf$/i, ''));
    return lblNorm === targetNorm || fileNorm === targetNorm;
  });
  if (exact) return exact;
  const targetStem = stemCode(codeStr);
  if (!targetStem) return null;
  return (
    drawingLinks.find((l) => stemCode(l.label) === targetStem) || null
  );
}

function findLinkInText(text, drawingLinks) {
  if (!text) return null;
  const matches = String(text).match(DRAWING_CODE_RE);
  if (!matches) return null;
  for (const m of matches) {
    const hit = matchLinkByCode(m, drawingLinks);
    if (hit) return hit;
  }
  return null;
}

/**
 * Resolves the active HyD standard drawing PDF link for the bottom HUD button
 * based on the user's currently selected options and build summary.
 */
export function resolveActivePdfLink(model, params = {}, summary = '', drawingLinks = []) {
  const links = Array.isArray(drawingLinks) ? drawingLinks : [];
  if (links.length === 1) return links[0];

  if (links.length > 1) {
    // 1. Explicit option-to-drawing map for options without drawing codes in labels
    const modelMap = EXPLICIT_OPTION_DRAWING_MAP[model?.id];
    if (modelMap) {
      for (const [paramKey, valMap] of Object.entries(modelMap)) {
        const val = String(params?.[paramKey] ?? '');
        if (valMap[val]) {
          const hit = matchLinkByCode(valMap[val], links);
          if (hit) return hit;
        }
      }
    }

    // 2. Scan currently selected select-option labels (in param order, primary first)
    for (const p of model?.params || []) {
      if (p.type !== 'select' || !Array.isArray(p.options)) continue;
      if (p.showWhen && !p.showWhen(params)) continue;
      const val = params?.[p.key] ?? p.default;
      const opt = p.options.find((o) => String(o.value) === String(val));
      if (!opt) continue;
      const hit = findLinkInText(opt.label, links);
      if (hit) return hit;
    }

    // 3. Fall back to drawing code mentioned in the live build summary
    const fromSummary = findLinkInText(summary, links);
    if (fromSummary) return fromSummary;

    // 4. Match activeModel.pdfUrl back to its entry in drawingLinks
    if (model?.pdfUrl) {
      const byUrl = links.find((l) => l.url === model.pdfUrl);
      if (byUrl) return byUrl;
    }
    return links[0];
  }

  return {
    label: formatDrawingNo(model?.drawingNo).split('/')[0].trim() || 'PDF',
    url: model?.pdfUrl || '#',
  };
}

export const CATEGORY_ZH = {
  Roads: '道路結構',
  Drainage: '排水設施',
  'Landscaping & Paving': '園景及鋪路',
  Lighting: '街道照明',
  'Pedestrian & Control Railings': '行人及管制欄杆',
  'Bridge & Road Parapets': '橋樑及道路護欄',
  'Concrete Profile & Median Barriers': '混凝土護欄及中央分隔欄',
  Gates: '閘門',
  'Beam Barriers': '鋼樑護欄',
  'Bollards & Roadside Markers': '防撞柱及路邊標誌',
  'Roadside Infrastructure & Pits': '路邊設施及電纜井',
  'Traffic Signs & Street Name Plates': '交通標誌及街名牌',
  'Traffic Lights': '交通燈',
  'Multi-Item Assembly': '組合街景',
};
