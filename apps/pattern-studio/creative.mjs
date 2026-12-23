import { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, validateReceipt as validateComposerReceipt } from '../../packages/pattern-composer/index.js';
import { requestedColors } from './director-colors.mjs?v=20261228a';

export const RELEASE = '0.0.0-demo';
export const LAYOUTS = SUPPORTED_LAYOUTS;
export const DISTRIBUTIONS = SUPPORTED_DISTRIBUTIONS;
export const TEMPLATES = SUPPORTED_TEMPLATES;
export const ATTRIBUTION_KEYS = ['project', 'original_work', 'original_author', 'source_institution', 'source_url', 'required_credit'];
export const PATTERN_LIMITS = {
  scale: [0.1, 2], density: [0.1, 4], spacing: [0, 1024], orientation_deg: [-360, 360],
  placement_jitter: [0, 1], rotation_jitter_deg: [0, 180], scale_jitter: [0, 1], template_intensity: [0, 1],
};

const clone = value => structuredClone(value);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = value => Math.round(value * 100) / 100;

export function paletteColors(palette) {
  return { background: palette.bg, figures: [...new Set([palette.ink, palette.accent])] };
}

export function createReceipt(assets, palette, attribution, composerVersion = COMPOSER_VERSION) {
  return {
    schema_version: '1.0.0', composer_version: composerVersion, collection_release: RELEASE,
    motifs: assets.map(({ motif_id, artifact_sha256 }) => ({ motif_id, artifact_sha256 })),
    canvas: { width: 1200, height: 900 },
    pattern: { layout: 'halfdrop', scale: 0.9, density: 1, spacing: 26, orientation_deg: 0, placement_jitter: 0, rotation_jitter_deg: 0,
      ...(composerVersion === '1.0.0' ? {} : { distribution: 'balanced', scale_jitter: 0 }),
      ...(composerVersion === COMPOSER_VERSION ? { template: 'grid', template_intensity: 0.5 } : {}) },
    colors: paletteColors(palette), seed: 7,
    attribution: Object.fromEntries(ATTRIBUTION_KEYS.map(key => [key, attribution[key]])),
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Validate against the supported demo collection before any preview or import. */
export function validateReceipt(receipt, assets, attribution, composerVersion = null) {
  validateComposerReceipt(receipt);
  if (composerVersion !== null) assert(receipt.composer_version === composerVersion, 'Unsupported composer version.');
  assert(receipt.collection_release === RELEASE, 'This receipt requires a collection other than this demo.');
  assert(Array.isArray(receipt.motifs) && receipt.motifs.length > 0 && receipt.motifs.length <= assets.length, 'Select one or more available motifs.');
  const seen = new Set();
  for (const motif of receipt.motifs) {
    assert(!seen.has(motif.motif_id) && assets.some(asset => asset.motif_id === motif.motif_id && asset.artifact_sha256 === motif.artifact_sha256), 'Unknown motif or different artwork hash.');
    seen.add(motif.motif_id);
  }
  assert(ATTRIBUTION_KEYS.every(key => receipt.attribution[key] === attribution[key]), 'Required source attribution is missing or changed.');
  return clone(receipt);
}

function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ state >>> 15, state | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

/** Apply only editable, bounded fields to a receipt. Locks apply to creative proposals. */
export function propose(base, { pattern = {}, colors, motifs, seed } = {}, locks = []) {
  const next = clone(base);
  const blocked = new Set(locks);
  for (const [key, value] of Object.entries(pattern)) {
    if (blocked.has(key)) continue;
    if (key === 'layout' && LAYOUTS.includes(value)) next.pattern.layout = value;
    else if (key === 'distribution' && DISTRIBUTIONS.includes(value)) {
      if (value !== (next.pattern.distribution ?? 'legacy')) {
        if (next.composer_version === '1.0.0') next.composer_version = '1.1.0';
        next.pattern.distribution = value;
      }
    } else if (key === 'template' && TEMPLATES.includes(value)) {
      if (value !== (next.pattern.template ?? 'grid')) {
        next.composer_version = COMPOSER_VERSION;
        next.pattern.template = value;
      }
    } else if (Object.hasOwn(PATTERN_LIMITS, key) && Number.isFinite(value)) {
      const proposed = round(clamp(value, ...PATTERN_LIMITS[key]));
      if (key === 'scale_jitter') {
        if (proposed === (next.pattern.scale_jitter ?? 0)) continue;
        if (next.composer_version === '1.0.0') next.composer_version = '1.1.0';
      }
      if (key === 'template_intensity') {
        if (proposed === (next.pattern.template_intensity ?? 0.5)) continue;
        next.composer_version = COMPOSER_VERSION;
      }
      next.pattern[key] = proposed;
    }
  }
  if (colors && !blocked.has('colors')) next.colors = clone(colors);
  if (motifs && !blocked.has('motifs')) next.motifs = clone(motifs);
  if (Number.isInteger(seed) && !blocked.has('seed')) next.seed = seed >>> 0;
  return next;
}

export function safari(base, palettes, locks = [], batch = 0) {
  const random = randomSource((base.seed + Math.imul(batch + 1, 0x9e3779b9)) >>> 0);
  const paletteIds = Object.keys(palettes).filter(id => id !== 'none');
  const pick = array => array[Math.floor(random() * array.length)];
  const pattern = base.pattern;
  const alternatives = [
    { title: 'Quiet rhythm', pattern: { density: pattern.density * 0.7, spacing: pattern.spacing + 15, placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0, distribution: 'interleaved' } },
    { title: 'Textile repeat', pattern: { layout: 'halfdrop', density: pattern.density * 1.4, scale: pattern.scale * 0.8, spacing: Math.max(8, pattern.spacing - 8), distribution: 'balanced', scale_jitter: 0.08 } },
    { title: 'Geometric study', pattern: { layout: pick(['hex', 'diagonal', 'square']), orientation_deg: pick([0, 15, 30]), placement_jitter: 0, scale_jitter: 0, distribution: 'interleaved' } },
    { title: 'Bold forms', pattern: { scale: pattern.scale * 1.3, spacing: pattern.spacing + 10, density: pattern.density * 0.85, distribution: 'balanced', scale_jitter: 0.14 } },
    { title: 'Hand-printed', pattern: { layout: pick(LAYOUTS), placement_jitter: 0.12 + random() * 0.12, rotation_jitter_deg: 3 + random() * 5, distribution: 'balanced', scale_jitter: 0.08 + random() * 0.1 } },
  ];
  return alternatives.map((item, index) => {
    const paletteId = pick(paletteIds);
    const changed = index === 1 || index === 3 || index === 4;
    return { title: item.title, receipt: propose(base, {
      pattern: item.pattern, colors: changed && paletteId ? paletteColors(palettes[paletteId]) : undefined,
      seed: Math.floor(random() * 4294967296),
    }, locks) };
  });
}

export function family(base) {
  const basePattern = base.pattern;
  // Density also scales the artwork. Keep Micro at roughly 55% of the
  // main motif size even when density reaches the supported upper bound.
  const microDensity = Math.min(PATTERN_LIMITS.density[1], basePattern.density * 1.45);
  const microScale = basePattern.scale * 0.55 * microDensity / basePattern.density;
  return [
    { title: 'Hero', subtitle: 'Larger, open repeat', receipt: propose(base, { pattern: { scale: basePattern.scale * 1.35, density: basePattern.density * 0.65, spacing: basePattern.spacing + 14 } }) },
    { title: 'Secondary', subtitle: 'Balanced main repeat', receipt: clone(base) },
    { title: 'Micro', subtitle: 'Small, close-knit repeat', receipt: propose(base, { pattern: { scale: microScale, density: microDensity, spacing: Math.max(4, basePattern.spacing * 0.7) } }) },
  ];
}

// Match a nearby explicit negation while allowing common modifiers such as
// "without any blue" or "не слишком плотный". Other clauses stay independent.
const NEGATED_PREFIX = /(?:^|[\s,(])(?:no|not|without|avoid|exclude|omit|skip|remove|less|fewer|не|без|избегай(?:те)?|убери(?:те)?|исключи(?:те)?|меньше)(?:\s+(?:[\p{L}-]+\s+){1,2}(?:and|or|и|или)){0,3}(?:\s+(?:any|a|an|too|so|very|overly|quite|more|much|the|of|dark|light|bright|deep|pale|слишком|очень|больше|люб[а-яё]*|т[её]мн[а-яё]*|светл[а-яё]*)){0,4}\s+$/iu;

function mentions(text, regex) {
  const matches = [...text.matchAll(new RegExp(regex.source, 'giu'))];
  const negated = match => NEGATED_PREFIX.test(text.slice(Math.max(0, match.index - 120), match.index));
  return { positive: matches.some(match => !negated(match)), negative: matches.some(negated) };
}

export function describeColor(hex) {
  const [red, green, blue] = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16));
  const high = Math.max(red, green, blue);
  const low = Math.min(red, green, blue);
  const lightness = (high + low) / 2;
  const tone = lightness < 85 ? 'dark' : lightness > 185 ? 'light' : 'medium';
  if (high - low < 20) return lightness < 65 ? 'charcoal neutral' : lightness > 215 ? 'white neutral' : `${tone} neutral`;
  const hue = 60 * (high === red ? (green - blue) / (high - low)
    : high === green ? 2 + (blue - red) / (high - low) : 4 + (red - green) / (high - low));
  const hueName = ['red', 'gold', 'green', 'teal', 'blue', 'purple'][Math.round((hue + 360) % 360 / 60) % 6];
  return `${tone} ${hueName}`;
}

const visualSize = pattern => pattern.scale / pattern.density;

function matchesSizeIntent(pattern, base, sizeIntent) {
  const ratio = visualSize(pattern) / visualSize(base);
  if (sizeIntent === 'small') return ratio < 0.99;
  if (sizeIntent === 'large') return ratio > 1.01;
  if (sizeIntent === 'keep') return Math.abs(ratio - 1) <= 0.025;
  return true;
}

function medianRenderedSize(repeatCell, heroOnly) {
  const placements = repeatCell?.placements;
  if (!Array.isArray(placements) || !placements.length) return null;
  const sizes = [];
  for (const placement of placements) {
    const { width, height } = placement ?? {};
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    if (!heroOnly || placement.role === 'hero') sizes.push(Math.max(width, height));
  }
  if (!sizes.length) return null;
  sizes.sort((a, b) => a - b);
  const middle = Math.floor(sizes.length / 2);
  return sizes.length % 2 ? sizes[middle] : sizes[middle - 1] + (sizes[middle] - sizes[middle - 1]) / 2;
}

/** Enforce explicit motif-size intent against existing composed repeat cells. */
export function matchesRenderedSizeIntent(baseRepeatCell, candidateRepeatCell, intent) {
  if (intent == null) return true;
  const hasHero = cell => Array.isArray(cell?.placements) && cell.placements.some(placement => placement?.role === 'hero');
  const baseHasHero = hasHero(baseRepeatCell);
  const candidateHasHero = hasHero(candidateRepeatCell);
  // Hero and Sparks includes numerous small accents. Compare the primary
  // medallions when the direction asks to shrink a hero design, enlarge a
  // design into a hero, or compare two designs in that same template.
  const baseSize = medianRenderedSize(baseRepeatCell, baseHasHero && (candidateHasHero || intent === 'small'));
  const candidateSize = medianRenderedSize(candidateRepeatCell, candidateHasHero && (baseHasHero || intent === 'large'));
  if (baseSize === null || candidateSize === null) return false;
  const ratio = candidateSize / baseSize;
  if (!Number.isFinite(ratio)) return false;
  if (intent === 'large') return ratio > 1.02;
  if (intent === 'small') return ratio < 0.98;
  if (intent === 'keep') return ratio >= 0.95 && ratio <= 1.05;
  return false;
}

/** Proposals keep explicit size and spacing directions while offering useful visual alternatives. */
export function directionVariations(base, direction, locks = []) {
  const primary = direction.receipt;
  const p = primary.pattern;
  const alternatives = [{ title: 'Suggested direction', receipt: primary }];
  if (changedFields(base, primary).every(key => key === 'colors')) return alternatives;
  if (direction.spacingIntent !== 'keep') {
    const compact = direction.spacingIntent === 'dense';
    const density = locks.includes('density') || locks.includes('scale') ? p.density
      : round(clamp(p.density * (compact ? 1.12 : 0.85), ...PATTERN_LIMITS.density));
    const variation = propose(primary, { pattern: { density, scale: round(p.scale * density / p.density), spacing: p.spacing + (compact ? -6 : 12) } }, locks);
    alternatives.push({ title: compact ? 'A little more compact' : 'A little more open', receipt: variation });
  }
  if (direction.sizeIntent !== 'keep') {
    if (direction.sizeIntent !== 'large') alternatives.push({ title: 'Finer motifs', receipt: propose(primary, { pattern: { scale: p.scale * 0.8 } }, locks) });
    if (direction.sizeIntent !== 'small') alternatives.push({ title: 'Bolder motifs', receipt: propose(primary, { pattern: { scale: p.scale * 1.2 } }, locks) });
  }
  return alternatives.filter(({ receipt }) => matchesSizeIntent(receipt.pattern, base.pattern, direction.sizeIntent) &&
    (direction.spacingIntent !== 'dense' || (receipt.pattern.density >= base.pattern.density && receipt.pattern.spacing <= base.pattern.spacing)) &&
    (direction.spacingIntent !== 'open' || (receipt.pattern.density <= base.pattern.density && receipt.pattern.spacing >= base.pattern.spacing)));
}

/** Natural-language descriptions of the rendered design, relative to the current receipt. */
export function describeDirectionCandidate(receipt, base, artwork) {
  const p = receipt.pattern;
  const template = {
    grid: 'classic geometric repeat', hero_sparks: 'hero medallions and small sparks',
    flurry: 'drifting snowfall', ice_garden: 'botanical ice garden clusters', kaleidoscope: 'kaleidoscope geometric pairing',
  }[p.template ?? 'grid'];
  const relativeSize = visualSize(p) / visualSize(base.pattern);
  const size = relativeSize < 0.62 ? 'much smaller crystals' : relativeSize < 0.88 ? 'smaller crystals'
    : relativeSize > 1.45 ? 'much larger crystals' : relativeSize > 1.12 ? 'larger crystals' : 'same-size crystals';
  const pitch = 160 / p.density + p.spacing;
  const basePitch = 160 / base.pattern.density + base.pattern.spacing;
  const spacing = pitch > basePitch * 1.5 ? 'very wide airy gaps' : pitch > basePitch * 1.1 ? 'airy wide gaps'
    : pitch < basePitch * 0.7 ? 'very close repeats' : pitch < basePitch * 0.9 ? 'compact close repeats' : 'moderate spacing';
  const background = describeColor(receipt.colors.background);
  const inks = [...new Set(receipt.colors.figures.map(describeColor))].slice(0, 3).join(', ');
  const regular = p.placement_jitter === 0 && p.rotation_jitter_deg === 0 && (p.scale_jitter ?? 0) === 0;
  const structured = ['ice_garden', 'kaleidoscope'].includes(p.template);
  const variation = regular ? (structured ? 'fixed template angles' : 'regular aligned')
    : p.rotation_jitter_deg === 0 ? 'varied placement, no random rotation' : 'varied placement and rotation';
  const layout = p.layout === 'halfdrop' ? 'staggered half-drop' : p.layout;
  const fields = [template, `${background} background; ${inks} ink`, `${layout} ${p.distribution ?? 'classic'} layout`, size, spacing, variation, artwork];
  // Keep the text bounded without cutting a word or silently dropping the main visual traits.
  while (fields.join('; ').length > 200 && fields.length > 6) fields.pop();
  return fields.join('; ').slice(0, 200);
}

/** A bounded local rules engine. It proposes changes and never applies them. */
export function analyzeDirection(base, prompt, palettes, locks = [], { librarySelection = false, libraryShapeExclusion = false } = {}) {
  let text = prompt.trim().toLowerCase();
  const change = { pattern: {} };
  const reasons = [];
  let recognized = false;
  let recognizedExclusion = librarySelection && libraryShapeExclusion;
  let advice = null;
  let colorRequested = false;
  const result = (direction = null, guidance = null) => ({ direction, recognized, guidance, advice, ...(colorRequested ? { colorRequested } : {}) });
  const match = (regex, clause = text) => {
    const result = mentions(clause, regex);
    if (result.positive || result.negative) recognized = true;
    if (result.negative) recognizedExclusion = true;
    return result;
  };
  // A request to keep the selection is already satisfied by a refinement.
  // Remove only this clause so other exclusions still receive normal handling.
  const motifSelection = String.raw`(?:motif selection|selected motifs|current motifs|existing motifs)`;
  const preserveMotifs = new RegExp(String.raw`\b(?:(?:do not|don't|don’t) change (?:the )?${motifSelection}|(?:keep|leave) (?:the )?${motifSelection} unchanged|(?:preserve|retain|maintain) (?:the )?${motifSelection})\b`, 'gu');
  text = text.replace(preserveMotifs, () => { recognized = true; return ' '; });
  // Recognize these qualitative layout exclusions without consuming unrelated
  // exclusions elsewhere in the brief.
  const stripeExclusion = /\b(?:no|not|without|avoid|exclude|omit|skip|remove)\s+(?:(?:any|the|too|many|busy|distracting|obvious|repeating|repetitive|regular|rigid|strong|heavy|dominant|visible|uniform|harsh)\s+){0,4}(?:stripes?|striped (?:bands?|rows?)|bands?|(?:rigid|regular|repetitive|repeating|uniform) rows?)\b(?:\s+(?:and|or)\s+(?:visual )?clutter\b)?/gi;
  const clutterExclusion = /\b(?:no|without|avoid|exclude|omit|skip|remove)\s+(?:(?:any|the|visual|distracting)\s+){0,3}clutter\b/gi;
  const busyExclusion = /\b(?:not (?:too|overly|very) busy|avoid (?:an? )?(?:too|overly) busy (?:look|pattern|design|arrangement))\b/gi;
  const avoidStripes = !!text.match(stripeExclusion);
  const avoidClutter = !!text.match(clutterExclusion);
  const avoidBusy = !!text.match(busyExclusion);
  if (avoidStripes || avoidClutter || avoidBusy) {
    recognized = true;
    // Keep a shared negation in "no stripes and jitter" or "no stripes or
    // gradients" so the remaining noun receives the same exclusion.
    const sharedNegation = /(\s+or\s+(?!no\b|not\b|without\b|avoid\b)|\s+and\s+(?=(?:jitter|randomness|random rotation|random placement)\b))?/;
    for (const exclusion of [stripeExclusion, clutterExclusion, busyExclusion]) {
      const clause = new RegExp(exclusion.source + sharedNegation.source, 'gi');
      text = text.replace(clause, (_, conjunction) => conjunction ? 'no ' : ' ');
    }
  }
  const cleanStylePattern = /\b(?:(?:clean|crisp) vector|(?:clean|smooth|crisp) (?:vector )?(?:motif )?(?:line style|linework|lines?|outlines?|contours?)|(?:outlines?|contours?|linework|lines?) (?:clean|smooth|crisp))\b/;
  const historicalStylePattern = /\b(?:historical ink|original (?:ink|linework|outlines?|contours?)|historical linework)\b/;
  const cleanStyle = match(cleanStylePattern);
  const historicalStyle = match(historicalStylePattern);
  if (cleanStyle.positive || cleanStyle.negative || historicalStyle.positive || historicalStyle.negative) {
    if (!librarySelection) advice = 'Line style is set in Motifs. Choose Clean vector or Historical ink there. These suggestions keep your current artwork and motif selection.';
    // An artwork line-style request must not be interpreted as layout regularity or ink color.
    for (const pattern of [cleanStylePattern, historicalStylePattern]) text = text.replace(new RegExp(pattern.source, 'giu'), ' ');
  }
  if ((!librarySelection && /\b(?:replace|swap|substitute) (?:the |current |existing )?(?:snowflakes?|crystals?|motifs?|artwork) (?:with|for)\b/.test(text)) || /\b(?:photorealistic|photo-realistic|photographic image)\b/.test(text)) {
    recognized = true;
    return result(null, 'Pattern Studio arranges restored historical snow-crystal drawings. Choose existing motifs in Motifs, or describe a palette and repeat arrangement.');
  }
  const shapeExclusion = mentions(text, /\b(?:triangles?|stars?|starbursts?|rings?|flowers?|petals?|ferns?|branches?|spokes?|(?:triangular|hexagonal|square|geometric|branching|floral|pointed|circular|ornamental) (?:motifs?|crystals?|flakes?|shapes?))\b/);
  if (shapeExclusion.negative) {
    recognized = true;
    if (!librarySelection) return result(null, 'Motif-shape exclusions require manual selection. Use Motifs to remove unwanted shapes before generating art direction.');
    recognizedExclusion = true;
  }
  const colorRules = [
    [/голуб|лазур|\b(?:light|pale|ice|sky) blue\b/, 'jp_winter_moon_ice'],
    [/\b(?:blue|navy|indigo) (?:background|ground)\b|син[а-яё]*\s+фон|фон[а-яё]*\s+син[а-яё]*/, 'jp_samurai_iron_blue'],
    [/\b(?:warm gold|gold(?:en)? accents?)\b/, 'jp_emperor_brown_gold'],
    [/\b(?:night|dark|midnight)\b|ночн|т[её]мн/, 'jp_samurai_indigo_night'],
    [/\b(?:dark tones|dark palette)\b/, 'jp_samurai_cypress_olive'],
    [/\b(?:indigo|navy|blue)\b|индиго|син(?:ий|яя|ее|ие|его|ей|ем|юю|им|их|ими|яя)/, 'edo_classic_indigo'],
    [/\b(?:teal|mist|sea|coastal)\b|бирюз|морск|туман/, 'edo_harbor_mist'],
    [/\b(?:green|sage|evergreen)\b|зел[её]н|хвойн/, 'winter_frosted_pine'],
    [/\b(?:earth|earthy|ochre|tea|gold|golden)\b|золот|охр|землист|чай/, 'edo_tea_house'],
    [/\b(?:plum|red|ume|blossom)\b|сливов|красн|бордов/, 'edo_ume'],
    [/\b(?:mono|monochrome|black|sumi|ink)\b|монохром|ч[её]рн|туш[ьи]|чернил/, 'monochrome_edo'],
    [/\b(?:pink|pop|bright|playful)\b|розов|ярк|игрив/, 'modern_pop'],
  ].map(([regex, id]) => ({ id, ...match(regex) }));
  const excludedPalettes = new Set(colorRules.filter(rule => rule.negative).map(rule => rule.id));
  const excludedHues = [
    ['blue', /\b(?:blue|navy|indigo)\b|син[а-яё]*|индиго/], ['red', /\b(?:red|pink)\b|красн|розов/],
    ['teal', /\bteal\b|бирюз/], ['green', /\bgreen\b|зел[её]н/], ['gold', /\b(?:gold|golden|yellow)\b|золот/],
    ['purple', /\b(?:purple|violet|plum)\b|фиолет|сливов/],
  ].filter(([, regex]) => mentions(text, regex).negative).map(([hue]) => hue);
  if (excludedHues.includes('blue') && !mentions(text, /\bteal\b|бирюз/).positive) excludedHues.push('teal');
  const allowedColors = colors => ![colors.background, ...colors.figures].some(hex => excludedHues.some(hue => describeColor(hex).endsWith(` ${hue}`)));
  const whiteInk = mentions(text, /\b(?:snow[- ]white|white|snowy)(?: (?:branching|fernlike|floral|ice|snow|delicate|large|small))? (?:crystals?|snowflakes?|flakes?|motifs?|ink|linework|outlines?)\b/);
  const darkBlue = mentions(text, /\b(?:dark|deep|midnight)(?: (?:dark|deep|midnight))? (?:blue|navy(?: blue)?|indigo)\b|\bnavy (?:background|ground)\b/);
  const snowy = palettes.winter_blizzard_night;
  const snowyNight = whiteInk.positive && !whiteInk.negative && darkBlue.positive && !darkBlue.negative && snowy && allowedColors(paletteColors(snowy));
  const color = snowyNight ? { id: 'winter_blizzard_night' } : colorRules.find(rule => rule.positive && !excludedPalettes.has(rule.id) && palettes[rule.id] && allowedColors(paletteColors(palettes[rule.id])));
  // Explicit background/ink instructions take precedence over a mood palette.
  // A refinement preserves the unmentioned colors; a new composition can
  // choose a contrasting ink when only the ground was specified.
  const directColors = requestedColors(text, base.colors, { preserveUnspecified: !librarySelection });
  colorRequested = !!directColors;
  if (colorRequested) recognized = true;
  if (directColors && !allowedColors(directColors)) return result(null, 'The requested colors conflict with a color exclusion. Choose compatible background and motif colors.');
  const nextColors = directColors || (color && paletteColors(palettes[color.id]));
  // Without an affirmative replacement, a color exclusion cannot safely be
  // resolved by a limited palette library. Avoid presenting unrelated picks.
  const existingColorsAllowed = excludedHues.length > 0 && allowedColors(base.colors);
  if ((excludedPalettes.size || excludedHues.length) && ((!nextColors && !existingColorsAllowed) || (locks.includes('colors') && !existingColorsAllowed))) {
    return result(null, 'Choose a specific alternative palette to satisfy the color exclusion.');
  }
  if (nextColors) {
    change.colors = nextColors;
    if (directColors) {
      reasons.push('requested colors');
      if (locks.includes('colors') && JSON.stringify(nextColors) !== JSON.stringify(base.colors)) {
        advice = [advice, 'Unlock Colors to change the requested background or motif colors.'].filter(Boolean).join(' ');
      }
    } else reasons.push(palettes[color.id].label);
  }
  const p = base.pattern;
  const dense = match(/\b(?:dense|denser|densely(?: packed)?|tight|tightly packed|compact|close-knit|closely packed|packed closely|packed|komon|crowded|crowding|more density|(?:less|narrower|smaller|shorter) (?:spacing|gaps|space)|reduce (?:the )?(?:spacing|gaps)|closer (?:together|repeats|spacing))\b|плотн|тесн|компакт/);
  const open = match(/\b(?:breath\w*|air(?:y|ier)?|open|spacious|sparse)\b|воздух|простор|свободн|разреж|\b(?:more|generous|ample|wide|wider|larger) (?:spacing|space|gaps)\b|реже/);
  const calm = match(/\b(?:quiet|calm)\b|спокойн/);
  const sameSpacing = /\b(?:(?:keep|preserve|retain|maintain) (?:the )?(?:same )?(?:spacing|density|gaps)|(?:spacing|density|gaps) unchanged|same spacing)\b/.test(text);
  const wantsDense = dense.positive || open.negative;
  const wantsOpen = open.positive || dense.negative || ((calm.positive || avoidBusy) && !wantsDense);
  let spacingIntent = null;
  if (sameSpacing) { recognized = true; spacingIntent = 'keep'; }
  else if (wantsOpen && wantsDense) return result(null, 'Choose whether the repeats should be closer together or have wider gaps.');
  else if (wantsOpen) {
    Object.assign(change.pattern, { density: p.density * 0.72, spacing: p.spacing + 18, placement_jitter: 0, rotation_jitter_deg: 0 });
    spacingIntent = 'open';
    reasons.push('more open spacing');
  } else if (wantsDense) {
    Object.assign(change.pattern, { density: p.density * 1.35, spacing: Math.max(0, p.spacing - 10) });
    spacingIntent = 'dense';
    reasons.push('closer repeats');
  }
  // Hero and Sparks already scales its accents separately from primary motifs.
  // A size adjective explicitly describing a spark must not shrink the hero.
  const heroTemplatePattern = /hero and sparks|hero.{0,8}sparks|\b(?:sparks|centerpiece|centrepiece)\b|hero motif|главн[а-яё]*\s+мотив|искр[а-яё]*|герой.{0,8}акцент/;
  const accentSizes = [
    /\b(?:small|smaller|tiny|micro|finer)\b(?=\s+(?:(?:decorative|scattered|secondary|supporting|background|surrounding|occasional|delicate)\s+){0,3}(?:accents?|sparks?|glints?|fillers?)\b)/gi,
    /\b(?:small|smaller|tiny|micro|finer)\b(?=\s+(?:secondary|supporting|companion|accent|filler|background)\s+(?:[a-z-]+\s+){0,2}(?:motifs?|crystals?|snowflakes?|flakes?|shapes?|stars?|flowers?|rings?|accents?|sparks?)\b)/gi,
    /\b(?:small|smaller|tiny|micro|finer)\b(?=\s+(?:[a-z-]+\s+){0,2}(?:motifs?|crystals?|snowflakes?|flakes?|shapes?|stars?|flowers?|rings?)\s+(?:as (?:the )?(?:accents?|sparks?|fillers?)|around (?:it|them|the (?:main|central|hero) motifs?))\b)/gi,
  ];
  const primaryRole = /\b(?:main|central|hero) (?:motifs?|crystals?|snowflakes?|flakes?|medallions?)\b|\b(?:centerpiece|centrepiece)\b/;
  const dualScaleHero = accentSizes.some(pattern => text.match(pattern)) &&
    (mentions(text, heroTemplatePattern).positive || mentions(text, primaryRole).positive);
  // When choosing fresh motifs, separately sized known families can also
  // define the Hero and Sparks roles. Require an unambiguous single hero
  // family; a generic "large and small motifs" remains a size conflict.
  const familyTerms = [
    ['floral', 'flowers?|floral|petals?|blossoms?|rosettes?'],
    ['star', 'stars?|starbursts?|pointed'],
    ['rings', 'rings?|ringed|circles?|circular'],
    ['branching', 'branches?|branched|branching|ferns?|fernlike'],
    ['geometric', 'geometric|hexagons?|hexagonal|triangles?|triangular|squares?'],
    ['spokes', 'spokes?|radial'],
    ['ornamental', 'ornamental|ornaments?|filigree'],
    ['outline', 'outlines?|hollow'],
  ];
  const sizeQualifiers = String.raw`\s+(?:(?!(?:and|or|with|but|plus|alongside|large|larger|big|bigger|small|smaller|tiny|micro|finer)\b)[a-z0-9-]+\s+){0,3}`;
  const familyToSize = (adjectives, family) => new RegExp(String.raw`\b(?:${adjectives})${sizeQualifiers}(?:${family})\b`, 'gi');
  const largeFamilies = librarySelection ? familyTerms.filter(([, words]) => mentions(text, familyToSize('large|larger|big|bigger|huge|giant|oversized', words)).positive) : [];
  const smallFamilies = librarySelection ? familyTerms.filter(([, words]) => mentions(text, familyToSize('small|smaller|tiny|micro|finer', words)).positive) : [];
  const familyHero = largeFamilies.length === 1 && smallFamilies.length > 0 && !smallFamilies.some(([id]) => id === largeFamilies[0][0]);
  let mainSizeText = dualScaleHero ? accentSizes.reduce((clause, pattern) => clause.replace(pattern, ' '), text) : text;
  if (familyHero) {
    for (const [, words] of smallFamilies) {
      mainSizeText = mainSizeText.replace(familyToSize('small|smaller|tiny|micro|finer', words), phrase => phrase.replace(/^\S+/, ''));
    }
  }
  const large = match(/\b(?:large|larger|bigger|big|huge|enormous|giant|oversized)(?!\s+(?:gaps?|spacing|space|accents?|sparks?)\b)\b|\bscale up\b|крупн|больш(?:ой|ие|их)\s+мотив|увелич(?:ь|ите|ить)\s+(?:размер|мотив)/);
  const bold = match(/\b(?:bold|hero)\b/);
  const small = match(/\b(?:small|smaller|tiny|micro|finer)(?!\s+(?:decorative\s+)?(?:accents?|sparks?|gaps?|spacing|space)\b)\b|\bscale down\b|мелк|маленьк|меньше\s+мотивы|уменьш(?:и|ите|ить)\s+(?:размер|мотив)/, mainSizeText);
  const sameSize = /\b(?:(?:keep|preserve|retain|maintain) (?:the )?(?:motif |crystal |flake )?sizes?|same (?:motif |crystal |flake )?size|without (?:making|changing) (?:the )?(?:motifs?|crystals?|flakes?|sizes?)|(?:motif |crystal |flake )?sizes? unchanged)\b/i.test(text);
  if (sameSize) recognized = true;
  if (sameSize) recognizedExclusion = true;
  if (!sameSize && large.positive && small.positive) return result(null, 'Choose whether the main motifs should be smaller or larger.');
  const sizeIntent = sameSize ? 'keep' : small.positive || large.negative ? 'small' : large.positive || small.negative || bold.positive ? 'large' : null;
  if (sizeIntent) {
    if (sizeIntent === 'keep' && locks.includes('scale')) delete change.pattern.density;
    const density = locks.includes('density') ? p.density : round(clamp(change.pattern.density ?? p.density, ...PATTERN_LIMITS.density));
    const greatlyLarger = mentions(text, /\b(?:huge|enormous|giant|oversized|much (?:larger|bigger)|very (?:large|big))\b/).positive;
    const greatlySmaller = mentions(mainSizeText, /\b(?:tiny|micro|much smaller|very small)\b/).positive;
    const factor = { keep: 1, large: greatlyLarger ? 1.6 : 1.28, small: greatlySmaller ? .55 : 0.7 }[sizeIntent];
    change.pattern.scale = p.scale * density / p.density * factor;
    reasons.push({ keep: 'same motif size', large: 'larger motifs', small: 'smaller motifs' }[sizeIntent]);
  }
  const layouts = [
    [/half.?drop|stagger|полу.?сдвиг|смещ[её]нн/, 'halfdrop'],
    [/\b(?:hex|hexagonal|honeycomb)\b|соты|шестиуголь|гексагон/, 'hex'],
    [/diagon|диагон/, 'diagonal'],
    [/\b(?:square|grid)\b|квадрат|сетк/, 'square'],
  ].map(([regex, value]) => ({ value, ...match(regex) }));
  const layout = layouts.find(rule => rule.positive && !rule.negative)?.value;
  if (layouts.some(rule => rule.negative) && !layout) {
    return result(null, 'Choose an alternative repeat layout.');
  }
  if (layout) { change.pattern.layout = layout; reasons.push(`${layout} layout`); }
  const organic = match(/hand.?made|hand.?print|\b(?:organic|(?<!rotation )jitter|imperfect|gently varied|slightly varied|lightly varied|gentle variation|slight variation|subtle variation)\b|органич|рукотворн|ручн.{0,8}печат|джиттер|неидеальн/);
  const irregular = match(/\b(?:irregular(?:ly)?|chaotic|wildly varied|high variation|more varied|strong variation)\b/);
  const regular = match(/\b(?:regular|precise|formal)\b|\bclean (?:placement|repeat|grid|layout|arrangement)\b|регуляр|ровн|строг|чист[а-яё]*\s+(?:повтор|расклад|располож|сетк)|упорядоч/);
  const noRandomness = /\b(?:do not increase|don't increase|no|avoid|without) (?:any )?randomness\b/.test(text);
  if (noRandomness) { recognized = true; recognizedExclusion = true; }
  if (irregular.positive && (regular.positive || noRandomness)) return result(null, 'Choose regular placement or irregular variation.');
  if (organic.negative || irregular.negative || regular.positive || noRandomness) {
    Object.assign(change.pattern, { placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0 }); reasons.push('regular placement');
  } else if (irregular.positive) {
    Object.assign(change.pattern, { placement_jitter: .42, rotation_jitter_deg: 25, scale_jitter: .22 }); reasons.push('irregular variation');
  } else if (organic.positive || regular.negative || avoidStripes) {
    Object.assign(change.pattern, { placement_jitter: 0.16, rotation_jitter_deg: 5, scale_jitter: 0.10 }); reasons.push('subtle variation');
  }
  const randomRotation = match(/\b(?:random rotation|rotation jitter|random (?:motif )?angles?|rotate (?:the )?(?:motifs|crystals|flakes))\b/);
  const fixedRotation = /\b(?:no rotation|without rotation|rotate nothing|keep (?:the )?(?:motifs?|crystals?) aligned)\b/.test(text);
  const noRotation = randomRotation.negative || fixedRotation;
  const noRandomPlacement = match(/\brandom (?:placement|positions?)\b/).negative;
  if (noRotation) {
    recognized = true;
    recognizedExclusion = true;
    change.pattern.rotation_jitter_deg = 0;
    if (fixedRotation) change.pattern.orientation_deg = 0;
    reasons.push('aligned motif rotation');
  } else if (randomRotation.positive && !regular.positive && !organic.negative && !irregular.negative && !noRandomness && !irregular.positive) {
    change.pattern.rotation_jitter_deg = 5;
    reasons.push('gentle rotation variation');
  }
  if (noRandomPlacement) {
    change.pattern.placement_jitter = 0;
    reasons.push('regular positioning');
  }
  const templates = [
    [heroTemplatePattern, 'hero_sparks'],
    [/\b(?:flurry|snowfall)\b|drifting snow|снегопад|метел|вьюг|снежн[а-яё]*\s+(?:вихр|россып)|падающ[а-яё]*\s+снежин/, 'flurry'],
    [/ice garden|winter garden|\bclusters?\b|botanical garden|ледян[а-яё]*\s+сад|зимн[а-яё]*\s+сад|кластер|ботанич/, 'ice_garden'],
    [/kaleidoscope|paired motifs|geometric pair|калейдоскоп|парн[а-яё]*\s+мотив|геометрич[а-яё]*\s+пар/, 'kaleidoscope'],
    [/regular grid|ordinary grid|regular repeat|square repeat|регулярн[а-яё]*\s+сетк|обычн[а-яё]*\s+сетк|классическ[а-яё]*\s+повтор/, 'grid'],
  ].map(([regex, value]) => ({ value, ...match(regex) }));
  const explicitTemplate = templates.find(rule => rule.positive && !rule.negative)?.value;
  if (familyHero && explicitTemplate && explicitTemplate !== 'hero_sparks') {
    return result(null, 'Choose Hero and Sparks to arrange separate large and small motif families.');
  }
  const template = explicitTemplate ?? (dualScaleHero || familyHero ? 'hero_sparks' : null);
  if (templates.some(rule => rule.negative) && !template) {
    return result(null, 'Choose an alternative pattern template.');
  }
  if (template) { change.pattern.template = template; reasons.push(template.replaceAll('_', ' ') + ' template'); }
  const stripes = match(/\b(?:stripes?|striped|banded)\b|classic repeat|полос|ленточ/);
  const mixed = match(/\b(?:mix|mixed|mixing|scattered|shuffle|random(?!\s+(?:rotation|(?:motif )?angles?)))\b|смеш|перемеш|разброс|случайн/);
  const alternating = match(/interleav|alternat|checker|черед|шахмат/);
  if (stripes.negative || avoidStripes || mixed.positive) {
    change.pattern.distribution = 'balanced'; reasons.push('balanced motif and color mix');
  } else if (alternating.positive) {
    change.pattern.distribution = 'interleaved'; reasons.push('interleaved repeats');
  } else if (stripes.positive) {
    change.pattern.distribution = 'legacy'; reasons.push('classic repeat order');
  }
  if (!recognizedExclusion && /\b(?:no|not|without|avoid|exclude|omit|skip|remove)\b|(?:^|[\s,(])(?:не|без|избегай(?:те)?|убери(?:те)?|исключи(?:те)?)(?=\s)/iu.test(text)) {
    recognized = true;
    return result(null, 'This exclusion is not supported directly. Specify a desired palette, layout or template.');
  }
  const receipt = propose(base, change, locks);
  if (avoidStripes && receipt.pattern.distribution !== 'balanced') {
    return result(null, 'Unlock motif mix to avoid repetitive stripes.');
  }
  if (familyHero && receipt.pattern.template !== 'hero_sparks') {
    return result(null, 'Unlock the template to arrange separately sized motif families in Hero and Sparks.');
  }
  if (fixedRotation && (['ice_garden', 'kaleidoscope'].includes(receipt.pattern.template) || receipt.pattern.orientation_deg !== 0)) {
    return result(null, 'This arrangement uses fixed angles. Choose a classic or Flurry repeat and unlock motif angle for fully aligned motifs.');
  }
  const forceRegular = organic.negative || irregular.negative || regular.positive || noRandomness;
  if (((noRotation || forceRegular) && receipt.pattern.rotation_jitter_deg !== 0) ||
      ((noRandomPlacement || forceRegular) && receipt.pattern.placement_jitter !== 0) ||
      (forceRegular && (receipt.pattern.scale_jitter ?? 0) !== 0)) {
    return result(null, 'Unlock the variation controls to satisfy the requested regular placement or rotation.');
  }
  if (irregular.positive && receipt.pattern.placement_jitter === 0 && receipt.pattern.rotation_jitter_deg === 0 && (receipt.pattern.scale_jitter ?? 0) === 0) {
    return result(null, 'Unlock the variation controls to allow irregular placement or motif variation.');
  }
  if (!matchesSizeIntent(receipt.pattern, p, sizeIntent)) {
    return result(null, 'The current locks or size limits prevent the requested motif size. Adjust the scale or density locks.');
  }
  if ((open.positive || dense.positive || open.negative || dense.negative) && (spacingIntent === 'open' || spacingIntent === 'dense') &&
      receipt.pattern.density === p.density && receipt.pattern.spacing === p.spacing) {
    advice = [advice, 'Density and spacing are unchanged because the current locks or limits prevent the requested spacing.'].filter(Boolean).join(' ');
  }
  const direction = JSON.stringify(receipt) === JSON.stringify(base) ? null : {
    title: 'Art direction', subtitle: reasons.join(' · '), receipt, sizeIntent,
    spacingIntent,
    ...(familyHero ? { heroFamily: largeFamilies[0][0], sparkFamilies: smallFamilies.map(([id]) => id) } : {}),
  };
  return result(direction);
}

export function direct(base, prompt, palettes, locks = []) {
  return analyzeDirection(base, prompt, palettes, locks).direction;
}

export function changedFields(before, after) {
  const fields = [];
  for (const key of ['motifs', 'canvas', 'colors', 'seed']) if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) fields.push(key);
  for (const key of new Set([...Object.keys(before.pattern), ...Object.keys(after.pattern)])) if (before.pattern[key] !== after.pattern[key]) fields.push(key);
  return fields;
}

export function encodeRemix(receipt) {
  const bytes = new TextEncoder().encode(JSON.stringify(receipt));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeRemix(input) {
  const value = input.trim();
  if (value.length > 24000) throw new Error('Recipe exceeds the import limit.');
  if (value.startsWith('{')) return JSON.parse(value);
  const match = /(?:^|#)recipe=([A-Za-z0-9_-]+)$/.exec(value);
  if (!match) throw new Error('Paste a recipe JSON or a Pattern Studio remix link.');
  const bytes = Uint8Array.from(atob(match[1].replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
