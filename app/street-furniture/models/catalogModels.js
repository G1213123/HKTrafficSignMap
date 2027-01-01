import { RAILING_MODELS } from './categories/railings.js';
import { PARAPET_MODELS } from './categories/parapets.js';
import { CONCRETE_BARRIER_MODELS } from './categories/concreteBarriers.js';
import { BEAM_BARRIER_MODELS } from './categories/beamBarriers.js';
import { BOLLARD_MODELS } from './categories/bollards.js';
import { DRAW_PIT_MODELS } from './categories/drawPits.js';
import { SECTION1_ROAD_MODELS } from './categories/section1Roads.js';
import { SECTION1_EXTENDED_MODELS } from './categories/section1Extended.js';
import { SECTION3_DRAINAGE_MODELS } from './categories/section3Drainage.js';
import { SECTION5_PAVING_MODELS } from './categories/section5Paving.js';
import { LIGHTING_COLUMN_MODELS } from './categories/lightingColumns.js';
import { TRAFFIC_SIGN_MODELS } from './categories/trafficSigns.js';
import { TRAFFIC_LIGHT_MODELS } from './categories/trafficLights.js';
import { STREETSCAPE_ASSEMBLY_MODELS } from './categories/streetscapeAssembly.js';

const CATEGORY_ORDER = [
  'Roads',
  'Concrete Profile & Median Barriers',
  'Beam Barriers',
  'Bollards & Roadside Markers',
  'Pedestrian & Control Railings',
  'Bridge & Road Parapets',
  'Gates',
  'Drainage',
  'Landscaping & Paving',
  'Lighting',
  'Roadside Infrastructure & Pits',
  'Traffic Signs & Street Name Plates',
  'Traffic Lights',
];

const categoryRank = (cat) => {
  const idx = CATEGORY_ORDER.indexOf(cat);
  return idx === -1 ? CATEGORY_ORDER.length : idx;
};

export const HYD_MODELS = [
  ...SECTION1_ROAD_MODELS,
  ...SECTION1_EXTENDED_MODELS,
  ...CONCRETE_BARRIER_MODELS,
  ...BEAM_BARRIER_MODELS,
  ...BOLLARD_MODELS,
  ...RAILING_MODELS,
  ...PARAPET_MODELS,
  ...SECTION3_DRAINAGE_MODELS,
  ...SECTION5_PAVING_MODELS,
  ...LIGHTING_COLUMN_MODELS,
  ...DRAW_PIT_MODELS,
  ...TRAFFIC_SIGN_MODELS,
  ...TRAFFIC_LIGHT_MODELS,
]
  .filter((m) => !m.hidden)
  .sort((a, b) => categoryRank(a.category) - categoryRank(b.category));

export {
  SECTION1_ROAD_MODELS,
  SECTION1_EXTENDED_MODELS,
  SECTION3_DRAINAGE_MODELS,
  SECTION5_PAVING_MODELS,
  LIGHTING_COLUMN_MODELS,
  RAILING_MODELS,
  PARAPET_MODELS,
  CONCRETE_BARRIER_MODELS,
  BEAM_BARRIER_MODELS,
  BOLLARD_MODELS,
  DRAW_PIT_MODELS,
  TRAFFIC_SIGN_MODELS,
  TRAFFIC_LIGHT_MODELS,
  STREETSCAPE_ASSEMBLY_MODELS,
};
