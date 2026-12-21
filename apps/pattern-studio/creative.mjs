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

/** A transparent local rules engine. It proposes changes and never applies them. */
export function direct(base, prompt, palettes, locks = []) {
  const text = prompt.trim().toLowerCase();
  const change = { pattern: {} };
  const reasons = [];
  const colorRules = [
    [/night|dark|midnight/, 'jp_samurai_indigo_night'], [/indigo|navy|blue/, 'edo_classic_indigo'],
    [/teal|mist|sea|coastal/, 'edo_harbor_mist'], [/earth|ochre|tea|gold/, 'edo_tea_house'],
    [/plum|red|ume|blossom/, 'edo_ume'], [/mono|black|sumi|ink/, 'monochrome_edo'], [/pink|pop|bright|playful/, 'modern_pop'],
  ];
  const color = colorRules.find(([regex, id]) => regex.test(text) && palettes[id]);
  if (color) { change.colors = paletteColors(palettes[color[1]]); reasons.push(palettes[color[1]].label); }
  const p = base.pattern;
  if (/breath|air(y|ier)?\b|open|spacious|sparse|less dense|quiet|calm/.test(text)) {
    Object.assign(change.pattern, { density: p.density * 0.72, spacing: p.spacing + 18, placement_jitter: 0, rotation_jitter_deg: 0 });
    reasons.push('more open spacing');
  } else if (/dense|tight|compact|close-knit|komon|textile/.test(text)) {
    Object.assign(change.pattern, { density: p.density * 1.35, spacing: Math.max(0, p.spacing - 10) });
    reasons.push('closer repeats');
  }
  if (/larger|bold|hero|big|scale up/.test(text)) { change.pattern.scale = p.scale * 1.28; reasons.push('larger motifs'); }
  else if (/small|tiny|micro|finer|scale down/.test(text)) { change.pattern.scale = p.scale * 0.7; reasons.push('smaller motifs'); }
  const layout = /half.?drop|stagger/.test(text) ? 'halfdrop' : /hex|honeycomb/.test(text) ? 'hex' : /diagon/.test(text) ? 'diagonal' : /square|grid/.test(text) ? 'square' : null;
  if (layout) { change.pattern.layout = layout; reasons.push(`${layout} layout`); }
  if (/hand.?made|hand.?print|organic|jitter|imperfect/.test(text)) {
    Object.assign(change.pattern, { placement_jitter: 0.16, rotation_jitter_deg: 5, scale_jitter: 0.10 }); reasons.push('subtle variation');
  }
  if (/regular|precise|clean|formal/.test(text)) {
    Object.assign(change.pattern, { placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0 }); reasons.push('regular placement');
  }
  const template = /hero and sparks|hero.{0,8}sparks|sparks|hero motif/.test(text) ? 'hero_sparks'
    : /flurry|snowfall|drifting snow/.test(text) ? 'flurry'
    : /ice garden|cluster|botanical garden/.test(text) ? 'ice_garden'
    : /kaleidoscope|paired motifs|geometric pair/.test(text) ? 'kaleidoscope'
    : /regular grid|ordinary grid/.test(text) ? 'grid' : null;
  if (template) { change.pattern.template = template; reasons.push(template.replaceAll('_', ' ') + ' template'); }
  if (/mix|scattered|shuffle|less stripe|random/.test(text)) {
    change.pattern.distribution = 'balanced'; reasons.push('balanced motif and color mix');
  } else if (/interleav|alternat|checker/.test(text)) {
    change.pattern.distribution = 'interleaved'; reasons.push('interleaved repeats');
  } else if (/stripe|banded|classic repeat/.test(text)) {
    change.pattern.distribution = 'legacy'; reasons.push('classic repeat order');
  }
  const receipt = propose(base, change, locks);
  if (JSON.stringify(receipt) === JSON.stringify(base)) return null;
  return { title: 'Art direction', subtitle: reasons.join(' · '), receipt };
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
