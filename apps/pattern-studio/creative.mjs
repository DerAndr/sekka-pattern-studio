import { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, validateReceipt as validateComposerReceipt } from '../../packages/pattern-composer/index.js';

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
const NEGATED_PREFIX = /(?:^|[\s,(])(?:no|not|without|avoid|exclude|omit|skip|remove|less|fewer|не|без|избегай(?:те)?|убери(?:те)?|исключи(?:те)?|меньше)(?:\s+(?:[\p{L}-]+\s+){1,2}(?:and|or|и|или)){0,3}(?:\s+(?:any|a|an|too|very|more|much|the|of|dark|light|bright|deep|pale|слишком|очень|больше|люб[а-яё]*|т[её]мн[а-яё]*|светл[а-яё]*)){0,4}\s+$/iu;

function mentions(text, regex) {
  const matches = [...text.matchAll(new RegExp(regex.source, 'giu'))];
  const negated = match => NEGATED_PREFIX.test(text.slice(Math.max(0, match.index - 120), match.index));
  return { positive: matches.some(match => !negated(match)), negative: matches.some(negated) };
}

/** A bounded local rules engine. It proposes changes and never applies them. */
export function analyzeDirection(base, prompt, palettes, locks = []) {
  const text = prompt.trim().toLowerCase();
  const change = { pattern: {} };
  const reasons = [];
  let recognized = false;
  let recognizedExclusion = false;
  const match = regex => {
    const result = mentions(text, regex);
    if (result.positive || result.negative) recognized = true;
    if (result.negative) recognizedExclusion = true;
    return result;
  };
  const colorRules = [
    [/голуб|лазур|\b(?:light|pale|ice|sky) blue\b/, 'jp_winter_moon_ice'],
    [/\b(?:blue|navy|indigo) (?:background|ground)\b|син[а-яё]*\s+фон|фон[а-яё]*\s+син[а-яё]*/, 'jp_samurai_iron_blue'],
    [/\b(?:warm gold|gold(?:en)? accents?)\b/, 'jp_emperor_brown_gold'],
    [/\b(?:night|dark|midnight)\b|ночн|т[её]мн/, 'jp_samurai_indigo_night'],
    [/\b(?:indigo|navy|blue)\b|индиго|син(?:ий|яя|ее|ие|его|ей|ем|юю|им|их|ими|яя)/, 'edo_classic_indigo'],
    [/\b(?:teal|mist|sea|coastal)\b|бирюз|морск|туман/, 'edo_harbor_mist'],
    [/\bgreen\b|зел[её]н|хвойн/, 'winter_frosted_pine'],
    [/\b(?:earth|earthy|ochre|tea|gold|golden)\b|золот|охр|землист|чай/, 'edo_tea_house'],
    [/\b(?:plum|red|ume|blossom)\b|сливов|красн|бордов/, 'edo_ume'],
    [/\b(?:mono|monochrome|black|sumi|ink)\b|монохром|ч[её]рн|туш[ьи]|чернил/, 'monochrome_edo'],
    [/\b(?:pink|pop|bright|playful)\b|розов|ярк|игрив/, 'modern_pop'],
  ].map(([regex, id]) => ({ id, ...match(regex) }));
  const excludedPalettes = new Set(colorRules.filter(rule => rule.negative).map(rule => rule.id));
  const color = colorRules.find(rule => rule.positive && !excludedPalettes.has(rule.id) && palettes[rule.id]);
  // Without an affirmative replacement, a color exclusion cannot safely be
  // resolved by a limited palette library. Avoid presenting unrelated picks.
  if (excludedPalettes.size && !color) {
    return { direction: null, recognized, guidance: 'Choose a specific alternative palette to satisfy the color exclusion.' };
  }
  if (color) { change.colors = paletteColors(palettes[color.id]); reasons.push(palettes[color.id].label); }
  const p = base.pattern;
  const dense = match(/\b(?:dense|denser|tight|compact|close-knit|komon|textiles?)\b|плотн|тесн|компакт/);
  const open = match(/\b(?:breath\w*|air(?:y|ier)?|open|spacious|sparse|quiet|calm)\b|воздух|простор|свободн|разреж|спокойн|\b(?:more|generous|ample|wide) spacing\b|реже/);
  if (open.positive || dense.negative) {
    Object.assign(change.pattern, { density: p.density * 0.72, spacing: p.spacing + 18, placement_jitter: 0, rotation_jitter_deg: 0 });
    reasons.push('more open spacing');
  } else if (dense.positive || open.negative) {
    Object.assign(change.pattern, { density: p.density * 1.35, spacing: Math.max(0, p.spacing - 10) });
    reasons.push('closer repeats');
  }
  const large = match(/\b(?:larger|bold|hero|big|scale up)\b|крупн|больш(?:ой|ие|их)\s+мотив|увелич(?:ь|ите|ить)\s+(?:размер|мотив)/);
  const small = match(/\b(?:small|smaller|tiny|micro|finer|scale down)\b|мелк|маленьк|меньше\s+мотивы|уменьш(?:и|ите|ить)\s+(?:размер|мотив)/);
  if (large.positive || small.negative) { change.pattern.scale = p.scale * 1.28; reasons.push('larger motifs'); }
  else if (small.positive || large.negative) { change.pattern.scale = p.scale * 0.7; reasons.push('smaller motifs'); }
  const layouts = [
    [/half.?drop|stagger|полу.?сдвиг|смещ[её]нн/, 'halfdrop'],
    [/\b(?:hex|hexagonal|honeycomb)\b|соты|шестиуголь|гексагон/, 'hex'],
    [/diagon|диагон/, 'diagonal'],
    [/\b(?:square|grid)\b|квадрат|сетк/, 'square'],
  ].map(([regex, value]) => ({ value, ...match(regex) }));
  const layout = layouts.find(rule => rule.positive && !rule.negative)?.value;
  if (layouts.some(rule => rule.negative) && !layout) {
    return { direction: null, recognized, guidance: 'Choose an alternative repeat layout.' };
  }
  if (layout) { change.pattern.layout = layout; reasons.push(`${layout} layout`); }
  const organic = match(/hand.?made|hand.?print|\b(?:organic|jitter|imperfect|gently varied|gentle variation|subtle variation)\b|органич|рукотворн|ручн.{0,8}печат|джиттер|неидеальн/);
  const regular = match(/\b(?:regular|precise|clean|formal)\b|регуляр|ровн|строг|чист|упорядоч/);
  if (organic.negative || regular.positive) {
    Object.assign(change.pattern, { placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0 }); reasons.push('regular placement');
  } else if (organic.positive || regular.negative) {
    Object.assign(change.pattern, { placement_jitter: 0.16, rotation_jitter_deg: 5, scale_jitter: 0.10 }); reasons.push('subtle variation');
  }
  const templates = [
    [/hero and sparks|hero.{0,8}sparks|\bsparks\b|hero motif|главн[а-яё]*\s+мотив|искр[а-яё]*|герой.{0,8}акцент/, 'hero_sparks'],
    [/\b(?:flurry|snowfall)\b|drifting snow|снегопад|метел|вьюг|снежн[а-яё]*\s+(?:вихр|россып)|падающ[а-яё]*\s+снежин/, 'flurry'],
    [/ice garden|\bclusters?\b|botanical garden|ледян[а-яё]*\s+сад|зимн[а-яё]*\s+сад|кластер|ботанич/, 'ice_garden'],
    [/kaleidoscope|paired motifs|geometric pair|калейдоскоп|парн[а-яё]*\s+мотив|геометрич[а-яё]*\s+пар/, 'kaleidoscope'],
    [/regular grid|ordinary grid|regular repeat|square repeat|регулярн[а-яё]*\s+сетк|обычн[а-яё]*\s+сетк|классическ[а-яё]*\s+повтор/, 'grid'],
  ].map(([regex, value]) => ({ value, ...match(regex) }));
  const template = templates.find(rule => rule.positive && !rule.negative)?.value;
  if (templates.some(rule => rule.negative) && !template) {
    return { direction: null, recognized, guidance: 'Choose an alternative pattern template.' };
  }
  if (template) { change.pattern.template = template; reasons.push(template.replaceAll('_', ' ') + ' template'); }
  const stripes = match(/\b(?:stripes?|striped|banded)\b|classic repeat|полос|ленточ/);
  const mixed = match(/\b(?:mix|mixed|mixing|scattered|shuffle|random)\b|смеш|перемеш|разброс|случайн/);
  const alternating = match(/interleav|alternat|checker|черед|шахмат/);
  if (stripes.negative || mixed.positive) {
    change.pattern.distribution = 'balanced'; reasons.push('balanced motif and color mix');
  } else if (alternating.positive) {
    change.pattern.distribution = 'interleaved'; reasons.push('interleaved repeats');
  } else if (stripes.positive) {
    change.pattern.distribution = 'legacy'; reasons.push('classic repeat order');
  }
  if (!recognizedExclusion && /\b(?:no|not|without|avoid|exclude|omit|skip|remove)\b|(?:^|[\s,(])(?:не|без|избегай(?:те)?|убери(?:те)?|исключи(?:те)?)(?=\s)/iu.test(text)) {
    return { direction: null, recognized: true, guidance: 'This exclusion is not supported directly. Specify a desired palette, layout or template.' };
  }
  const receipt = propose(base, change, locks);
  const direction = JSON.stringify(receipt) === JSON.stringify(base) ? null : { title: 'Art direction', subtitle: reasons.join(' · '), receipt };
  return { direction, recognized, guidance: null };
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
