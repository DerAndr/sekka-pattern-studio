import { validateReceipt as validateShape } from '../../packages/pattern-composer/index.js';
import { ATTRIBUTION_KEYS } from './creative.mjs?v=20261228a';

const ID = /^sekka\.page-(?:00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})\.row-[1-9][0-9]*\.column-[1-9][0-9]*$/;
const HASH = /^[0-9a-f]{64}$/;
const VECTOR_STYLES = {
  clean: { label: 'Clean vector', credit: 'Smooth vector derivative.' },
  geometry: { label: 'Geometric vector', credit: 'Straight-edge geometric redraw.' },
  symmetric: { label: 'Symmetric vector', credit: 'Symmetric geometric redraw.' },
};
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const fail = message => { throw new Error(message); };
const webUrl = value => {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password; }
  catch { return false; }
};

function validateAssetPair(assets, base) {
  for (const kind of ['svg', 'thumb']) {
    const a = assets?.[kind];
    if (!a || !HASH.test(a.sha256) || !Number.isSafeInteger(a.bytes) || a.bytes < 1 || a.bytes > 16000000 ||
        typeof a.path !== 'string' || !/^[A-Za-z0-9_./-]+$/.test(a.path) || a.path.startsWith('/') ||
        a.path.split('/').some(part => !part || part === '.' || part === '..')) fail('Invalid collection asset.');
    const url = new URL(a.path, base);
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith(new URL('.', base).pathname)) fail('Invalid collection asset location.');
  }
}

export function validateIndex(index, base) {
  if (index?.schema_version !== 1 || typeof index.version !== 'string' || !VERSION.test(index.version) ||
      !Array.isArray(index.motifs) || !index.motifs.length || index.motifs.length > 256) fail('Invalid collection index.');
  const compatibleReleases = index.compatible_releases ?? [];
  if (!Array.isArray(compatibleReleases) || compatibleReleases.length > 10 ||
      new Set(compatibleReleases).size !== compatibleReleases.length ||
      compatibleReleases.some(version => typeof version !== 'string' || !VERSION.test(version) || version === index.version))
    fail('Invalid compatible collection releases.');
  const seen = new Set();
  const motifs = index.motifs.map(m => {
    if (!ID.test(m.id) || seen.has(m.id) || m.status !== 'qa_pass' || !['primary', 'supplement'].includes(m.group)) fail('Invalid or unapproved collection motif.');
    seen.add(m.id);
    validateAssetPair(m.assets, base);
    if (m.variants !== undefined) {
      if (!m.variants?.clean) fail('Invalid clean vector derivative.');
      const digests = new Set([m.assets.svg.sha256]);
      for (const [style, variant] of Object.entries(m.variants)) {
        if (!Object.hasOwn(VECTOR_STYLES, style) || typeof variant?.method !== 'string' || !variant.method.trim() ||
            variant.source_sha256 !== m.assets.svg.sha256 || digests.has(variant.svg?.sha256))
          fail(`Invalid ${Object.hasOwn(VECTOR_STYLES, style) ? VECTOR_STYLES[style].label.toLowerCase() : 'collection vector'} derivative.`);
        validateAssetPair(variant, base);
        digests.add(variant.svg.sha256);
      }
    }
    if (!m.source || !['provider', 'work', 'credit', 'record'].every(k => typeof m.source[k] === 'string' && m.source[k].trim()) ||
        !webUrl(m.source.record)) fail('Invalid collection source credit.');
    return m;
  });
  return { version: index.version, compatibleReleases, motifs };
}

/** Select artwork without changing the historical motif ID. The digest identifies the style. */
export function artworkForStyle(motif, style) {
  if (!motif) fail('Unknown motif.');
  if (style === 'historical') return motif;
  if (!Object.hasOwn(VECTOR_STYLES, style)) fail('Unknown artwork style.');
  const { label, credit } = VECTOR_STYLES[style];
  const variant = motif.variants?.[style];
  if (!variant) fail(`${label} artwork is unavailable for this motif.`);
  return {
    ...motif,
    artworkStyle: style,
    assets: { svg: variant.svg, thumb: variant.thumb },
    source: { ...motif.source, credit: motif.source.credit + ' ' + credit },
  };
}

export function motifForReference(motif, ref) {
  if (!motif || motif.id !== ref.motif_id) fail('Unknown motif or different artwork hash.');
  if (motif.assets.svg.sha256 === ref.artifact_sha256) return motif;
  for (const style of Object.keys(VECTOR_STYLES)) {
    if (motif.variants?.[style]?.svg.sha256 === ref.artifact_sha256) return artworkForStyle(motif, style);
  }
  fail('Unknown motif or different artwork hash.');
}

export function referenceForStyle(motif, style) {
  const artwork = artworkForStyle(motif, style);
  return { motif_id: artwork.id, artifact_sha256: artwork.assets.svg.sha256 };
}

export function artworkStyle(refs, byId) {
  const styles = new Set(refs.map(ref => motifForReference(byId.get(ref.motif_id), ref).artworkStyle || 'historical'));
  return styles.size === 1 ? [...styles][0] : 'mixed';
}

export function collectionAttribution(motifs) {
  const sources = [...new Map(motifs.map(m => [JSON.stringify([m.source.credit, m.source.record]), m.source])).values()];
  const first = sources[0];
  return {
    project: 'Sekka Pattern Studio',
    original_work: [...new Set(sources.map(s => s.work))].join(' / '),
    original_author: [...new Set(motifs.map(m => m.group === 'supplement' ? 'Suzuki Bokushi' : 'Doi Toshitsura'))].join(' / '),
    source_institution: [...new Set(sources.map(s => ({ 'ndl-1832': 'National Diet Library', 'ndl-1942': 'National Diet Library', 'shinshu-1840': 'Shinshu University Library', 'nijl-hokuetsu': 'National Institute of Japanese Literature' })[s.provider] || s.provider))].join(' / '),
    source_url: first.record,
    required_credit: 'Processed motif assets by Andrey Holz | ' + sources.map(s => `${s.credit} (${s.record})`).join(' | '),
  };
}

export function checkCollectionReceipt(receipt, byId, version, demoAttribution = null, compatibleReleases = []) {
  validateShape(receipt);
  const compatible = receipt.collection_release !== version && compatibleReleases.includes(receipt.collection_release);
  if (receipt.collection_release !== version && !compatible) fail('This receipt requires a different collection release.');
  const seen = new Set();
  const selected = receipt.motifs.map(ref => {
    const m = byId.get(ref.motif_id);
    if (seen.has(ref.motif_id)) fail('Unknown motif or different artwork hash.');
    const artwork = motifForReference(m, ref);
    if (compatible && artwork.artworkStyle) fail('This artwork requires the current collection release.');
    seen.add(ref.motif_id);
    return artwork;
  });
  const expected = demoAttribution || collectionAttribution(selected);
  if (!ATTRIBUTION_KEYS.every(k => receipt.attribution[k] === expected[k])) fail('Required source attribution is missing or changed.');
  return structuredClone(receipt);
}

// Cache promises as well as completed assets so concurrent requests share verification.
export class VerifiedAssetCache {
  constructor(load, limit = 32) { this.load = load; this.limit = limit; this.entries = new Map(); }
  get(motif) {
    const key = motif.id + ':' + motif.assets.svg.sha256;
    let pending = this.entries.get(key);
    if (pending) this.entries.delete(key);
    else pending = Promise.resolve().then(() => this.load(motif)).catch(error => {
      if (this.entries.get(key) === pending) this.entries.delete(key);
      throw error;
    });
    this.entries.set(key, pending);
    while (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value);
    return pending;
  }
}
