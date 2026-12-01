/**
 * Offline advice used when the on-farm CNN is confident (>= threshold) so Gemini is not called.
 * General integrated-pest-management guidance only - always follow the product label and local
 * agriculture-officer advice for chemical doses. English only.
 */
type Entry = { cause: string; remedy: string };

const FUNGAL_NOTE = 'Use fungicides only as per label dose and interval.';

const TABLE: Record<string, Entry> = {
  'Apple|Apple Scab': { cause: 'Fungus (Venturia inaequalis) that spreads in cool, wet weather from infected fallen leaves.', remedy: `Remove and destroy fallen leaves, prune for airflow, avoid overhead watering. A protectant fungicide (e.g. mancozeb/captan) from bud break helps. ${FUNGAL_NOTE}` },
  'Apple|Black Rot': { cause: 'Fungus (Botryosphaeria) entering through wounds, dead wood and mummified fruit.', remedy: `Prune out cankers and dead wood, remove mummified fruit, keep trees stress-free. Copper or captan sprays can protect. ${FUNGAL_NOTE}` },
  'Apple|Cedar Apple Rust': { cause: 'Fungus that needs nearby juniper/cedar trees; spores spread by wind in wet spring weather.', remedy: `Remove nearby junipers if possible, rake and destroy infected leaves. Fungicide at pink-bud to petal-fall stage. ${FUNGAL_NOTE}` },
  'Cherry|Powdery Mildew': { cause: 'Fungus favoured by warm days, humid nights and dense canopy.', remedy: 'Prune to open the canopy, avoid excess nitrogen, spray wettable sulphur or an approved fungicide early.' },
  'Corn|Gray Leaf Spot': { cause: 'Fungus (Cercospora) that survives in crop residue; worse in warm, humid, dense stands.', remedy: `Rotate crops, bury or remove residue, use tolerant hybrids, improve spacing. Fungicide only if disease reaches upper leaves. ${FUNGAL_NOTE}` },
  'Corn|Common Rust': { cause: 'Fungus (Puccinia sorghi) spread by wind in cool, humid weather.', remedy: `Grow resistant hybrids and plant early. Fungicide only if pustules are heavy before tasselling. ${FUNGAL_NOTE}` },
  'Corn|Northern Leaf Blight': { cause: 'Fungus (Exserohilum turcicum) from residue; favoured by moderate temperature and long leaf wetness.', remedy: `Rotate crops, manage residue, use resistant hybrids. Fungicide if lesions spread above the ear leaf. ${FUNGAL_NOTE}` },
  'Grape|Black Rot': { cause: 'Fungus (Guignardia bidwellii) overwintering in mummified berries; wet, warm weather.', remedy: `Remove mummies and infected canes, open the canopy, spray protectant fungicide from early shoot growth. ${FUNGAL_NOTE}` },
  'Grape|Esca (Black Measles)': { cause: 'Complex of wood-rotting fungi entering through pruning wounds; stress makes it worse.', remedy: 'No cure. Prune in dry weather, seal large wounds, remove and burn dead vines, avoid water stress.' },
  'Grape|Leaf Blight (Isariopsis Leaf Spot)': { cause: 'Fungal leaf spot favoured by humid weather and dense foliage.', remedy: `Improve airflow, remove infected leaves, avoid overhead irrigation. Copper or mancozeb spray if it spreads. ${FUNGAL_NOTE}` },
  'Orange|Citrus Greening (Huanglongbing)': { cause: 'Bacterium (Candidatus Liberibacter) spread by the Asian citrus psyllid insect, or by infected planting material.', remedy: 'No cure. Remove and destroy infected trees, control psyllids (neem oil / approved insecticide), use certified disease-free saplings, keep trees well nourished. Report to the local horticulture department.' },
  'Peach|Bacterial Spot': { cause: 'Bacterium (Xanthomonas) spread by rain splash and wind in warm, wet weather.', remedy: 'Plant tolerant varieties, avoid overhead watering and excess nitrogen, prune for airflow, copper sprays in early season.' },
  'Bell Pepper|Bacterial Spot': { cause: 'Bacterium (Xanthomonas) carried on seed and splashed by rain or irrigation.', remedy: 'Use clean seed, rotate crops, avoid working in wet plants, copper-based spray at first signs, destroy crop residue.' },
  'Potato|Early Blight': { cause: 'Fungus (Alternaria solani); worse on stressed, nutrient-poor plants in warm, humid weather.', remedy: `Rotate crops, keep plants well fed and watered, remove infected leaves. Mancozeb or chlorothalonil protectant sprays. ${FUNGAL_NOTE}` },
  'Potato|Late Blight': { cause: 'Water mould (Phytophthora infestans) that spreads very fast in cool, wet, foggy weather.', remedy: `Act immediately: remove infected plants, avoid overhead irrigation, hill up soil, spray a systemic + protectant fungicide combination. ${FUNGAL_NOTE}` },
  'Squash|Powdery Mildew': { cause: 'Fungus favoured by warm dry days, humid nights and crowded plants.', remedy: 'Improve spacing and sunlight, remove badly infected leaves, spray wettable sulphur, neem oil or potassium bicarbonate.' },
  'Strawberry|Leaf Scorch': { cause: 'Fungus (Diplocarpon earlianum) spread by rain splash from old infected leaves.', remedy: 'Remove old leaves after harvest, use drip irrigation, increase spacing, use resistant varieties, fungicide if severe.' },
  'Tomato|Bacterial Spot': { cause: 'Bacterium (Xanthomonas) spread by seed, rain splash and handling wet plants.', remedy: 'Use disease-free seed/seedlings, rotate crops, avoid overhead watering, copper-based spray early, remove residue.' },
  'Tomato|Early Blight': { cause: 'Fungus (Alternaria solani) in soil and residue; worse in warm humid weather and on stressed plants.', remedy: `Remove lower infected leaves, mulch, stake plants, rotate crops, mancozeb/chlorothalonil spray. ${FUNGAL_NOTE}` },
  'Tomato|Late Blight': { cause: 'Water mould (Phytophthora infestans); spreads rapidly in cool, wet weather.', remedy: `Remove and destroy infected plants quickly, avoid overhead water, improve airflow, protectant + systemic fungicide. ${FUNGAL_NOTE}` },
  'Tomato|Leaf Mold': { cause: 'Fungus (Passalora fulva) favoured by high humidity (>85%) and poor ventilation.', remedy: 'Ventilate, reduce humidity, space plants, remove infected leaves, use resistant varieties, copper or chlorothalonil spray.' },
  'Tomato|Septoria Leaf Spot': { cause: 'Fungus (Septoria lycopersici) splashed up from soil and residue in wet weather.', remedy: `Remove lower leaves, mulch, avoid overhead watering, rotate 2-3 years, mancozeb or chlorothalonil spray. ${FUNGAL_NOTE}` },
  'Tomato|Spider Mites': { cause: 'Tiny mites that multiply in hot, dry, dusty conditions.', remedy: 'Spray water under leaves, use neem oil or insecticidal soap, avoid dust and water stress, use a miticide only if heavy.' },
  'Tomato|Target Spot': { cause: 'Fungus (Corynespora cassiicola) favoured by warm, humid weather and dense canopy.', remedy: `Improve airflow, remove infected leaves, rotate crops, protectant fungicide. ${FUNGAL_NOTE}` },
  'Tomato|Yellow Leaf Curl Virus': { cause: 'Virus spread by whiteflies.', remedy: 'No cure. Remove and destroy infected plants, control whiteflies (yellow sticky traps, neem oil, approved insecticide), use resistant varieties and nets in nursery.' },
  'Tomato|Mosaic Virus': { cause: 'Virus spread by contact (hands, tools), infected seed and debris.', remedy: 'No cure. Remove infected plants, disinfect tools, wash hands, use certified seed or resistant varieties, control weeds.' },
};

const HEALTHY: Entry = {
  cause: 'No disease detected on this leaf.',
  remedy: 'Plant looks healthy. Keep monitoring, water at the base, keep good spacing and balanced nutrition, and scan again if spots or curling appear.',
};

const GENERIC: Entry = {
  cause: 'Disease pattern recognised by the on-farm model.',
  remedy: 'Remove badly affected leaves, avoid overhead watering and consult your local agriculture officer for a suitable treatment.',
};

export function localAdvice(crop: string, condition: string): Entry {
  if (condition === 'Healthy') return HEALTHY;
  return TABLE[`${crop}|${condition}`] ?? GENERIC;
}
