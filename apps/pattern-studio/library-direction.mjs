import { analyzeDirection, createReceipt, paletteColors, propose, describeColor } from './creative.mjs?v=20261228a';
import { artworkStyle, referenceForStyle } from './collection.mjs?v=20261228a';
import { facetsForBrief, motifFacets } from './motif-morphology.mjs?v=20261228a';
import { PLAN_FIELDS, parsePlan } from '../../packages/local-art-director/planner.js?v=20261222d';
import { artworkContrastWarning } from './director-colors.mjs?v=20261228a';

const hash = text => Array.from(text).reduce((seed, char) => Math.imul(seed ^ char.codePointAt(0), 16777619) >>> 0, 2166136261);
const lockedPattern = (base, locks) => Object.fromEntries(locks.filter(key => key in base.pattern).map(key => [key, base.pattern[key]]));
const facetLabels = { branching: 'fern-like', floral: 'floral', star: 'pointed', geometric: 'geometric', rings: 'circular', ornamental: 'ornate', outline: 'outlined', spokes: 'radiating' };
const cleanLines = /\b(?:(?:clean|smooth|crisp) vector|(?:clean|smooth|crisp) (?:vector )?(?:motif )?(?:line style|linework|lines?|outlines?|contours?)|(?:outlines?|contours?|linework|lines?) (?:clean|smooth|crisp))\b/gi;
const historicalLines = /\b(?:historical ink|original (?:ink|linework|outlines?|contours?)|historical linework)\b/gi;
const countWords = Object.fromEntries([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
].map((word, index) => [word, index + 1]));
for (let index = 1; index < 10; index++) countWords[`twenty-${Object.keys(countWords)[index - 1]}`] = 20 + index;
Object.assign(countWords, { thirty: 30, 'thirty-one': 31, 'thirty-two': 32 });
const countToken = `(?:\\d{1,2}|${Object.keys(countWords).sort((a, b) => b.length - a.length).join('|')})`;
const countNouns = 'motifs?|crystals?|snowflakes?|flakes?|shapes?|stars?|flowers?|rosettes?|hexagons?|rings?|circles?|ferns?|spokes?|outlines?|medallions?';
const countPattern = new RegExp(`(?<![\\w-])(${countToken})\\s+((?:(?!${countToken}\\b|and\\b|or\\b|no\\b)[a-z-]+\\s+){0,4}?(?:${countNouns}))\\b`, 'gi');

// Role counts describe distinct library artworks. The template repeats these
// artworks at its own seeded placement density.
function requestedRoleCounts(prompt) {
  const phrase = new RegExp(`(?<![\\w-])(${countToken})\\s+((?:[a-z-]+\\s+){0,4}?(?:${countNouns}|accents?|sparks?))\\b`, 'gi');
  const roles = { hero: [], spark: [] };
  for (const match of prompt.matchAll(phrase)) {
    if (/\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index))) continue;
    const words = match[2];
    const role = /\b(?:large|larger|big|hero|central|centrepiece|centerpiece)\b/i.test(words) ? 'hero'
      : /\b(?:small|smaller|tiny|accents?|sparks?)\b/i.test(words) ? 'spark' : null;
    if (!role) continue;
    const number = countWords[match[1].toLowerCase()] ?? Number(match[1]);
    roles[role].push({ number, facet: facetsForBrief(words).wanted[0] ?? null });
  }
  if (!roles.hero.length || !roles.spark.length ||
      !/\b(?:hero|sparks?|accents?|centerpiece|centrepiece)\b/i.test(prompt)) return null;
  const heroes = roles.hero.reduce((sum, item) => sum + item.number, 0);
  const sparks = roles.spark.reduce((sum, item) => sum + item.number, 0);
  return { heroes, sparks, slots: [...roles.hero, ...roles.spark].flatMap(item => Array(item.number).fill(item.facet)) };
}

function requestedMotifCounts(prompt, wanted) {
  const quotas = new Map();
  const additional = new Set();
  let total = null;
  for (const match of prompt.matchAll(countPattern)) {
    // Hero and accent sizes/counts describe individual placement roles rather
    // than the number of unique library artworks in the whole composition.
    if (/\b(?:hero|central|centrepiece|centerpiece|accent|surrounding)\b/i.test(match[2]) ||
        /\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index))) continue;
    const number = countWords[match[1].toLowerCase()] ?? Number(match[1]);
    const facets = facetsForBrief(match[2]).wanted.filter(facet => wanted.includes(facet));
    if (facets.length === 1) {
      quotas.set(facets[0], number);
      const following = /^\s+(?:and|or|plus)\s+([^,.;!?]+)/i.exec(prompt.slice(match.index + match[0].length));
      if (following && !new RegExp(`^${countToken}\\b`, 'i').test(following[1])) {
        for (const facet of facetsForBrief(following[1]).wanted) {
          if (facet !== facets[0] && wanted.includes(facet)) additional.add(facet);
        }
      }
    }
    else if (total === null) total = number;
  }
  for (const facet of additional) if (!quotas.has(facet)) quotas.set(facet, 1);
  const minimum = [...quotas.values()].reduce((sum, number) => sum + number, 0);
  return { total: total ?? (quotas.size ? minimum : null), minimum, quotas };
}

function chooseMotifs(pool, wanted, count, seed, variant, quotas = new Map(), roleSlots = null) {
  const slots = roleSlots ? [...roleSlots] : [];
  const slotCounts = new Map(wanted.map(facet => [facet, 0]));
  if (roleSlots) for (const facet of slots) if (facet) slotCounts.set(facet, (slotCounts.get(facet) ?? 0) + 1);
  // Select one distinct record for each explicit family slot. Interleave them
  // so adjacent roles also alternate families where the repeat supports it.
  while (slots.length < count) {
    if (!wanted.length) { slots.push(null); continue; }
    const facet = wanted.reduce((best, id) => {
      const needs = id => (quotas.get(id) ?? 0) - slotCounts.get(id);
      if (Math.max(needs(id), 0) !== Math.max(needs(best), 0)) return needs(id) > needs(best) ? id : best;
      return slotCounts.get(id) < slotCounts.get(best) ? id : best;
    });
    slots.push(facet);
    slotCounts.set(facet, slotCounts.get(facet) + 1);
  }
  const picked = Array(count).fill(null), owners = new Map();
  const unslotted = wanted.filter(facet => !slotCounts.get(facet));
  const eligible = new Map(pool.map(tile => [tile.id, motifFacets(tile.id)]));
  const page = tile => tile.id.split('.row-')[0];

  // A multi-tag motif may fill one slot, not several distinct-artwork slots.
  // Prefer visibly separate family representatives. If those are scarce, the
  // augmenting assignment can move an earlier motif to a different slot.
  function assign(index, visited) {
    const facet = slots[index];
    const missing = unslotted.filter(id => !picked.some(tile => tile && eligible.get(tile.id).includes(id)));
    const score = tile => {
      const tags = eligible.get(tile.id);
      return -2 * wanted.filter(id => id !== facet && slotCounts.get(id) && tags.includes(id)).length
        + 3 * missing.filter(id => tags.includes(id)).length
        + hash(`${tile.id}:${seed}:${variant}:${index}`) / 4294967296
        - (picked.some(other => other && page(other) === page(tile)) ? 0.6 : 0);
    };
    const candidates = pool.filter(tile => !visited.has(tile.id) && (!facet || eligible.get(tile.id).includes(facet)))
      .map(tile => ({ tile, score: score(tile) })).sort((a, b) => b.score - a.score).map(item => item.tile);
    const free = candidates.find(tile => !owners.has(tile.id));
    if (free) {
      owners.set(free.id, index);
      picked[index] = free;
      return true;
    }
    for (const tile of candidates) {
      if (visited.has(tile.id)) continue;
      visited.add(tile.id);
      if (assign(owners.get(tile.id), visited)) {
        owners.set(tile.id, index);
        picked[index] = tile;
        return true;
      }
    }
    return false;
  }
  for (let index = 0; index < count; index++) {
    if (!assign(index, new Set())) return [];
  }
  return picked;
}

const covers = (tiles, wanted) => wanted.every(facet => tiles.some(tile => motifFacets(tile.id).includes(facet)));
const sameSelection = (a, b) => a.length === b.length && a.every(tile => b.some(other => other.id === tile.id));

/** Search real collection records and create fresh, bounded compositions.
 * The small language model can compare the generated recipes after rendering.
 */
export function libraryDirections(base, prompt, tiles, palettes, locks, attributionFor, release, generation = 0, modelPlan = null) {
  const plan = modelPlan && parsePlan(Object.keys(PLAN_FIELDS).map(field => modelPlan[field]).join(' '));
  const shapeBrief = prompt.replace(cleanLines, ' ').replace(historicalLines, ' ');
  const { wanted, excluded } = facetsForBrief(shapeBrief);
  if (!wanted.length && /\b(?:botanical|garden|bouquet|leaves|leafy)\b/i.test(prompt) && !excluded.includes('floral')) wanted.push('floral');
  if (!wanted.length && /\b(?:delicate|lacework|filigree|jewelled|brooch)\b/i.test(prompt) && !excluded.includes('ornamental')) wanted.push('ornamental');
  const modelAddedFacet = !wanted.length && plan && !excluded.includes(plan.shape);
  if (modelAddedFacet) wanted.push(plan.shape);
  const roles = requestedRoleCounts(shapeBrief);
  if (roles && (roles.heroes !== 1 || roles.sparks < 1 || roles.sparks > 31)) {
    return { candidates: [], matching: [], wanted, excluded, guidance: 'Hero and Sparks supports one distinct hero artwork and up to 31 distinct accent artworks. Choose compatible artwork counts.' };
  }
  if (roles && /\b(?:placements?|instances?)\b|\bper (?:hero|primary|motif)\b/i.test(shapeBrief)) {
    return { candidates: [], matching: [], wanted, excluded, guidance: 'Hero and Sparks repeats artwork on its seeded lattice. The template cannot set an exact placement ratio; specify distinct artwork counts or adjust template intensity for approximate spark density.' };
  }
  const requested = roles ? { total: roles.heroes + roles.sparks, minimum: 0, quotas: new Map() } : requestedMotifCounts(shapeBrief, wanted);
  const pool = tiles.filter(tile => !excluded.some(facet => motifFacets(tile.id).includes(facet)));
  const matching = pool.filter(tile => !wanted.length || wanted.some(facet => motifFacets(tile.id).includes(facet)));
  const keepMotifs = locks.includes('motifs') || /\b(?:keep|reuse|retain|use) (?:my |the |these |current |selected |existing |same )+(?:motifs|crystals|snowflakes|selection)\b(?!\s+(?:large|small|medium|wide|narrow|bold|delicate|visible|evenly|well|from|under|above|at)\b)/i.test(prompt);
  if (!matching.length || wanted.some(facet => !matching.some(tile => motifFacets(tile.id).includes(facet)))) {
    return { candidates: [], matching, wanted, excluded, guidance: 'No verified motifs match all requested shape categories. Try a broader description.' };
  }
  if (requested.total !== null && (requested.total < 1 || requested.total > 32 || requested.minimum > requested.total || requested.total > (roles ? pool.length : matching.length))) {
    return { candidates: [], matching, wanted, excluded, guidance: 'The requested motif counts cannot be combined. Choose a total of 1–32 available distinct motifs and compatible family counts.' };
  }
  if (keepMotifs && (base.motifs.some(ref => excluded.some(facet => motifFacets(ref.motif_id).includes(facet))) ||
      (requested.total !== null && requested.total !== base.motifs.length) ||
      wanted.some(facet => !base.motifs.some(ref => motifFacets(ref.motif_id).includes(facet))))) {
    return { candidates: [], matching, wanted, excluded, guidance: 'The current selection conflicts with your shape request. Choose a new selection.' };
  }
  const ruleSeed = hash(prompt.trim().toLowerCase() + (generation ? ':' + generation : ''));
  const seed = plan ? hash(`${ruleSeed}:${Object.keys(PLAN_FIELDS).map(field => plan[field]).join(' ')}`) : ruleSeed;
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
  // Match the spacing preservation language used by analyzeDirection. New
  // compositions otherwise start from the default packing and lose the
  // current design's explicitly retained spacing and size ratio.
  const keepSpacing = /\b(?:(?:keep|preserve|retain|maintain) (?:the )?(?:same )?(?:spacing|density|gaps)|(?:spacing|density|gaps) unchanged|same spacing)\b/i.test(prompt);
  if (keepSpacing) {
    Object.assign(neutral.pattern, { density: base.pattern.density, spacing: base.pattern.spacing, scale: base.pattern.scale });
  }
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
  if (roles && primary.pattern.template !== 'hero_sparks') {
    return { candidates: [], matching, wanted, excluded, guidance: 'Unlock the template and choose Hero and Sparks for distinct hero and accent artwork.' };
  }
  const heroFamily = analysis.direction?.heroFamily;
  const sparkFamilies = analysis.direction?.sparkFamilies ?? [];
  const count = roles ? requested.total : Math.min(matching.length, 32, requested.total ?? Math.max(wanted.length, wanted.length === 1 ? 3 : 4));
  const templateSpecified = /\b(?:hero|sparks|centerpiece|centrepiece|flurry|snowfall|drifting snow|clusters?|ice garden|winter garden|kaleidoscope|paired motifs|geometric pair|grid|repeat|square|half.?drop|diagonal|hexagonal (?:layout|repeat)|no rotation|regular|aligned)\b/i.test(poeticBrief) || locks.includes('template') || primary.pattern.template === 'hero_sparks';
  const alternativeTemplates = wanted.includes('floral') ? ['ice_garden', 'grid', 'hero_sparks']
    : wanted.includes('geometric') ? ['grid', 'kaleidoscope', 'hero_sparks']
      : ['flurry', 'grid', 'hero_sparks'];
  const colorWasSpecified = analysis.colorRequested || JSON.stringify(primary.colors) !== JSON.stringify(neutral.colors) ||
    /\b(?:indigo|navy|blue|red|pink|gold|green|sage|white|black|mono|teal|plum|purple|dark|night|ink|mist|earth|tea|color|colour|palette)\b/i.test(prompt);
  let plannedSize = analysis.direction?.sizeIntent ?? null;
  let plannedSpacing = keepSpacing ? 'keep' : analysis.direction?.spacingIntent ?? null;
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
      // The model can suggest a finer pattern, but only an explicit user brief
      // should relax the minimum readable motif size.
      pattern.scale = ({ small: 0.8, medium: 0.9, large: 1.25 })[plan.size] * density;
      plannedSize = plan.size === 'large' ? 'large' : null;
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
    const eligible = roles ? pool : matching;
    const available = style === 'clean' ? eligible.filter(tile => tile.variants?.clean) : eligible;
    const preferred = wanted.length ? wanted : visualGroups[variant].filter(facet => available.some(tile => motifFacets(tile.id).includes(facet)));
    let picked = keepMotifs ? base.motifs.map(ref => byId.get(ref.motif_id)) : chooseMotifs(available, preferred, count, seed, variant, requested.quotas, roles?.slots);
    if (plan && !keepMotifs && picked.length === count && !modelAddedFacet && available.length > count) {
      const rulePreferred = wanted.length ? wanted : visualGroups[0].filter(facet => available.some(tile => motifFacets(tile.id).includes(facet)));
      const firstRuleSelection = chooseMotifs(available, rulePreferred, count, ruleSeed, 0, requested.quotas, roles?.slots);
      if (sameSelection(picked, firstRuleSelection)) {
        for (const tile of firstRuleSelection) {
          const alternate = chooseMotifs(available.filter(other => other.id !== tile.id), preferred, count, seed, variant, requested.quotas, roles?.slots);
          if (alternate.length === count && covers(alternate, wanted)) { picked = alternate; break; }
        }
      }
    }
    if (picked.length !== (keepMotifs ? base.motifs.length : count) || !covers(picked, wanted)) continue;
    if (keepMotifs && requested.quotas.size && !chooseMotifs(picked, wanted, picked.length, seed, variant, requested.quotas).length) continue;
    if (roles && !roles.slots.every((facet, index) => !facet || motifFacets(picked[index].id).includes(facet))) continue;
    if (heroFamily && !roles) {
      const eligibleHeroes = (keepMotifs ? picked.slice(0, 1) : picked).filter(tile =>
        motifFacets(tile.id).includes(heroFamily) && sparkFamilies.every(facet =>
          picked.some(other => other !== tile && motifFacets(other.id).includes(facet))));
      // The repeat composer uses the first motif as its hero. Prefer a visually distinct
      // representative that does not share the smaller accent families.
      eligibleHeroes.sort((a, b) => sparkFamilies.filter(facet => motifFacets(a.id).includes(facet)).length -
        sparkFamilies.filter(facet => motifFacets(b.id).includes(facet)).length);
      if (!eligibleHeroes.length) continue;
      if (!keepMotifs) picked = [eligibleHeroes[0], ...picked.filter(tile => tile !== eligibleHeroes[0])];
    }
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
      receipt, facets: descriptors, sizeIntent: plannedSize, spacingIntent: plannedSpacing, contrastWarning: artworkContrastWarning(receipt.colors) });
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
  // Flurry has no designated hero role; large briefs must keep the smaller scale band legible too.
  if (intent === 'large' && cell.placements.every(p => p.role === 'flake') && sizes.lowerQuartile < threshold * 1.8) return false;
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
