export function formatDrawingNo(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/\b(H\s*\d{4}(?:\/\d+)?)[A-Z]\b/g, '$1')
    .replace(/([–-]\s*\d{2})[A-Z]\b/g, '$1');
}

export const CATEGORY_ZH = {
  Roads: '道路結構',
  Drainage: '排水設施',
  'Landscaping & Paving': '園景及鋪路',
  Lighting: '街道照明',
  'Pedestrian & Control Railings': '行人及管制欄杆',
  'Concrete Profile & Median Barriers': '混凝土護欄及中央分隔欄',
  Gates: '閘門',
  'Beam Barriers': '鋼樑護欄',
  'Bollards & Roadside Markers': '防撞柱及路邊標誌',
  'Roadside Infrastructure & Pits': '路邊設施及電纜井',
  'Traffic Signs & Street Name Plates': '交通標誌及街名牌',
  'Traffic Lights': '交通燈',
  'Multi-Item Assembly': '組合街景',
};
