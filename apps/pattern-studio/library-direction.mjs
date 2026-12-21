import { analyzeDirection, createReceipt, paletteColors, propose, describeColor } from './creative.mjs?v=20261222a';
import { artworkStyle, referenceForStyle } from './collection.mjs';
import { facetsForBrief, motifFacets } from './motif-morphology.mjs?v=20261222b';
import { PLAN_FIELDS, parsePlan } from '../../packages/local-art-director/planner.js?v=20261222d';

const hash = text => Array.from(text).reduce((seed, char) => Math.imul(seed ^ char.codePointAt(0), 16777619) >>> 0, 2166136261);
const lockedPattern = (base, locks) => Object.fromEntries(locks.filter(key => key in base.pattern).map(key => [key, base.pattern[key]]));
const facetLabels = { branching: 'fern-like', floral: 'floral', star: 'pointed', geometric: 'geometric', rings: 'circular', ornamental: 'ornate', outline: 'outlined', spokes: 'radiating' };
const cleanLines = /\b(?:clean vector|(?:clean|smooth) (?:vector )?(?:motif )?(?:line style|linework|lines?|outlines?|contours?)|(?:outlines?|contours?|linework|lines?) (?:clean|smooth))\b/gi;
const historicalLines = /\b(?:historical ink|original (?:ink|linework|outlines?|contours?)|historical linework)\b/gi;
const namedColors = { 'midnight blue': '#0D1B2A', 'dark blue': '#102F46', navy: '#18364D', indigo: '#203D5D',
  'ice blue': '#BEE4F6', 'light blue': '#A8D4E5', blue: '#466F9B', ivory: '#F6F0DF', cream: '#F4E9D7',
  white: '#F8FAFC', black: '#202327', 'sage green': '#A5B5A0', green: '#46705A', gold: '#D6A75F',
  'warm gold': '#D6A75F', rose: '#B96479', pink: '#E4A6BA', red: '#AB433D', lavender: '#B7A7CD',
  purple: '#755682', plum: '#783B55', teal: '#397B7B', silver: '#B9C9D2' };
const colorTerm = `(?<![a-z])(?:#[0-9a-f]{6}|(?:${Object.keys(namedColors).sort((a, b) => b.length - a.length).join('|')})\\b)`;

function requestedColors(prompt, colors) {
  const find = regex => {
    const match = prompt.match(new RegExp(regex, 'i'));
    if (!match || /\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index))) return null;
    return namedColors[match[1].toLowerCase()] ?? match[1].toUpperCase();
  };
  const background = find(`(${colorTerm})\\s+(?:background|ground|paper)\\b`) ||
    find(`\\bon (?:an? )?(${colorTerm})`) || find(`\\bbackground (?:in |of |is )?(${colorTerm})`);
  const figure = find(`(${colorTerm})\\s+(?:(?:branching|fern-like|floral|geometric|delicate|large|small|white|ornate|pointed)\\s+){0,2}(?:crystals?|snowflakes?|flakes?|motifs?|ink|linework)\\b`);
  const accent = find(`(${colorTerm})\\s+(?:accents?|sparks?)\\b`);
  if (!background && !figure && !accent) return null;
  const luminance = hex => {
    const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const bg = background || colors.background;
  const contrast = hex => (Math.max(luminance(hex), luminance(bg)) + 0.05) / (Math.min(luminance(hex), luminance(bg)) + 0.05);
  const fallback = luminance(bg) < 0.3 ? '#F8FAFC' : '#203D5D';
  const inks = figure ? [figure, ...(accent ? [accent] : [])] : colors.figures.filter(hex => contrast(hex) >= 2.3);
  if (!inks.length) inks.push(fallback);
  if (!figure && accent) inks.push(accent);
  return { background: bg, figures: [...new Set(inks)].slice(0, 3) };
}

function chooseMotifs(pool, wanted, count, seed, variant) {
  const picked = [];
  for (let i = 0; i < count; i++) {
    const facet = wanted.length ? wanted[i % wanted.length] : null;
    const remaining = pool.filter(tile => !picked.includes(tile));
    const matchingFacet = remaining.filter(tile => !facet || motifFacets(tile.id).includes(facet));
    const candidates = matchingFacet.length ? matchingFacet : remaining;
    if (!candidates.length) break;
    candidates.sort((a, b) => {
      // Prefer stronger matches, while varying the actual artwork and source page.
      const score = tile => wanted.filter(id => motifFacets(tile.id).includes(id)).length * 2
        + (hash(tile.id + ':' + seed + ':' + variant + ':' + i) / 4294967296)
        - (picked.some(other => other.id.split('.row-')[0] === tile.id.split('.row-')[0]) ? 0.6 : 0);
      return score(b) - score(a);
    });
    picked.push(candidates[0]);
  }
  return picked;
}

/** Search real collection records and create fresh, bounded compositions.
 * The small language model can compare the generated recipes after rendering.
 */
export function libraryDirections(base, prompt, tiles, palettes, locks, attributionFor, release, generation = 0, modelPlan = null) {
  const plan = modelPlan && parsePlan(Object.keys(PLAN_FIELDS).map(field => modelPlan[field]).join(' '));
  const shapeBrief = prompt.replace(cleanLines, ' ').replace(historicalLines, ' ');
  const { wanted, excluded } = facetsForBrief(shapeBrief);
  if (!wanted.length && /\b(?:botanical|garden|bouquet|leaves|leafy)\b/i.test(prompt) && !excluded.includes('floral')) wanted.push('floral');
  if (!wanted.length && /\b(?:delicate|lacework|filigree|jewelled|brooch)\b/i.test(prompt) && !excluded.includes('ornamental')) wanted.push('ornamental');
  if (!wanted.length && plan && !excluded.includes(plan.shape)) wanted.push(plan.shape);
  const pool = tiles.filter(tile => !excluded.some(facet => motifFacets(tile.id).includes(facet)));
  const matching = pool.filter(tile => !wanted.length || wanted.some(facet => motifFacets(tile.id).includes(facet)));
  const keepMotifs = locks.includes('motifs') || /\b(?:keep|reuse|retain|use) (?:my |the |these |current |selected |existing )+(?:motifs|crystals|snowflakes|selection)\b/i.test(prompt);
  if (!matching.length || wanted.some(facet => !matching.some(tile => motifFacets(tile.id).includes(facet)))) {
    return { candidates: [], matching, wanted, excluded, guidance: 'No verified motifs match all requested shape categories. Try a broader description.' };
  }
  if (keepMotifs && (base.motifs.some(ref => excluded.some(facet => motifFacets(ref.motif_id).includes(facet))) ||
      wanted.some(facet => !base.motifs.some(ref => motifFacets(ref.motif_id).includes(facet))))) {
    return { candidates: [], matching, wanted, excluded, guidance: 'The current selection conflicts with your shape request. Choose a new selection.' };
  }
  const seed = hash(prompt.trim().toLowerCase() + (generation ? ':' + generation : ''));
  const byId = new Map(tiles.map(tile => [tile.id, tile]));
  const requestedClean = [...prompt.matchAll(cleanLines)].some(match => !/\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index)));
  const requestedHistorical = [...prompt.matchAll(historicalLines)].some(match => !/\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index)));
  const style = requestedClean ? 'clean'
    : requestedHistorical ? 'historical'
      : artworkStyle(base.motifs, byId) === 'clean' ? 'clean' : 'historical';
  if (style === 'clean' && !matching.some(tile => tile.variants?.clean)) return { candidates: [], matching, wanted, excluded, guidance: 'Clean vector artwork is unavailable in this collection.' };
  const reference = tile => referenceForStyle(tile, style);
  const defaultPalette = palettes.edo_classic_indigo;
  const neutral = createReceipt(base.motifs, defaultPalette, base.attribution);
  neutral.collection_release = release;
  neutral.canvas = structuredClone(base.canvas);
  Object.assign(neutral.pattern, lockedPattern(base, locks));
  if (locks.includes('colors')) neutral.colors = structuredClone(base.colors);
  if (locks.includes('seed')) neutral.seed = base.seed;
  const jewelry = /\b(?:brooch|medallion)\b/i.test(prompt) && /\b(?:glints|sparks|accents)\b/i.test(prompt);
  const poeticBrief = [
    prompt,
    /\b(?:gilded|gold[- ]leaf|bronze|brass)\b/i.test(prompt) ? 'gold' : '',
    /\b(?:hush|barely touching|breathing room|spare)\b/i.test(prompt) && !/\b(?:dense|packed|compact)\b/i.test(prompt) ? 'airy' : '',
    jewelry && !/\b(?:grid|flurry|garden|kaleidoscope)\b/i.test(prompt) ? 'hero and sparks' : '',
  ].filter(Boolean).join(' ');
  const analysis = analyzeDirection(neutral, poeticBrief, palettes, locks, { librarySelection: true, libraryShapeExclusion: excluded.length > 0 });
  if (analysis.guidance) return { candidates: [], matching, wanted, excluded, guidance: analysis.guidance };
  let primary = analysis.direction?.receipt || neutral;
  const directedColors = requestedColors(prompt, primary.colors);
  if (directedColors && !locks.includes('colors')) primary.colors = directedColors;
  const explicitCount = /\b(\d{1,2}|one|two|three|four|five|six)\s+(?:[a-z-]+\s+){0,3}(?:motifs?|crystals?|snowflakes?|flakes?|shapes?|stars?|flowers?|hexagons?)\b/i.exec(prompt)?.[1]?.toLowerCase();
  const number = ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 })[explicitCount] || Number(explicitCount);
  const count = Math.min(matching.length, 32, number || Math.max(wanted.length, wanted.length === 1 ? 3 : 4));
  const templateSpecified = /\b(?:hero|sparks|centerpiece|centrepiece|flurry|snowfall|drifting snow|clusters?|ice garden|winter garden|kaleidoscope|paired motifs|geometric pair|grid|repeat|square|half.?drop|diagonal|hexagonal (?:layout|repeat)|no rotation|regular|aligned)\b/i.test(poeticBrief) || locks.includes('template');
  const alternativeTemplates = wanted.includes('floral') ? ['ice_garden', 'grid', 'hero_sparks']
    : wanted.includes('geometric') ? ['grid', 'kaleidoscope', 'hero_sparks']
      : ['flurry', 'grid', 'hero_sparks'];
  const colorWasSpecified = !!directedColors || JSON.stringify(primary.colors) !== JSON.stringify(neutral.colors) ||
    /\b(?:indigo|navy|blue|red|pink|gold|green|sage|white|black|mono|teal|plum|purple|dark|night|ink|mist|earth|tea|color|colour|palette)\b/i.test(prompt);
  let plannedSize = analysis.direction?.sizeIntent ?? null;
  let plannedSpacing = analysis.direction?.spacingIntent ?? null;
  if (plan) {
    const p = primary.pattern;
    const pattern = {};
    if (!templateSpecified) pattern.template = ({ grid: 'grid', hero: 'hero_sparks', flurry: 'flurry', garden: 'ice_garden', pair: 'kaleidoscope' })[plan.template];
    if (!plannedSpacing && !/\b(?:moderate|balanced|even) (?:spacing|gaps)\b/i.test(prompt)) {
      if (plan.spacing === 'airy') { pattern.density = 0.72; pattern.spacing = 44; plannedSpacing = 'open'; }
      if (plan.spacing === 'dense') { pattern.density = 1.35; pattern.spacing = 16; plannedSpacing = 'dense'; }
    }
    const density = locks.includes('density') ? p.density : pattern.density ?? p.density;
    const explicitMedium = /\b(?:medium|moderate|mid-sized) (?:motifs?|crystals?|snowflakes?)\b/i.test(prompt);
    if (!plannedSize && !explicitMedium) {
      pattern.scale = ({ small: 0.63, medium: 0.9, large: 1.25 })[plan.size] * density;
      plannedSize = plan.size === 'medium' ? null : plan.size;
    } else if (pattern.density !== undefined) pattern.scale = p.scale * density / p.density;
    if (!/\b(?:regular|aligned|random|randomness|jitter|variation|varied|organic|irregular|rotation)\b|hand.?made|hand.?print/i.test(prompt)) {
      Object.assign(pattern, ({
        regular: { placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0 },
        gentle: { placement_jitter: 0.16, rotation_jitter_deg: 6, scale_jitter: 0.1 },
        playful: { placement_jitter: 0.42, rotation_jitter_deg: 25, scale_jitter: 0.22 },
      })[plan.variation]);
    }
    const paletteId = ({ navy: 'winter_blizzard_night', ice: 'jp_winter_moon_ice', sage: 'winter_frosted_pine',
      gold: 'edo_tea_house', indigo: 'edo_classic_indigo', ivory: 'monochrome_edo', rose: 'jp_women_plum_sakura', mint: 'kids_pastel_spring' })[plan.palette];
    const colors = !colorWasSpecified && palettes[paletteId] ? paletteColors(palettes[paletteId]) : undefined;
    primary = propose(primary, { pattern, colors }, locks);
  }
  const alternateColors = ['jp_winter_moon_ice', 'edo_tea_house', 'winter_frosted_pine'];
  const visualGroups = [['branching', 'spokes'], ['floral', 'rings'], ['geometric', 'outline'], ['ornamental', 'star']];
  const candidates = [];
  for (let variant = 0; variant < (plan ? 1 : 4); variant++) {
    const available = style === 'clean' ? matching.filter(tile => tile.variants?.clean) : matching;
    const preferred = wanted.length ? wanted : visualGroups[variant].filter(facet => available.some(tile => motifFacets(tile.id).includes(facet)));
    const picked = keepMotifs ? base.motifs.map(ref => byId.get(ref.motif_id)) : chooseMotifs(available, preferred, count, seed, variant);
    if (picked.length !== (keepMotifs ? base.motifs.length : count) || wanted.some(facet => !picked.some(tile => motifFacets(tile.id).includes(facet)))) continue;
    const refs = keepMotifs && !requestedClean && !requestedHistorical ? base.motifs : picked.map(reference);
    const template = templateSpecified || variant === 0 ? (primary.pattern.template || 'grid') : alternativeTemplates[variant - 1];
    // Alternative visual directions share the explicit brief controls. Only
    // unmentioned template/color parameters can be explored.
    const colors = !colorWasSpecified && variant > 0 && palettes[alternateColors[variant - 1]]
      ? paletteColors(palettes[alternateColors[variant - 1]]) : primary.colors;
    const receipt = propose(primary, { pattern: { template }, motifs: refs, colors,
      seed: hash(seed + ':' + variant) }, locks);
    receipt.collection_release = release;
    receipt.attribution = attributionFor(receipt.motifs);
    const descriptors = [...new Set(picked.flatMap(tile => motifFacets(tile.id)))].sort((a, b) =>
      picked.filter(tile => motifFacets(tile.id).includes(b)).length - picked.filter(tile => motifFacets(tile.id).includes(a)).length);
    candidates.push({ title: plan ? 'AI-planned composition' : ['Collection composition', 'Alternative arrangement', 'Another motif combination', 'Variation on the brief'][variant],
      receipt, facets: descriptors, sizeIntent: plannedSize, spacingIntent: plannedSpacing });
  }
  return { candidates, matching, wanted, excluded, guidance: candidates.length ? null : 'Choose fewer motifs or broaden the shape request.' };
}

export function renderedMotifSizes(repeatCell) {
  const placements = repeatCell?.placements ?? [];
  if (!placements.length) return null;
  const diameter = placement => Math.max(placement.width, placement.height);
  const sizes = placements.map(diameter).sort((a, b) => a - b);
  const main = placements.some(p => p.role === 'hero') ? placements.filter(p => p.role === 'hero').map(diameter).sort((a, b) => a - b) : sizes;
  return { min: sizes[0], median: main[Math.floor(main.length / 2)], max: sizes.at(-1), lowerQuartile: sizes[Math.floor(sizes.length / 4)] };
}

/** Detect unintentionally microscopic placements while keeping intended sparks. */
export function readableComposition(cell, canvas, intent = null) {
  const sizes = renderedMotifSizes(cell);
  if (!sizes) return false;
  const explicitSmall = intent === 'small';
  const threshold = Math.min(64, Math.max(24, Math.min(canvas.width, canvas.height) * 0.055));
  const mainThreshold = threshold * (explicitSmall ? 0.5 : intent === 'large' ? 2.3 : 1);
  return sizes.median >= mainThreshold &&
    sizes.min >= Math.min(12, threshold * (explicitSmall ? 0.12 : 0.24));
}

/** Increase requested scale first; relax repeat packing only when necessary. */
export function sizeRepair(receipt, locks = [], attempt = 0) {
  const p = receipt.pattern;
  const pattern = attempt === 0
    ? { scale: Math.max(0.9, p.scale * 1.4) }
    : { scale: Math.max(1.05, p.scale * 1.2), density: Math.max(0.35, p.density * 0.72), spacing: p.spacing + 12 };
  return propose(receipt, { pattern }, locks);
}

/** Keep the requested motif diameter when adjusting density independently. */
export function densityEdit(receipt, density, requestedRatio = receipt.pattern.scale / receipt.pattern.density) {
  return propose(receipt, { pattern: { density, scale: requestedRatio * density } });
}

export function libraryCandidateSummary(item, sizes) {
  const p = item.receipt.pattern;
  const template = { grid: 'classic geometric textile repeat', hero_sparks: 'large hero medallions and tiny accent sparks',
    flurry: 'drifting snowfall, scattered varied-size crystals', ice_garden: 'botanical clusters like winter blossoms',
    kaleidoscope: 'paired geometric crystals with alternating angles' }[p.template ?? 'grid'];
  const shapes = item.facets.slice(0, 2).map(facet => facetLabels[facet]).join(' and ') || 'mixed';
  const ink = [...new Set(item.receipt.colors.figures.map(describeColor))].slice(0, 2).join(', ');
  const pitch = 160 / p.density + p.spacing;
  const spacing = pitch > 230 ? 'very wide airy gaps' : pitch > 180 ? 'open airy spacing' : pitch < 125 ? 'compact close repeats' : 'moderate spacing';
  const size = sizes.median > 135 ? 'large crystals' : sizes.median < 65 ? 'fine small crystals' : 'medium crystals';
  const variation = p.template === 'flurry' ? 'organic drifting placement' : p.placement_jitter > 0.1 ? 'varied placement' : 'regular placement';
  return [template, `${shapes} snow crystals`, `${describeColor(item.receipt.colors.background)} ground, ${ink} ink`,
    spacing, size, variation].join('; ').slice(0, 200);
}
