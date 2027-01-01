import { parseMotif } from './parse-motif.mjs';
import { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, composePatternSvg } from '../../packages/pattern-composer/index.js?v=20261229a';
import { validateIndex, collectionAttribution, checkCollectionReceipt, VerifiedAssetCache, artworkForStyle, motifForReference, referenceForStyle, artworkStyle } from './collection.mjs?v=20261230d';
import { createReceipt, paletteColors, propose, safari, family, analyzeDirection, directionVariations, describeDirectionCandidate, matchesRenderedSizeIntent, changedFields, encodeRemix, decodeRemix } from './creative.mjs?v=20261228a';
import { availablePresets, presetReceipt } from './presets.mjs?v=20261230g';
import { localModel } from '../../packages/local-art-director/selection.js?v=20261222d';
import { selectedPlannerFiles, validatePlannerFiles } from '../../packages/local-art-director/planner.js?v=20261222d';
import { EditQueue, rangeTransactions, readDraft, writeDraft, requestedDesign, consumeDesignRequest } from './studio-state.mjs?v=picks1';
import { MORPHOLOGY_FACETS, motifFacets, facetForPrompt, motifMatchesSearch } from './motif-morphology.mjs?v=20261228a';
import { libraryDirections, renderedMotifSizes, readableComposition, sizeRepair, densityEdit, libraryCandidateSummary } from './library-direction.mjs?v=20261230d';
import { artworkContrastWarning } from './director-colors.mjs?v=20261228a';
import { printLayout, printPageSvg, makePrintPdf } from './print-pdf.mjs?v=20261230a';
import { rasterizePatternPng } from './png-export.mjs?v=20261229a';
import { SURFACE_SIZES, getSurfaceSize, surfaceReceipt, printSvg, exportManifest, motifSheetMetadata, composeMotifSheet } from './export-options.mjs?v=20261230d';

const CROP = new URL('../../public_assets/crops/crops_110/', import.meta.url);
const LEGACY_STEMS = ['110_r3_c1', '110_r3_c2'];
const HISTORY_KEY = 'sekka-studio-demo-history-v1';
const AI_NOTICE = 'AI is off. You can generate library patterns now.';
const $ = id => document.getElementById(id);
const copy = value => structuredClone(value);
const pretty = value => value.replaceAll('_', ' ').replace('halfdrop', 'half-drop');
const objectUrls = new WeakMap();
const INDEX = new URL('../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
let assets = [];
let assetDetails = [];
let byId = new Map();
let collectionVersion;
let compatibleReleases = [];
let demo = false;
let dnaArtwork = null;
const editQueue = new EditQueue();
let remixJob = 0;
const resolved = new Map();
const refKey = ref => ref.motif_id + ':' + ref.artifact_sha256;
const styleLabel = style => ({ historical: 'Historical ink', clean: 'Clean vector', geometry: 'Geometric vector', symmetric: 'Symmetric vector', mixed: 'Mixed artwork' })[style];
const distributionLabel = distribution => ({ legacy: 'Classic order', interleaved: 'Interleaved', balanced: 'Balanced mix' })[distribution];
const TEMPLATE_INFO = {
  grid: { title: 'Classic repeat', description: 'Evenly spaced motifs on the chosen repeat layout.' },
  hero_sparks: { title: 'Hero and Sparks', description: 'One main motif surrounded by smaller accents.', intensity: 'Accent abundance' },
  flurry: { title: 'Flurry', description: 'Scattered snowflakes at different sizes with open spaces.', intensity: 'Snowfall fullness' },
  ice_garden: { title: 'Ice Garden', description: 'Botanical groups with varied orientations and breathing room.', intensity: 'Cluster compactness' },
  kaleidoscope: { title: 'Kaleidoscope Pairing', description: 'Paired geometric forms with alternating angles and sizes.', intensity: 'Pair contrast' },
};
const RANDOMNESS = {
  regular: { placement_jitter: 0, rotation_jitter_deg: 0, scale_jitter: 0 },
  gentle: { placement_jitter: 0.16, rotation_jitter_deg: 6, scale_jitter: 0.10 },
  playful: { placement_jitter: 0.42, rotation_jitter_deg: 25, scale_jitter: 0.22 },
};
const PATTERN_DEFAULTS = { distribution: 'legacy', template: 'grid', template_intensity: 0.5 };
const patternValue = (receipt, name) => receipt.pattern[name] ?? PATTERN_DEFAULTS[name] ?? 0;
let palettes = {};
let attribution;
let current;
let lastExportManifest = null;
let baseline;
let history = [];
let undoStack = [];
let mode = 'surface';
let blackAndWhite = false;
let previewRepeatCell;
let batch = 0;
let activeTab = 'presets';
let curatedPresets = [];
let presetPage = 0;
let presetFilter = 'all';
let presetRenderJob = 0;
const PRESET_PAGE_SIZE = 6;
let refreshTimer;
let revision = 0;
let directorJob = 0;
let directorPromptJob = 0;
let directorRanking = null;
let directorIntent = 'compose';
let directorGeneration = 0;
let localSelector;
let aiEnabled = false;
let aiLoadJob = 0;
let aiReadyDetails = '';
let aiLoadStarted = null;
let directorRun = null;
let directorClock = null;

const sectionFeedback = {
  'create-pane': 'create-feedback', 'motifs-pane': 'motif-feedback',
  'director-pane': 'director-feedback', 'exploration-pane': 'exploration-feedback', 'export-pane': 'export-feedback',
  'preview-panel': 'preview-feedback',
};

function status(message = '', error = false, section = null) {
  const activeSection = document.activeElement?.closest('section[id]')?.id;
  const feedback = sectionFeedback[section || activeSection] || 'preview-feedback';
  for (const id of Object.values(sectionFeedback)) {
    $(id).textContent = id === feedback ? message : '';
    $(id).classList.toggle('error', error);
  }
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
  for (const id of ['workbench-feedback', 'desktop-workbench-feedback']) {
    $(id).textContent = message || 'Live preview';
    $(id).classList.toggle('error', error);
  }
}

function storage() {
  try { return window.localStorage; }
  catch { return null; }
}

function draftKey(version = collectionVersion) { return demo ? 'sekka-studio-demo-draft-v1' : `sekka-studio-draft-${version}`; }

function persistDraft() {
  if (dnaArtwork) {
    $('draft-status').textContent = 'Crystal DNA edits last for this session. Download SVG or PNG to keep the result.';
    return false;
  }
  const saved = writeDraft(storage(), draftKey(), current);
  $('draft-status').textContent = saved ? 'Your current design is saved in this browser.' : 'Browser storage is unavailable. Download a recipe to keep this design.';
  return saved;
}

function consumeRequest() {
  const url = consumeDesignRequest(location.href);
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

async function fetchLocal(url, timeout = 10000) {
  // A local static server can briefly reset an idle connection. Retry only
  // a network failure; sizes, digests and HTTP status still validate normally.
  const request = () => fetch(url, typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(timeout) } : {});
  try { return await request(); }
  catch {
    await new Promise(resolve => setTimeout(resolve, 150));
    return request();
  }
}

async function getJson(url) {
  const response = await fetchLocal(url);
  if (!response.ok) throw new Error(`Could not load ${url.pathname} (${response.status}).`);
  return response.json();
}

async function readVerifiedMotif(tile) {
  const descriptor = tile.assets.svg;
  const url = new URL(descriptor.path, INDEX);
  const read = async () => {
    const response = await fetchLocal(url);
    if (!response.ok) throw new Error(`Could not load motif ${tile.id}.`);
    return response.arrayBuffer();
  };
  let bytes;
  try { bytes = await read(); }
  catch { bytes = await read(); }
  return verifyMotifBytes(tile, bytes);
}

async function verifyMotifBytes(tile, bytes) {
  const descriptor = tile.assets.svg;
  if (bytes.byteLength !== descriptor.bytes) throw new Error('Artwork size mismatch.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const artifact_sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (artifact_sha256 !== descriptor.sha256) throw new Error('Artwork hash mismatch.');
  return parseMotif(bytes, tile.id, artifact_sha256);
}


async function readMotif(tile) {
  const match = /^(\d{3})_r([1-9]\d*)_c([1-9]\d*)$/.exec(tile.stem);
  if (!match || tile.motif_svg !== `web/motifs_svg/${tile.stem}.svg`) throw new Error(`Unexpected motif reference ${tile.stem}.`);
  const response = await fetchLocal(new URL(tile.motif_svg, CROP));
  if (!response.ok) throw new Error(`Could not load motif ${tile.stem}.`);
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const artifact_sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  const motif_id = `sekka.page-${match[1]}.row-${match[2]}.column-${match[3]}`;
  return parseMotif(bytes, motif_id, artifact_sha256);
}

function localPaletteData(data) {
  const validHex = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
  return Object.fromEntries(Object.entries(data.palettes || {}).filter(([, p]) => typeof p.label === 'string' && validHex(p.bg) && validHex(p.ink) && validHex(p.accent)));
}

let artworkRequests = 0;
const artworkWaiters = [];
async function loadArtwork(tile) {
  if (artworkRequests >= 4) await new Promise(resolve => artworkWaiters.push(resolve));
  else artworkRequests += 1;
  try { return demo ? await readMotif(tile.legacy) : await readVerifiedMotif(tile); }
  finally {
    if (artworkWaiters.length) artworkWaiters.shift()();
    else artworkRequests -= 1;
  }
}

const cache = new VerifiedAssetCache(async tile => {
  const asset = await loadArtwork(tile);
  const key = refKey(asset);
  resolved.delete(key);
  resolved.set(key, asset);
  while (resolved.size > 64) resolved.delete(resolved.keys().next().value);
  return asset;
}, 64);

function validated(receipt) {
  if (dnaArtwork) return dnaArtwork.validate(receipt);
  return checkCollectionReceipt(receipt, byId, collectionVersion, demo ? attribution : null, compatibleReleases);
}

function receiptAttribution(refs) {
  return demo ? attribution : collectionAttribution(refs.map(ref => motifForReference(byId.get(ref.motif_id), ref)));
}

async function prepare(receipt) {
  const valid = validated(receipt);
  if (dnaArtwork) return { receipt: valid, loaded: [dnaArtwork.asset] };
  const loaded = [];
  // Large imported selections share the browser with thumbnail/history requests.
  // Limit each preparation batch while keeping artwork order deterministic.
  for (let offset = 0; offset < valid.motifs.length; offset += 4) {
    const batch = valid.motifs.slice(offset, offset + 4);
    loaded.push(...await Promise.all(batch.map(ref => {
      const active = assets.find(a => refKey(a) === refKey(ref));
      return active || cache.get(motifForReference(byId.get(ref.motif_id), ref));
    })));
  }
  return { receipt: valid, loaded };
}

function compose(receipt, selectedMode = 'surface', loaded = null, { transparentBackground = false, blackAndWhite = false } = {}) {
  const selected = loaded || receipt.motifs.map(ref => assets.find(a => refKey(a) === refKey(ref)) || resolved.get(refKey(ref)));
  if (selected.some(a => !a)) throw new Error('Artwork is not loaded.');
  return composePatternSvg(receipt, selected, { mode: selectedMode, transparentBackground, blackAndWhite });
}

function revokeImage(image) {
  const url = objectUrls.get(image);
  if (url) URL.revokeObjectURL(url);
  objectUrls.delete(image);
}

function assignSvg(image, markup) {
  revokeImage(image);
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  objectUrls.set(image, url);
  image.src = url;
}

function clearContent(element) {
  element.querySelectorAll('img').forEach(revokeImage);
  element.replaceChildren();
}

function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, className, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

let motifPage = 0;
const PAGE_SIZE = 12;
function buildMotifControls() {
  const query = $('motif-search').value.trim().toLowerCase();
  const group = $('motif-group').value;
  const facet = $('motif-morphology').value;
  const selectedIds = new Set(current?.motifs.map(ref => ref.motif_id) || []);
  const selectedOnly = $('motif-selected-only').checked;
  const symmetricOnly = $('motif-symmetric-only').checked;
  const requestedStyle = symmetricOnly ? 'symmetric' : null;
  $('motif-symmetric-filter').hidden = !assetDetails.some(motif => motif.variants?.symmetric);
  const focusedMotif = document.activeElement?.dataset.motif;
  const filtered = assetDetails.filter(m => {
    const facets = motifFacets(m.id);
    return (!selectedOnly || selectedIds.has(m.id)) && (!symmetricOnly || m.variants?.symmetric) &&
      (!group || m.group === group) && (!facet || facets.includes(facet)) &&
      (!query || motifMatchesSearch(m, query));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  motifPage = Math.min(motifPage, pages - 1);
  $('motifs').replaceChildren();
  for (const tile of filtered.slice(motifPage * PAGE_SIZE, (motifPage + 1) * PAGE_SIZE)) {
    const option = button('', 'motif-option', () => toggleMotif(tile, requestedStyle));
    option.dataset.motif = tile.id;
    const shapeFacets = MORPHOLOGY_FACETS.filter(facet => motifFacets(tile.id).includes(facet.id));
    const shapes = shapeFacets.map(facet => facet.label);
    option.title = shapeFacets.map(facet => `${facet.ja} (${facet.reading}) · ${facet.label}. ${facet.description}`).join(' / ');
    option.setAttribute('aria-label', `Motif ${tile.id}${shapes.length ? ', ' + shapes.join(', ') : ''}`);
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = motifThumbnail(tile, requestedStyle);
    option.append(image, element('span', '', tile.id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C')));
    if (shapeFacets.length) {
      const [facet] = shapeFacets;
      const caption = element('span', 'motif-japanese');
      const japanese = element('span', '', facet.ja);
      japanese.lang = 'ja';
      caption.append(japanese, document.createTextNode(' · ' + facet.reading));
      option.append(caption);
    }
    $('motifs').append(option);
  }
  if (!filtered.length) $('motifs').append(element('p', 'empty-state', 'No motifs match these filters.'));
  $('motif-page').textContent = `${motifPage + 1} / ${pages} · ${filtered.length} motifs`;
  if (focusedMotif) [...$('motifs').children].find(node => node.dataset.motif === focusedMotif)?.focus({ preventScroll: true });
  $('motif-prev').disabled = motifPage === 0;
  $('motif-next').disabled = motifPage + 1 >= pages;
  if (current) refreshControls();
}

function motifThumbnail(tile, requestedStyle = null) {
  if (demo) return new URL(tile.legacy.thumb, CROP).href;
  const variant = tile.variants?.[requestedStyle];
  if (variant) return new URL(variant.thumb.path, INDEX).href;
  const selected = current?.motifs.find(ref => ref.motif_id === tile.id);
  const style = current && artworkStyle(current.motifs, byId) === 'clean' && tile.variants?.clean ? 'clean' : 'historical';
  const artwork = selected ? motifForReference(tile, selected) : artworkForStyle(tile, style);
  return new URL(artwork.assets.thumb.path, INDEX).href;
}

function changeArtworkStyle(style) {
  return commitPrepared(base => {
    const motifs = base.motifs.map(ref => referenceForStyle(byId.get(ref.motif_id), style));
    return { ...copy(base), collection_release: collectionVersion, motifs, attribution: receiptAttribution(motifs) };
  }, { message: styleLabel(style) + ' applied.', section: 'motifs-pane' });
}

function toggleMotif(tile, requestedStyle = null) {
  status('Updating motif selection…', false, 'motifs-pane');
  return commitPrepared(base => {
    const selected = base.motifs.find(m => m.motif_id === tile.id);
    const preferred = artworkStyle(base.motifs, byId);
    const style = requestedStyle || (tile.variants?.[preferred] ? preferred : 'historical');
    const replacement = selected && requestedStyle && selected.artifact_sha256 !== tile.variants[requestedStyle].svg.sha256;
    if (replacement) {
      const motifs = base.motifs.map(ref => ref.motif_id === tile.id ? referenceForStyle(tile, style) : ref);
      return { ...copy(base), collection_release: collectionVersion, motifs, attribution: receiptAttribution(motifs) };
    }
    if (selected && base.motifs.length === 1) throw new Error('Keep at least one motif selected.');
    if (!selected && base.motifs.length >= 32) throw new Error('Select up to 32 motifs.');
    const motifs = selected ? base.motifs.filter(m => m.motif_id !== tile.id)
      : [...base.motifs, referenceForStyle(tile, style)];
    return { ...copy(base), collection_release: collectionVersion, motifs, attribution: receiptAttribution(motifs) };
  }, { message: 'Motif selection updated.', section: 'motifs-pane' });
}

function buildPaletteControls() {
  for (const [id, palette] of Object.entries(palettes)) {
    const option = element('option', '', palette.label);
    option.value = id;
    $('palette').append(option);
  }
  const custom = element('option', '', 'Custom recipe colors');
  custom.value = 'custom';
  custom.disabled = true;
  $('palette').append(custom);
}

function selectedPalette(receipt) {
  return Object.entries(palettes).find(([, palette]) => JSON.stringify(paletteColors(palette)) === JSON.stringify(receipt.colors))?.[0] || 'custom';
}

function matchesPreset(receipt, preset) {
  if (dnaArtwork) return false;
  if (patternValue(receipt, 'template') !== (preset.pattern.template ?? 'grid')) return false;
  if (preset.canvas && (receipt.canvas.width !== preset.canvas.width || receipt.canvas.height !== preset.canvas.height)) return false;
  if (receipt.seed !== preset.seed || receipt.motifs.length !== preset.motif_ids.length) return false;
  if (JSON.stringify(receipt.colors) !== JSON.stringify(preset.colors)) return false;
  if (!preset.motif_ids.every((id, index) => receipt.motifs[index].motif_id === id)) return false;
  if (artworkStyle(receipt.motifs, byId) !== preset.style) return false;
  return Object.entries(preset.pattern).every(([key, value]) => patternValue(receipt, key) === value);
}

function refreshPresetSelection() {
  for (const card of $('preset-cards').querySelectorAll('[data-preset-id]')) {
    const preset = curatedPresets.find(item => item.id === card.dataset.presetId);
    const selected = !!preset && matchesPreset(current, preset);
    card.classList.toggle('is-selected', selected);
    const apply = card.querySelector('button');
    if (apply) {
      apply.setAttribute('aria-pressed', String(selected));
      apply.textContent = selected ? 'Selected ✓' : 'Apply';
      apply.setAttribute('aria-label', selected ? `Selected preset ${preset.title}` : `Apply ${preset.title}`);
    }
  }
}

function refreshControls() {
  if (!dnaArtwork) {
  const currentStyle = artworkStyle(current.motifs, byId);
  const requestedStyle = $('motif-symmetric-only').checked ? 'symmetric' : null;
  for (const node of $('motifs').querySelectorAll('[data-motif]')) {
    const tile = byId.get(node.dataset.motif);
    const selected = current.motifs.find(ref => ref.motif_id === tile.id);
    const variant = tile.variants?.[requestedStyle];
    node.setAttribute('aria-pressed', String(!!selected && (!variant || selected.artifact_sha256 === variant.svg.sha256)));
    const image = node.querySelector('img');
    const thumbnail = motifThumbnail(tile, requestedStyle);
    if (image && image.src !== thumbnail) image.src = thumbnail;
  }
  $('artwork-style').hidden = !assetDetails.some(tile => tile.variants?.clean);
  for (const control of $('artwork-style').querySelectorAll('[data-style]')) {
    const style = control.dataset.style;
    const available = style === 'historical' || current.motifs.every(ref => byId.get(ref.motif_id).variants?.[style]);
    control.setAttribute('aria-pressed', String(style === currentStyle));
    if (['geometry', 'symmetric'].includes(style)) control.hidden = !available;
    control.disabled = !available;
  }
  $('selected-motifs').replaceChildren();
  for (const ref of current.motifs) {
    const chip = button(ref.motif_id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C') + ' ×', 'motif-chip', () => toggleMotif(byId.get(ref.motif_id)));
    chip.setAttribute('aria-label', `Remove ${ref.motif_id}`);
    $('selected-motifs').append(chip);
  }
  const credits = $('source-credits');
  credits.replaceChildren();
  if (demo) credits.append(element('p', '', attribution.required_credit));
  else {
    const seen = new Set();
    for (const ref of current.motifs) {
      const source = motifForReference(byId.get(ref.motif_id), ref).source;
      const key = JSON.stringify([source.credit, source.record]);
      if (seen.has(key)) continue;
      seen.add(key);
      const paragraph = element('p', '', source.credit + ' ');
      const link = element('a', '', 'Source record');
      link.href = source.record;
      link.rel = 'noopener noreferrer';
      paragraph.append(link);
      credits.append(paragraph);
    }
  }
  $('motif-count').textContent = `${current.motifs.length} selected`;
  } else {
    const credits = $('source-credits');
    credits.replaceChildren();
    for (const [i, id] of dnaArtwork.ids.entries()) {
      const source = byId.get(id).source;
      const paragraph = element('p', '', `${['Center', 'Branches', 'Tips'][i]} · ${id} · ${source.credit} `);
      const link = element('a', '', 'Source record');
      link.href = source.record;
      link.rel = 'noopener noreferrer';
      paragraph.append(link);
      credits.append(paragraph);
    }
    $('motif-count').textContent = 'Modern Crystal DNA composition';
  }
  for (const node of $('layouts').children) node.setAttribute('aria-pressed', String(node.dataset.layout === current.pattern.layout));
  const template = patternValue(current, 'template');
  const info = TEMPLATE_INFO[template];
  $('template').value = template;
  $('template-hint').textContent = info.description;
  $('template-intensity-group').hidden = !info.intensity;
  $('template-intensity-label').textContent = info.intensity || 'Template intensity';
  $('hero-motif-group').hidden = template !== 'hero_sparks';
  if (template === 'hero_sparks') {
    const selector = $('hero-motif');
    const options = current.motifs.map(ref => {
      const option = element('option', '', ref.motif_id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C'));
      option.value = ref.motif_id;
      return option;
    });
    selector.replaceChildren(...options);
    selector.value = current.motifs[0].motif_id;
    selector.disabled = current.motifs.length === 1;
  }
  $('distribution').value = patternValue(current, 'distribution');
  $('mix-hint').textContent = template === 'grid' ? 'Blend motifs and colors evenly across the repeat.' : 'Mix the colors and motifs within the template’s placement roles.';
  $('palette').value = selectedPalette(current);
  $('palette-swatches').replaceChildren();
  for (const color of [current.colors.background, ...current.colors.figures]) {
    const swatch = element('span');
    swatch.style.backgroundColor = color;
    swatch.title = color;
    $('palette-swatches').append(swatch);
  }
  for (const slider of document.querySelectorAll('[data-pattern]')) {
    const value = patternValue(current, slider.dataset.pattern);
    if (slider.id === 'spacing' && value > Number(slider.max)) slider.max = Math.ceil(value);
    const coarse = ['spacing', 'orientation', 'rotation'].includes(slider.id) && Number.isInteger(value);
    slider.step = coarse ? '1' : Number(value.toFixed(2)) === value ? '0.01' : 'any';
    slider.value = value;
    const unit = slider.id === 'scale' || slider.id === 'density' ? '×' : slider.id === 'spacing' ? ' px' : ['jitter', 'scale-jitter', 'template-intensity'].includes(slider.id) ? '%' : '°';
    const displayValue = ['jitter', 'template-intensity'].includes(slider.id) ? Number((value * 100).toFixed(6)) : slider.id === 'scale-jitter' ? `±${Number((value * 35).toFixed(2))}` : value;
    $(`${slider.id}-value`).textContent = `${displayValue}${unit}`;
  }
  for (const control of document.querySelectorAll('[data-randomness]')) {
    const values = RANDOMNESS[control.dataset.randomness];
    control.setAttribute('aria-pressed', String(Object.entries(values).every(([key, value]) => patternValue(current, key) === value)));
  }
  $('seed').value = current.seed;
  $('width').value = current.canvas.width;
  $('height').value = current.canvas.height;
  refreshExportOptions();
  $('undo').disabled = $('mobile-undo').disabled = $('desktop-undo').disabled = undoStack.length === 0;
  refreshPresetSelection();
}

function renderMain(result = compose(current, mode, null, { blackAndWhite })) {
  schedulePrintPreview();
  previewRepeatCell = result.repeatCell;
  const sizes = renderedMotifSizes(previewRepeatCell);
  if (sizes) {
    $('rendered-motif-size').textContent = `Rendered main motif ≈ ${Math.round(sizes.median)} px · range ${Math.round(sizes.min)}–${Math.round(sizes.max)} px`;
    $('enlarge-motifs').hidden = readableComposition(previewRepeatCell, current.canvas);
  }
  assignSvg($('pattern-preview'), result.svg);
  $('mini-preview').src = $('pattern-preview').src;
  $('desktop-mini-preview').src = $('pattern-preview').src;
  $('pattern-preview').alt = `${pretty(current.pattern.layout)} ${mode === 'tile' ? 'repeat tile' : 'pattern'} with ${current.motifs.length} snow crystal motif${current.motifs.length === 1 ? '' : 's'}`;
  const palette = palettes[selectedPalette(current)];
  const preset = curatedPresets.find(item => matchesPreset(current, item));
  const template = patternValue(current, 'template');
  const title = dnaArtwork ? 'Crystal DNA · Modern composition' : preset?.title || (template === 'grid' ? palette?.label || 'Custom colors' : TEMPLATE_INFO[template].title);
  $('pattern-name').textContent = `${title} · ${pretty(current.pattern.layout)}`;
  $('pattern-details').textContent = `${Math.round(result.width)} × ${Math.round(result.height)} px · ${sizes ? 'Main motif ≈ ' + Math.round(sizes.median) + ' px · ' : ''}${result.placementCount} placements per repeat · ${distributionLabel(patternValue(current, 'distribution'))} · Seed ${current.seed}${dnaArtwork ? '' : ' · ' + styleLabel(artworkStyle(current.motifs, byId))}`;
  $('print-help').hidden = !blackAndWhite;
  if (blackAndWhite) $('black-white-print').setAttribute('aria-describedby', 'print-help');
  else $('black-white-print').removeAttribute('aria-describedby');
  $('export-print-status').hidden = !blackAndWhite;
  $('export-print-status').textContent = blackAndWhite ? 'Black & white output uses black ink on white, or black ink on transparency if selected.' : '';
  $('mode-surface').setAttribute('aria-pressed', String(mode === 'surface'));
  $('mode-tile').setAttribute('aria-pressed', String(mode === 'tile'));
}

function scheduleCards() {
  if (dnaArtwork) return;
  clearTimeout(refreshTimer);
  if (activeTab === 'presets') return;
  refreshTimer = setTimeout(refreshTab, 130);
}

function enqueueEdit(action, section = null, isRange = false) {
  if (!isRange) sliderEdits.finishAll();
  return editQueue.run(action).catch(error => {
    refreshControls();
    status(error.message, true, section);
    return false;
  });
}

function nextReceipt(next) { return typeof next === 'function' ? next(current) : next; }

/** Resolve an edit against the latest committed design when its turn arrives. */
function commitPrepared(next, options = {}) {
  return enqueueEdit(async () => {
    const candidate = nextReceipt(next);
    if (!candidate) return false;
    const { receipt, loaded } = await prepare(candidate);
    return commit(receipt, { ...options, loaded });
  }, options.section);
}

function commitEdit(next, options = {}) {
  return enqueueEdit(() => {
    const candidate = nextReceipt(next);
    return candidate ? commit(candidate, options) : false;
  }, options.section);
}

/** Validate and compose before replacing current state. Invalid edits leave the last valid pattern intact. */
function commit(next, { pushUndo = true, message = '', loaded = assets, section = null, transaction = null } = {}) {
  try {
    const receipt = validated(next);
    if (JSON.stringify(receipt) === JSON.stringify(current)) {
      refreshControls();
      if (message) status(message, false, section);
      return true;
    }
    const result = compose(receipt, mode, loaded, { blackAndWhite });
    // Both output modes must remain usable for export.
    compose(receipt, mode === 'surface' ? 'tile' : 'surface', loaded);
    if (pushUndo && (!transaction || !transaction.undoRecorded)) {
      undoStack.push(copy(current));
      if (undoStack.length > 40) undoStack.shift();
      if (transaction) transaction.undoRecorded = true;
    }
    assets = loaded;
    current = receipt;
    revision += 1;
    invalidateDirection();
    batch = 0;
    clearContent($('director-result'));
    if ($('motif-selected-only').checked) buildMotifControls();
    else refreshControls();
    renderMain(result);
    scheduleCards();
    persistDraft();
    status(message, false, section);
    return true;
  } catch (error) {
    refreshControls();
    status(error.message, true, section);
    return false;
  }
}

const sliderEdits = rangeTransactions({
  enqueue: action => enqueueEdit(action, 'create-pane', true),
  waitForFrame: () => new Promise(resolve => document.hidden ? resolve() : requestAnimationFrame(resolve)),
  apply: (transaction, value) => {
    if (transaction.key === 'density') transaction.requestedRatio ??= current.pattern.scale / current.pattern.density;
    const candidate = transaction.key === 'density' ? densityEdit(current, value, transaction.requestedRatio)
      : propose(current, { pattern: { [transaction.key]: value } });
    return commit(candidate, { transaction, section: 'create-pane' });
  },
});

function undo() {
  return enqueueEdit(async () => {
    const previous = undoStack.at(-1);
    if (!previous) return false;
    const { receipt, loaded } = await prepare(previous);
    if (commit(receipt, { loaded, pushUndo: false, message: 'Restored previous settings.' })) undoStack.pop();
    refreshControls();
    return true;
  }, 'preview-panel');
}

function activeLocks() {
  return [...document.querySelectorAll('.locks input:checked')].flatMap(input => input.value === 'variation'
    ? ['placement_jitter', 'rotation_jitter_deg', 'orientation_deg', 'scale_jitter']
    : input.value === 'template' ? ['template', 'template_intensity'] : [input.value]);
}

function card(item, { subtitle, onApply, onRemove, loaded = null } = {}) {
  const result = element('article', 'pattern-card');
  const image = element('img', 'card-preview');
  image.alt = `${item.title} pattern preview`;
  let valid = true;
  let sizes;
  try {
    const preview = compose(validated(item.receipt), 'surface', loaded);
    assignSvg(image, preview.svg);
    sizes = renderedMotifSizes(preview.repeatCell);
  }
  catch (error) { valid = false; image.hidden = true; subtitle = error.message; }
  const data = element('div', 'card-data');
  const name = element('strong', '', item.title);
  const defaultDetails = [item.subtitle || pretty(item.receipt.pattern.layout), sizes && `Main ≈ ${Math.round(sizes.median)} px`].filter(Boolean).join(' · ');
  const details = element('small', '', subtitle || defaultDetails);
  const actions = element('div', 'card-actions');
  const apply = button('Apply', 'button secondary', () => (onApply || (() => commitPrepared(item.receipt, { message: `Applied ${item.title}.` })))());
  apply.setAttribute('aria-label', `Apply ${item.title}`);
  apply.disabled = !valid;
  actions.append(apply);
  if (onRemove) actions.append(button('Remove', 'button quiet', onRemove));
  data.append(name, details, actions);
  result.append(image, data);
  return result;
}

function replaceCards(container, items, builder = card, emptyMessage = 'Save the current pattern to keep a visual snapshot here.') {
  clearContent(container);
  if (!items.length) {
    container.append(element('p', 'empty-state', emptyMessage));
    return;
  }
  for (const item of items) container.append(builder(item));
}

function filteredPresets() {
  return presetFilter === 'all' ? curatedPresets : curatedPresets.filter(preset => preset.collection === presetFilter);
}

async function renderPresets() {
  const job = ++presetRenderJob;
  const container = $('preset-cards');
  const presets = filteredPresets();
  const pageCount = Math.max(1, Math.ceil(presets.length / PRESET_PAGE_SIZE));
  presetPage = Math.min(presetPage, pageCount - 1);
  $('preset-page').textContent = `${presetPage + 1} / ${pageCount}`;
  $('preset-prev').disabled = presetPage === 0;
  $('preset-next').disabled = presetPage + 1 >= pageCount;
  clearContent(container);
  const pending = element('p', 'muted', 'Preparing curated patterns…');
  container.append(pending);
  const visible = presets.slice(presetPage * PRESET_PAGE_SIZE, (presetPage + 1) * PRESET_PAGE_SIZE);
  for (const preset of visible) {
    let node;
    try {
      const { receipt, loaded } = await prepare(presetReceipt(preset, byId, collectionVersion));
      if (job !== presetRenderJob || activeTab !== 'presets') return;
      // Check the repeat export before offering a design as an editable starting point.
      compose(receipt, 'tile', loaded);
      node = card({ title: preset.title, receipt }, {
        loaded,
        subtitle: `${preset.family} · ${preset.description}`,
        onApply: async () => {
          await commitPrepared(base => presetReceipt(preset, byId, collectionVersion, preset.canvas ?? base.canvas), { message: `Applied ${preset.title}.`, section: 'exploration-pane' });
        },
      });
    } catch (error) {
      if (job !== presetRenderJob || activeTab !== 'presets') return;
      node = element('article', 'pattern-card');
      const data = element('div', 'card-data');
      data.append(element('strong', '', preset.title), element('small', '', `Preview unavailable: ${error.message}`));
      node.append(data);
    }
    node.classList.add('preset-card');
    node.dataset.presetId = preset.id;
    container.insertBefore(node, pending);
    refreshPresetSelection();
  }
  if (job !== presetRenderJob || activeTab !== 'presets') return;
  pending.remove();
}

function renderSafari() {
  const sourceRevision = revision;
  const signatures = new Set([JSON.stringify(current)]);
  const locks = activeLocks();
  const suggestions = safari(current, palettes, locks, batch).filter(item => {
    if (readableComposition(previewRepeatCell, current.canvas)) {
      try {
        let cell = compose(item.receipt, 'tile').repeatCell;
        for (let attempt = 0; attempt < 3 && !readableComposition(cell, item.receipt.canvas); attempt++) {
          item.receipt = sizeRepair(item.receipt, locks, attempt);
          cell = compose(item.receipt, 'tile').repeatCell;
        }
        if (!readableComposition(cell, item.receipt.canvas)) return false;
      } catch { return false; }
    }
    const signature = JSON.stringify(item.receipt);
    if (signatures.has(signature)) return false;
    signatures.add(signature);
    return true;
  });
  replaceCards($('safari-cards'), suggestions, item => card(item, {
    onApply: () => applyVariation(item, sourceRevision),
  }), 'Unlock a setting to make new variations.');
}

function renderFamily() {
  const sourceRevision = revision;
  replaceCards($('family-cards'), family(current), item => card(item, {
    onApply: () => applyVariation(item, sourceRevision),
  }));
}

function applyVariation(item, sourceRevision) {
  return commitEdit(() => {
    if (sourceRevision !== revision) throw new Error('The pattern has changed. Choose a refreshed variation.');
    return item.receipt;
  }, { message: `Applied ${item.title}.`, section: 'exploration-pane' });
}

function historyKey() { return demo ? HISTORY_KEY : `sekka-studio-history-${collectionVersion}`; }

function loadHistory() {
  try {
    const stored = localStorage.getItem(historyKey());
    const entries = stored === null && !demo
      ? compatibleReleases.flatMap(version => {
        try {
          const previous = JSON.parse(localStorage.getItem('sekka-studio-history-' + version) || '[]');
          return Array.isArray(previous) ? previous : [];
        } catch { return []; }
      }).sort((a, b) => Date.parse(b?.created) - Date.parse(a?.created))
      : JSON.parse(stored || '[]');
    if (!Array.isArray(entries)) return [];
    const seen = new Set();
    const restored = entries.slice(0, 12).flatMap(entry => {
      try {
        if (typeof entry.id !== 'string' || seen.has(entry.id) || typeof entry.created !== 'string' || !Number.isFinite(Date.parse(entry.created))) return [];
        const receipt = validated(entry.receipt);
        seen.add(entry.id);
        return [{ id: entry.id, created: entry.created, receipt }];
      } catch { return []; }
    });
    if (stored === null && restored.length) {
      try { localStorage.setItem(historyKey(), JSON.stringify(restored)); } catch {}
    }
    return restored;
  } catch { return []; }
}

function persistHistory() {
  try { localStorage.setItem(historyKey(), JSON.stringify(history)); return true; }
  catch { status('Could not save history to browser storage. Snapshots remain available in this tab.', true); return false; }
}

let historyRenderJob = 0;
async function renderHistory() {
  const job = ++historyRenderJob;
  $('history-count').textContent = history.length;
  const container = $('history-cards');
  clearContent(container);
  if (!history.length) {
    container.append(element('p', 'empty-state', 'Save the current pattern to keep a visual snapshot here.'));
    return;
  }
  container.append(element('p', 'muted', 'Loading saved previews…'));
  const prepared = await Promise.all(history.map(async entry => {
    try { return { entry, loaded: (await prepare(entry.receipt)).loaded }; }
    catch { return { entry, loaded: null }; }
  }));
  if (job !== historyRenderJob || activeTab !== 'history') return;
  clearContent(container);
  for (const { entry, loaded } of prepared) {
    if (!loaded) continue;
    container.append(card({
      title: palettes[selectedPalette(entry.receipt)]?.label || 'Saved pattern',
      receipt: entry.receipt,
    }, {
      loaded,
      subtitle: new Date(entry.created).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · ' + styleLabel(artworkStyle(entry.receipt.motifs, byId)),
      onApply: () => commitEdit(entry.receipt, { loaded, message: 'Applied saved pattern.', section: 'exploration-pane' }),
      onRemove: () => { history = history.filter(candidate => candidate.id !== entry.id); persistHistory(); renderHistory(); },
    }));
  }
}

function saveHistory(section = 'export-pane') {
  const signature = JSON.stringify(current);
  if (history.some(entry => JSON.stringify(entry.receipt) === signature)) { status('This design is already in your history.', false, section); return; }
  history.unshift({ id: crypto.randomUUID(), created: new Date().toISOString(), receipt: copy(current) });
  history = history.slice(0, 12);
  if (persistHistory()) status('Current design saved to history.', false, section);
  $('history-count').textContent = history.length;
  if (activeTab === 'history') renderHistory();
}

function refreshTab() {
  if (activeTab === 'presets') renderPresets();
  else if (activeTab === 'safari') renderSafari();
  else if (activeTab === 'family') renderFamily();
  else renderHistory();
}

function selectTab(name) {
  clearTimeout(refreshTimer);
  if (name !== 'presets') presetRenderJob++;
  if (name !== 'history') historyRenderJob++;
  activeTab = name;
  for (const tab of document.querySelectorAll('[data-tab]')) {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(`${tab.dataset.tab}-panel`).hidden = !selected;
  }
  refreshTab();
}

function changeSummary(base, next) {
  return changedFields(base, next).map(key => {
    if (key === 'colors') return [
      base.colors.background !== next.colors.background && `Background ${next.colors.background}`,
      JSON.stringify(base.colors.figures) !== JSON.stringify(next.colors.figures) && `Motif colors ${next.colors.figures.join(', ')}`,
    ].filter(Boolean).join(' · ');
    if (key in next.pattern) return `${pretty(key)} ${next.pattern[key]}`;
    return pretty(key);
  }).join(' · ');
}

function elapsed(start) {
  return `${Math.max(0, Math.floor((performance.now() - start) / 1000))} s elapsed`;
}

function updateDirectorClock() {
  $('director-ai-elapsed').textContent = aiLoadStarted === null ? '' : elapsed(aiLoadStarted);
  if (directorRun) $('director-run-elapsed').textContent = elapsed(directorRun.start);
  if (aiLoadStarted === null && !directorRun && directorClock !== null) {
    clearInterval(directorClock);
    directorClock = null;
  } else if ((aiLoadStarted !== null || directorRun) && directorClock === null) {
    directorClock = setInterval(updateDirectorClock, 1000);
  }
}

function updateDirectorControls() {
  const ready = aiEnabled && localSelector?.isReady;
  const planner = selectedLocalModel().planner;
  const usesAI = ready && (directorIntent === 'compose' || !planner);
  const submit = $('director-submit');
  submit.disabled = !!directorRun;
  submit.setAttribute('aria-busy', String(!!directorRun));
  submit.textContent = directorRun ? (directorRun.ai ? 'Generating with AI…' : 'Generating…')
    : usesAI ? (directorIntent === 'compose' ? 'Generate with AI' : 'Refine with AI')
      : directorIntent === 'compose' ? 'Generate from library' : 'Suggest refinements';
  $('director-prompt').placeholder = directorIntent === 'refine'
    ? 'e.g. Change the background to pink. Keep the motifs unchanged.'
    : 'e.g. Three fern-like crystals on indigo, large and airy';
  for (const control of document.querySelectorAll('[data-director-prompt], [data-director-combinations]')) control.disabled = !!directorRun;
}

function invalidateDirection() {
  directorJob += 1;
  directorRun = null;
  $('director-run-status').textContent = '';
  $('director-run-elapsed').textContent = '';
  $('director-view-results').hidden = true;
  updateDirectorClock();
  updateDirectorControls();
}

function showRunStatus(run, message, hasResults = false) {
  if (directorRun !== run) return;
  $('director-run-status').textContent = message;
  $('director-view-results').hidden = !hasResults;
}

function displayAiStatus(message) {
  const ready = aiEnabled && localSelector?.isReady;
  if (ready || !aiEnabled) aiLoadStarted = null;
  $('director-mode').textContent = ready ? 'AI ready' : aiEnabled ? 'AI loading' : 'AI off';
  $('director-ai-status').textContent = message;
  $('director-ai-progress').hidden = aiLoadStarted === null;
  if (!aiEnabled) $('director-ai-progress').removeAttribute('value');
  updateModelDetail();
  updateDirectorClock();
  updateDirectorControls();
}

const MODEL_FALLBACK_MESSAGES = {
  ambiguous: 'AI is uncertain about these variations.',
  'invalid-response': 'The model returned an invalid choice. Using rules.',
  'worker-error': 'The local model encountered an error. Using rules.',
  'not-ready': 'The local model is unavailable. Using rules.',
  timeout: 'Local ranking timed out. Using rules.',
};

function selectedLocalModel() {
  return localModel($('director-model')?.value || undefined);
}

function updateModelDetail() {
  const model = selectedLocalModel();
  const detail = $('director-model-detail');
  if (detail) detail.textContent = `${model.description} ${model.downloadNotice} ${model.license}.`;
  $('planner-files-group').hidden = !model.localFiles;
  $('planner-model-card').hidden = model.id !== 'planner';
  const ready = aiEnabled && localSelector?.isReady;
  const button = $('director-enable');
  $('director-model-name').textContent = model.label;
  const size = model.id === 'planner' ? '179 MB' : model.localFiles ? '' : `${model.approxWebgpuDownloadMb}–${model.approxWasmDownloadMb} MB`;
  $('director-model-summary').textContent = ready ? (model.planner ? 'Ready to compose new designs from your brief.' : 'Ready to rank library compositions.')
    : aiEnabled ? 'First download may take a few minutes, depending on your connection. Library generation is still available.'
      : model.localFiles ? 'Choose model files in settings, then load them.' : `Optional local AI · ${size} first download. ${model.planner ? 'Enable it for AI-generated designs.' : 'Enable it for AI-ranked designs.'}`;
  button.textContent = ready ? 'Unload AI' : aiEnabled ? 'Cancel loading' : model.localFiles ? 'Load local model' : `Load local model · ${size}`;
  button.classList.remove('primary');
  button.classList.add('secondary');
}

function disableLocalAi(message = AI_NOTICE) {
  aiEnabled = false;
  aiReadyDetails = '';
  aiLoadJob += 1;
  if (directorRun?.ai) {
    invalidateDirection();
    clearContent($('director-result'));
    $('director-run-status').textContent = 'AI generation cancelled. Generate from the library or enable AI again.';
  }
  localSelector?.unload();
  displayAiStatus(message);
}

function changeLocalModel() {
  updateModelDetail();
  const message = `${selectedLocalModel().label} selected. Enable AI to load it.`;
  if (aiEnabled) disableLocalAi(message);
  else displayAiStatus(message);
}

async function toggleLocalAi() {
  if (aiEnabled) {
    disableLocalAi();
    return;
  }
  const model = selectedLocalModel();
  let files = null;
  if (model.localFiles) {
    try { files = validatePlannerFiles(selectedPlannerFiles($('planner-files').files)); }
    catch (error) { document.querySelector('.model-options').open = true; displayAiStatus(error.message); return; }
  }
  aiEnabled = true;
  aiReadyDetails = '';
  const loadJob = ++aiLoadJob;
  aiLoadStarted = performance.now();
  $('director-ai-progress').removeAttribute('value');
  displayAiStatus(`Loading ${model.label}…`);
  try {
    if (!localSelector) {
      const { LocalArtDirector } = await import('../../packages/local-art-director/index.js?v=20261222d');
      if (loadJob !== aiLoadJob || !aiEnabled) return;
      localSelector = new LocalArtDirector({
        onStatus: event => {
          if (!aiEnabled) return;
          const label = selectedLocalModel().label;
          if (event.status === 'ready') displayAiStatus(aiReadyDetails || `${label} ready · ${selectedLocalModel().planner ? 'composes from your brief' : 'compares new compositions'} in this browser`);
          else if (event.status === 'selecting') displayAiStatus(`${label} · ${selectedLocalModel().planner ? 'Writing a composition plan' : 'Ranking recipe candidates'} locally…`);
          else if (event.status === 'rules') displayAiStatus(MODEL_FALLBACK_MESSAGES[event.reason] || 'Local model unavailable · using rules');
        },
        onProgress: (percent, message) => {
          if (!aiEnabled || aiLoadStarted === null) return;
          $('director-ai-progress').value = Math.max(0, Math.min(100, percent));
          displayAiStatus(`${Math.round(percent)}% · ${message}`);
        },
        onError: message => {
          if (!aiEnabled) return;
          aiEnabled = false;
          aiReadyDetails = '';
          aiLoadJob += 1;
          updateModelDetail();
          displayAiStatus(`${selectedLocalModel().label} unavailable · ${message}`);
        },
      });
    }
    const info = await localSelector.load(model.id, files);
    if (loadJob === aiLoadJob && aiEnabled) {
      aiReadyDetails = `Ready · ${model.label} · ${info.device.toUpperCase()} (${info.dtype})`;
      displayAiStatus(aiReadyDetails);
    }
  } catch (error) {
    if (loadJob !== aiLoadJob || !aiEnabled) return;
    aiEnabled = false;
    aiReadyDetails = '';
    updateModelDetail();
    displayAiStatus(`${model.label} unavailable · ${error.message}`);
  }
}

function motifThumbs(tiles, refs = []) {
  const list = element('div', 'library-thumbs');
  for (const tile of tiles) {
    const ref = refs.find(item => item.motif_id === tile.id);
    const link = element('a', 'library-thumb');
    const url = new URL(location.pathname, location.href);
    url.searchParams.set('motif', tile.id);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    const shapes = motifFacets(tile.id);
    link.title = [tile.id, ...shapes].join(' · ');
    link.setAttribute('aria-label', `Open motif ${tile.id} in a new tab`);
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = ref && !demo ? new URL(motifForReference(tile, ref).assets.thumb.path, INDEX).href : motifThumbnail(tile);
    const label = tile.id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C');
    link.append(image, element('span', '', label));
    list.append(link);
  }
  return list;
}

function showLibraryMatches(study) {
  const panel = $('director-library');
  panel.replaceChildren();
  panel.hidden = false;
  const names = MORPHOLOGY_FACETS.filter(item => study.wanted.includes(item.id)).map(item => item.label).join(' · ');
  const label = names ? `${study.matching.length} matching motifs · ${names}` : `${study.matching.length} motifs available in the library`;
  panel.append(element('p', 'muted', label));
  // Show motifs used in different candidates as well as other available matches.
  const ids = [...new Set(study.candidates.flatMap(item => item.receipt.motifs.map(ref => ref.motif_id)))];
  const matches = [...ids.map(id => byId.get(id)), ...study.matching.filter(tile => !ids.includes(tile.id))].slice(0, 12);
  if (matches.length) panel.append(motifThumbs(matches));
}

function browseLibrary(facet = '') {
  $('motif-morphology').value = facet;
  $('motif-search').value = '';
  $('motif-group').value = '';
  $('motif-selected-only').checked = false;
  $('motif-symmetric-only').checked = false;
  motifPage = 0;
  buildMotifControls();
  if (mobileLayout()) selectTool('motifs');
  else { selectSidebar('motifs'); $('motifs-pane').scrollIntoView({ block: 'start' }); }
}

function updateMotifHint() {
  const facet = facetForPrompt($('director-prompt').value);
  const option = [...$('motif-morphology').options].find(option => option.value === facet);
  const control = $('director-find-motifs');
  control.hidden = !option;
  if (option) {
    control.dataset.facet = facet;
    const label = MORPHOLOGY_FACETS.find(item => item.id === facet).label.toLowerCase();
    control.textContent = `Find ${label} motifs`;
  }
  return option ? facet : null;
}

function fitLibraryReceipt(receipt, loaded, item, locks) {
  let repeatCell = compose(receipt, 'tile', loaded).repeatCell;
  const repairLocks = [...locks, ...(['dense', 'keep'].includes(item.spacingIntent) ? ['density', 'spacing'] : [])];
  for (let attempt = 0; attempt < 3 && !readableComposition(repeatCell, receipt.canvas, item.sizeIntent); attempt++) {
    receipt = sizeRepair(receipt, repairLocks, attempt);
    repeatCell = compose(receipt, 'tile', loaded).repeatCell;
  }
  return { receipt, repeatCell };
}

function directorCard(item, fromLibrary, stillCurrent) {
  const node = card(item, {
    loaded: item.loaded,
    subtitle: fromLibrary ? `${TEMPLATE_INFO[item.receipt.pattern.template || 'grid'].title} · ${palettes[selectedPalette(item.receipt)]?.label || 'Custom colors'} · main ≈ ${Math.round(item.sizes.median)} px` : changeSummary(current, item.receipt),
    onApply: async () => {
      const applied = await commitEdit(() => {
        if (!stillCurrent()) throw new Error('The pattern or brief has changed. Generate fresh art direction.');
        return item.receipt;
      }, { loaded: item.loaded, message: 'Applied art direction.', section: 'director-pane' });
      if (applied) {
        $('director-run-status').textContent = 'Pattern applied to your live preview.';
        $('director-prompt').focus({ preventScroll: true });
      }
    },
  });
  const motifs = element('div', 'card-motif-list');
  motifs.append(element('span', 'muted', `${item.receipt.motifs.length} library motifs · ${styleLabel(artworkStyle(item.receipt.motifs, byId))}`),
    motifThumbs(item.receipt.motifs.map(ref => byId.get(ref.motif_id)), item.receipt.motifs));
  const data = node.querySelector('.card-data');
  const actions = node.querySelector('.card-actions');
  data.insertBefore(motifs, actions);
  if (item.contrastWarning) data.insertBefore(element('p', 'contrast-warning', item.contrastWarning), actions);
  return node;
}

async function showPlannedComposition(brief, locks, stillCurrent, statusNode, result, cards, candidates, run) {
  if (directorRanking) {
    showRunStatus(run, 'Waiting for the previous AI request to finish…', candidates.length > 0);
    try { await directorRanking; } catch {}
  }
  if (!stillCurrent()) return;
  if (!aiEnabled || !localSelector?.isReady) { showRunStatus(run, 'AI unavailable. Library previews are ready.', candidates.length > 0); return; }
  showRunStatus(run, 'AI is writing your design. Usually 5–15 s on desktop; slower devices may take longer.', candidates.length > 0);
  const pending = localSelector.plan(brief);
  directorRanking = pending;
  try {
    const outcome = await pending;
    if (!stillCurrent()) return;
    if (!outcome.plan) {
      statusNode.textContent = candidates.length ? 'The local planner did not complete a valid plan. Choose a library preview.' : 'The local planner did not complete a valid plan. Try another brief.';
      showRunStatus(run, statusNode.textContent, candidates.length > 0);
      return;
    }
    const study = libraryDirections(current, brief, assetDetails, palettes, locks, receiptAttribution, collectionVersion, directorGeneration, outcome.plan);
    const item = study.candidates[0];
    if (!item) throw new Error(study.guidance || 'No matching collection artwork.');
    const prepared = await prepare(item.receipt);
    if (!stillCurrent()) return;
    const { receipt, repeatCell } = fitLibraryReceipt(prepared.receipt, prepared.loaded, item, locks);
    if (!readableComposition(repeatCell, receipt.canvas, item.sizeIntent)) throw new Error('The requested packing produced very small motifs.');
    compose(receipt, 'surface', prepared.loaded);
    const matching = candidates.find(candidate => JSON.stringify(candidate.receipt) === JSON.stringify(receipt));
    if (matching) {
      const node = cards.get(matching.id);
      node.querySelector('strong').textContent = item.title;
      result.insertBefore(node, cards.values().next().value ?? null);
    } else {
      const node = directorCard({ ...item, receipt, loaded: prepared.loaded, sizes: renderedMotifSizes(repeatCell) }, true, stillCurrent);
      result.insertBefore(node, cards.values().next().value ?? null);
    }
    statusNode.textContent = 'The local planner assembled a composition using your brief and verified collection motifs. Review and apply it when ready.';
    showRunStatus(run, 'AI design ready. View the results to review and apply a pattern.', true);
  } catch (error) {
    if (stillCurrent()) {
      statusNode.textContent = `The local plan could not be composed: ${error.message} ${candidates.length ? 'Choose a library preview.' : 'Try changing the brief.'}`;
      showRunStatus(run, `AI design could not be rendered. ${error.message}`, candidates.length > 0);
    }
  } finally {
    if (directorRanking === pending) directorRanking = null;
  }
}

async function renderDirection(event) {
  event.preventDefault();
  if (directorRun) return;
  const brief = $('director-prompt').value.trim();
  if (!brief) {
    $('director-run-status').textContent = 'Enter a design brief or choose an example.';
    $('director-run-elapsed').textContent = '';
    $('director-view-results').hidden = true;
    $('director-prompt').focus();
    return;
  }
  const run = { start: performance.now(), ai: aiEnabled && !!localSelector?.isReady && (directorIntent === 'compose' || !selectedLocalModel().planner) };
  directorRun = run;
  showRunStatus(run, 'Finding motifs and preparing previews…');
  updateDirectorControls();
  updateDirectorClock();
  try {
    await renderDirectionResults(brief, run);
  } catch (error) {
    showRunStatus(run, `Generation failed. ${error.message} Try again.`);
  } finally {
    if (directorRun === run) {
      $('director-run-elapsed').textContent = elapsed(run.start);
      directorRun = null;
      updateDirectorClock();
      updateDirectorControls();
    }
  }
}

async function renderDirectionResults(brief, run) {
  const submittedPrompt = ++directorPromptJob;
  directorJob += 1;
  clearContent($('director-result'));
  await editQueue.run(() => {});
  if (directorRun !== run || submittedPrompt !== directorPromptJob || brief !== $('director-prompt').value.trim()) return;
  const job = ++directorJob;
  const sourceRevision = revision;
  const stillCurrent = () => job === directorJob && sourceRevision === revision && submittedPrompt === directorPromptJob;
  const locks = activeLocks();
  const motifHint = updateMotifHint();
  const fromLibrary = directorIntent === 'compose';
  const analysis = fromLibrary ? {} : analyzeDirection(current, brief, palettes, locks);
  const { direction, recognized, guidance, advice } = analysis;
  const showAdvice = () => { if (advice) $('director-result').append(element('p', 'muted', advice)); };
  if (!brief || (!fromLibrary && (guidance || !direction))) {
    const message = guidance || (motifHint && !direction ? 'Browse matching motifs to choose the shapes you want in your pattern.' : recognized ? 'No changes for this direction with the current settings and locks.'
      : 'Try a color, layout, motif scale, spacing or mood such as “quiet indigo” or “small geometric repeat”. Existing locks may prevent some changes.');
    $('director-result').append(element('p', 'muted', message));
    showRunStatus(run, message);
    showAdvice();
    return;
  }
  const result = $('director-result');
  const progress = element('p', 'muted', fromLibrary ? 'Finding motifs and assembling new compositions…' : 'Preparing variations…');
  result.append(progress);
  let variations;
  let failedArtwork = 0;
  let firstFailure = '';
  try {
    if (fromLibrary) {
      const study = libraryDirections(current, brief, assetDetails, palettes, locks, receiptAttribution, collectionVersion, directorGeneration);
      showLibraryMatches(study);
      if (study.guidance) { progress.textContent = study.guidance; showRunStatus(run, study.guidance); return; }
      variations = study.candidates;
    } else variations = directionVariations(current, direction, locks);
  } catch (error) {
    progress.textContent = error.message;
    showRunStatus(run, error.message);
    return;
  }
  const signatures = new Set([JSON.stringify(current)]);
  const candidates = [];
  let constrainedSizes = 0;
  const preparations = fromLibrary ? await Promise.allSettled(variations.map(item => prepare(item.receipt))) : null;
  if (!stillCurrent()) return;
  for (const [index, item] of variations.entries()) {
    let receipt = item.receipt;
    try {
      if (preparations?.[index].status === 'rejected') throw preparations[index].reason;
      const prepared = fromLibrary ? preparations[index].value : { receipt: validated(receipt), loaded: assets };
      const loaded = prepared.loaded;
      receipt = prepared.receipt;
      let repeatCell;
      if (fromLibrary) ({ receipt, repeatCell } = fitLibraryReceipt(receipt, loaded, item, locks));
      else repeatCell = compose(receipt, 'tile', loaded).repeatCell;
      const colorOnly = !fromLibrary && changedFields(current, receipt).every(key => key === 'colors');
      if ((!fromLibrary && !matchesRenderedSizeIntent(previewRepeatCell, repeatCell, direction?.sizeIntent)) ||
          (!colorOnly && (fromLibrary || direction?.sizeIntent !== 'small') && !readableComposition(repeatCell, receipt.canvas, fromLibrary ? item.sizeIntent : null))) {
        constrainedSizes += 1;
        continue;
      }
      const signature = JSON.stringify(receipt);
      if (signatures.has(signature)) continue;
      compose(receipt, 'surface', loaded);
      signatures.add(signature);
      candidates.push({ ...item, receipt, loaded, sizes: renderedMotifSizes(repeatCell), contrastWarning: artworkContrastWarning(receipt.colors), id: String.fromCharCode(65 + candidates.length) });
    }
    catch (error) {
      failedArtwork += 1;
      firstFailure ||= error.message;
      continue;
    }
  }
  if (!stillCurrent()) return;
  progress.remove();
  if (!candidates.length) {
    if (fromLibrary && run.ai && aiEnabled && localSelector?.isReady && selectedLocalModel().planner) {
      const planningStatus = element('p', 'muted', 'The local planner is composing an alternative design.');
      result.append(planningStatus);
      await showPlannedComposition(brief, locks, stillCurrent, planningStatus, result, new Map(), [], run);
      return;
    }
    const message = constrainedSizes ? 'The repeat geometry limits your requested motif size. Try changing the spacing or template and request the size again.'
      : failedArtwork ? `Could not load or render the selected artwork. ${firstFailure} Retry this brief.` : 'No valid changes with these settings and locks. Try another brief or unlock a setting.';
    $('director-result').append(element('p', 'muted', message));
    showRunStatus(run, message);
    showAdvice();
    return;
  }
  showAdvice();
  if (constrainedSizes) result.append(element('p', 'muted', 'Repeat packing limited the available variations for your requested motif size.'));
  if (failedArtwork) result.append(element('p', 'muted', 'Some variants could not load their artwork. You can apply the verified previews or try new combinations.'));
  if (fromLibrary) {
    const note = element('p', 'muted', 'New compositions from verified collection artwork. Each preview includes the exact motifs used. ');
    const more = button('New combinations ↻', 'text-action', () => {
      directorGeneration += 1;
      $('director-form').requestSubmit();
    });
    more.dataset.directorCombinations = '';
    more.disabled = true;
    note.append(more);
    result.append(note);
  }
  const distinctDescriptions = new Set();
  const modelCandidates = candidates.map(item => ({
    id: item.id,
    summary: fromLibrary ? libraryCandidateSummary(item, item.sizes) : describeDirectionCandidate(item.receipt, current, styleLabel(artworkStyle(item.receipt.motifs, byId))),
  })).filter(item => {
    if (distinctDescriptions.has(item.summary)) return false;
    distinctDescriptions.add(item.summary);
    return true;
  });
  const plannerReady = run.ai && aiEnabled && localSelector?.isReady && selectedLocalModel().planner;
  const canPlan = fromLibrary && plannerReady;
  const canRank = run.ai && aiEnabled && localSelector?.isReady && !plannerReady && modelCandidates.length >= 2;
  let rankingStatus;
  if (canRank || canPlan) {
    rankingStatus = element('p', 'muted', canPlan ? 'The local planner is composing an additional design. You can apply any suggestion now.' : 'The local AI is ranking these recipes. You can apply any suggestion now.');
    result.append(rankingStatus);
  } else if (run.ai && aiEnabled && localSelector?.isReady && !plannerReady && candidates.length > 1) {
    displayAiStatus(aiReadyDetails);
    result.append(element('p', 'muted', 'These variations have similar visual descriptions. Compare the previews to choose.'));
  }
  const cards = new Map();
  for (const item of candidates) {
    const node = directorCard(item, fromLibrary, stillCurrent);
    cards.set(item.id, node);
    result.append(node);
  }
  if (canPlan) {
    await showPlannedComposition(brief, locks, stillCurrent, rankingStatus, result, cards, candidates, run);
    return;
  }
  if (!canRank) {
    showRunStatus(run, candidates.length === 1 ? 'Preview ready. Review and apply the pattern.' : `${candidates.length} previews ready. View the results to choose a pattern.`, true);
    return;
  }
  showRunStatus(run, 'Library previews ready. AI is comparing the designs…', true);

  // A previous ranking may continue after the user edits or applies a brief.
  // Keep the worker warm and show validated choices while waiting for it.
  const previous = directorRanking;
  if (previous) {
    rankingStatus.textContent = 'The model is finishing an earlier request. You can apply these suggestions now.';
    showRunStatus(run, 'Waiting for the previous AI request to finish…', true);
    try { await previous; } catch {}
    if (!stillCurrent()) return;
  }
  if (!stillCurrent()) return;
  if (!aiEnabled || !localSelector?.isReady) {
    rankingStatus.textContent = 'Local ranking unavailable; choose one of these suggestions.';
    showRunStatus(run, 'AI unavailable. Library previews are ready.', true);
    return;
  }
  rankingStatus.textContent = 'The local AI is ranking these recipes. You can apply any suggestion now.';
  const pending = localSelector.select({ brief, candidates: modelCandidates, fallbackId: modelCandidates[0].id });
  directorRanking = pending;
  let choice;
  try { choice = await pending; }
  catch (error) {
    if (stillCurrent()) displayAiStatus(`Local ranking failed · using rules. ${error.message}`);
  } finally {
    if (directorRanking === pending) directorRanking = null;
  }
  if (!stillCurrent()) return;
  if (choice?.mode === 'local-ai' && cards.has(choice.id)) {
    const preferred = cards.get(choice.id);
    preferred.querySelector('strong').textContent += ' · AI pick';
    const first = cards.values().next().value;
    if (preferred !== first) {
      const focused = document.activeElement;
      result.insertBefore(preferred, first);
      if (preferred.contains(focused)) focused.focus({ preventScroll: true });
    }
    rankingStatus.textContent = 'Local AI selected a preferred recipe. Review these variants before applying.';
    showRunStatus(run, 'AI comparison ready. View the results to choose a pattern.', true);
  } else if (choice?.reason === 'ambiguous') {
    rankingStatus.textContent = 'AI uncertain — choose a proposed variation.';
    showRunStatus(run, 'AI was uncertain. Library previews are ready.', true);
  } else {
    rankingStatus.textContent = 'Local ranking unavailable; showing the validated suggestions.';
    showRunStatus(run, 'AI unavailable. Library previews are ready.', true);
  }
}

function download(filename, content, mimeType) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let printPreviewFrame = 0;
let printBusy = false;
function printPage() {
  const layout = printLayout($('print-paper').value, $('print-margin').value);
  const receipt = surfaceReceipt(validated(current), layout.size);
  const options = { transparentBackground: $('export-transparent').checked, blackAndWhite };
  const page = printPageSvg(compose(receipt, 'surface', null, options), layout);
  return { layout, receipt, options, page };
}

function schedulePrintPreview() {
  if (!$('print-pdf-details')?.open || printPreviewFrame) return;
  printPreviewFrame = requestAnimationFrame(() => {
    printPreviewFrame = 0;
    if (!$('print-pdf-details').open || !current) return;
    try {
      const { layout, page } = printPage();
      assignSvg($('print-page-image'), page.svg);
      $('print-page-image').hidden = false;
      $('print-margin-error').textContent = '';
      $('print-margin').removeAttribute('aria-invalid');
      $('export-print-pdf').disabled = printBusy;
      $('print-page-note').textContent = `${layout.size.label} · ${Number(layout.contentWidth.toFixed(2))} × ${Number(layout.contentHeight.toFixed(2))} mm printable area · 300 dpi`;
    } catch (error) {
      revokeImage($('print-page-image'));
      $('print-page-image').hidden = true;
      $('print-margin-error').textContent = error.message;
      $('print-margin').setAttribute('aria-invalid', 'true');
      $('print-page-note').textContent = '';
      $('export-print-pdf').disabled = true;
    }
  });
}

async function exportPrintPdf() {
  if (printBusy) return;
  printBusy = true;
  const button = $('export-print-pdf');
  button.disabled = true;
  button.textContent = 'Preparing PDF…';
  $('print-pdf-status').textContent = 'Rendering the page locally at 300 dpi…';
  try {
    await editQueue.run(() => {});
    const { layout, receipt, options, page } = printPage();
    const blob = await makePrintPdf(page, receipt, layout, { ...options, dpi: 300 });
    const stem = exportStem(receipt, 'print', { ...options, size: layout.size });
    download(`${stem}.pdf`, blob, 'application/pdf');
    $('print-pdf-status').textContent = 'PDF downloaded. Print at actual size for the selected margins.';
  } catch (error) {
    $('print-pdf-status').textContent = `PDF could not be downloaded. ${error.message}`;
  } finally {
    printBusy = false;
    button.textContent = 'Download print PDF';
    schedulePrintPreview();
  }
}

function refreshExportOptions() {
  if (!current) return;
  const size = getSurfaceSize($('export-size').value);
  const { width, height } = size || current.canvas;
  $('export-size-note').textContent = `${width} × ${height} px${size?.dpi ? ' · 300 dpi PNG · physical-size SVG' : ''}`;
  $('sheet-scope').options[0].textContent = `Current selection (${current.motifs.length})`;
  $('sheet-scope').options[1].textContent = `Entire collection (${assetDetails.length})`;
}

function populateExportSizes() {
  for (const group of SURFACE_SIZES) {
    const options = document.createElement('optgroup');
    options.label = group.label;
    for (const size of group.sizes) {
      const option = new Option(`${size.label} · ${size.width} × ${size.height}`, size.id);
      options.append(option);
    }
    $('export-size').append(options);
  }
}

function exportSettings(selectedMode) {
  return { blackAndWhite, transparentBackground: $('export-transparent').checked, size: selectedMode === 'surface' ? getSurfaceSize($('export-size').value) : null };
}

function exportStem(receipt, selectedMode, { transparentBackground, size, blackAndWhite }) {
  const style = dnaArtwork ? 'dna' : artworkStyle(receipt.motifs, byId);
  return `sekka-${receipt.seed}${style === 'historical' ? '' : '-' + style}-${selectedMode}${size ? '-' + size.id : ''}${blackAndWhite ? '-black-white' : ''}${transparentBackground ? '-transparent' : ''}`;
}

function rememberExport(manifest, stem) {
  lastExportManifest = { json: JSON.stringify(manifest, null, 2), filename: `${stem}.export.json` };
  $('export-manifest').disabled = false;
  $('export-manifest-status').textContent = `Settings saved for the last completed ${manifest.export.format.toUpperCase()} export.`;
}

function exportSvg(selectedMode, settings) {
  try {
    const { transparentBackground, size, blackAndWhite } = settings;
    const editable = validated(current);
    const manifest = exportManifest(editable, { mode: selectedMode, size: size?.id ?? null, format: 'svg', transparentBackground, blackAndWhite });
    const receipt = surfaceReceipt(editable, size);
    const result = compose(receipt, selectedMode, null, { transparentBackground, blackAndWhite });
    const stem = exportStem(receipt, selectedMode, settings);
    download(`${stem}.svg`, printSvg(result, size), 'image/svg+xml');
    rememberExport(manifest, stem);
    status(`${selectedMode === 'tile' ? 'Repeat tile' : 'Surface'} SVG downloaded${transparentBackground ? ' with transparent background' : ''}${size ? ' · ' + size.label : ''}.`, false, 'export-pane');
  } catch (error) { status(error.message, true, 'export-pane'); }
}

async function exportPng(selectedMode) {
  const settings = exportSettings(selectedMode);
  const { transparentBackground, size, blackAndWhite } = settings;
  const buttons = [$('export-tile-png'), $('export-surface-png'), $('export-sheet-svg'), $('export-sheet-png')];
  const selected = $(`export-${selectedMode}-png`);
  const label = selected.textContent;
  for (const button of buttons) button.disabled = true;
  selected.textContent = 'Preparing PNG…';
  selected.setAttribute('aria-busy', 'true');
  status('Rendering PNG locally…', false, 'export-pane');
  try {
    await enqueueEdit(async () => {
      const editable = validated(current);
      const manifest = exportManifest(editable, { mode: selectedMode, size: size?.id ?? null, format: 'png', transparentBackground, blackAndWhite });
      const receipt = surfaceReceipt(editable, size);
      const result = compose(receipt, selectedMode, null, { transparentBackground, blackAndWhite });
      const { blob, width, height } = await rasterizePatternPng(result, receipt, { transparentBackground, blackAndWhite, dpi: size?.dpi });
      const stem = exportStem(receipt, selectedMode, settings);
      download(`${stem}.png`, blob, 'image/png');
      rememberExport(manifest, stem);
      status(`${selectedMode === 'tile' ? 'Repeat tile' : 'Surface'} PNG downloaded${transparentBackground ? ' with transparent background' : ''} (${width} × ${height} px).`, false, 'export-pane');
    }, 'export-pane');
  } finally {
    for (const button of buttons) button.disabled = false;
    selected.textContent = label;
    selected.removeAttribute('aria-busy');
  }
}

async function exportMotifSheet(format) {
  const scope = $('sheet-scope').value;
  const labels = $('sheet-labels').checked;
  const transparent = $('export-transparent').checked;
  const buttons = [$('export-tile-png'), $('export-surface-png'), $('export-sheet-svg'), $('export-sheet-png')];
  const button = $(`export-sheet-${format}`), label = button.textContent;
  buttons.forEach(control => { control.disabled = true; });
  button.textContent = 'Preparing sheet…';
  button.setAttribute('aria-busy', 'true');
  status('Preparing motif sheet…', false, 'export-pane');
  try {
    const receipt = await enqueueEdit(() => validated(current), 'export-pane');
    if (!receipt) return;
    const sheet = motifSheetMetadata(receipt, byId, scope, labels, transparent, { demo, collectionRelease: collectionVersion });
    const descriptors = sheet.motifs.map(ref => motifForReference(byId.get(ref.motif_id), ref));
    const loaded = await loadSheetArtwork(descriptors, scope);
    status(`Composing ${sheet.motifs.length} unique motifs…`, false, 'export-pane');
    await new Promise(resolve => setTimeout(resolve, 0));
    const result = composeMotifSheet(sheet, loaded);
    const stem = `sekka-motif-sheet-${scope}-${sheet.motifs.length}${transparent ? '-transparent' : ''}`;
    if (format === 'svg') download(`${stem}.svg`, result.svg, 'image/svg+xml');
    else {
      status('Rendering motif sheet PNG locally…', false, 'export-pane');
      const { blob } = await rasterizePatternPng(result, result.metadata, { transparentBackground: transparent, metadataKeyword: 'Sekka Motif Sheet' });
      download(`${stem}.png`, blob, 'image/png');
    }
    status(`${sheet.motifs.length} unique motifs · ${format.toUpperCase()} sheet downloaded${transparent ? ' with transparent background' : ''}.`, false, 'export-pane');
  } catch (error) { status(error.message, true, 'export-pane'); }
  finally {
    buttons.forEach(control => { control.disabled = false; });
    button.textContent = label;
    button.removeAttribute('aria-busy');
  }
}

async function loadSheetArtwork(descriptors, scope) {
  let packed = null;
  if (scope === 'collection' && !demo && typeof DecompressionStream !== 'undefined') {
    const style = descriptors.every(motif => motif.artworkStyle === 'clean') ? 'clean' : 'historical';
    status('Downloading the verified motif collection…', false, 'export-pane');
    const url = new URL(`sheet-packs/${style}.svgpack.gz`, INDEX);
    url.searchParams.set('release', collectionVersion);
    const response = await fetchLocal(url, 60000);
    if (response.ok) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      const isGzip = bytes[0] === 31 && bytes[1] === 139;
      packed = isGzip ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : bytes;
      if (packed.byteLength !== descriptors.reduce((sum, motif) => sum + motif.assets.svg.bytes, 0)) throw new Error('Collection pack size mismatch.');
    } else if (response.status !== 404) throw new Error('Could not download the verified motif collection.');
  }
  const loaded = [];
  let cursor = 0;
  for (let offset = 0; offset < descriptors.length; offset += 4) {
    const batch = descriptors.slice(offset, offset + 4);
    loaded.push(...await Promise.all(batch.map(motif => {
      if (!packed) return cache.get(motif);
      const end = cursor + motif.assets.svg.bytes;
      const bytes = packed.subarray(cursor, end);
      cursor = end;
      return verifyMotifBytes(motif, bytes);
    })));
    if (offset % 20 === 0 || loaded.length === descriptors.length) status(`Loading verified motifs · ${loaded.length} / ${descriptors.length}`, false, 'export-pane');
  }
  return loaded;
}

function openRemix(input = '') {
  remixJob += 1;
  $('remix-input').value = input;
  $('remix-message').textContent = '';
  clearContent($('remix-result'));
  if (!$('remix-dialog').open) $('remix-dialog').showModal();
}

async function previewRemix() {
  const job = ++remixJob;
  clearContent($('remix-result'));
  $('remix-message').textContent = '';
  try {
    const receipt = validated(decodeRemix($('remix-input').value));
    const { loaded } = await prepare(receipt);
    if (job !== remixJob || !$('remix-dialog').open) return;
    compose(receipt, 'surface', loaded);
    compose(receipt, 'tile', loaded);
    $('remix-result').append(card({ title: 'Imported pattern', receipt }, {
      loaded,
      subtitle: changeSummary(current, receipt) || 'Matches the current pattern',
      onApply: async () => {
        if (await commitEdit(receipt, { loaded, message: 'Applied remixed recipe.', section: 'export-pane' })) {
          $('remix-dialog').close();
          if (location.hash.startsWith('#recipe=')) {
            const url = consumeDesignRequest(location.href);
            window.history.replaceState(null, '', url.pathname + url.search);
          }
        }
      },
    }));
  } catch (error) { if (job === remixJob) $('remix-message').textContent = `Cannot import: ${error.message}`; }
}

const mobileLayout = () => matchMedia('(max-width: 740px)').matches;

function selectSidebar(view) {
  $('studio').dataset.sidebar = view;
  for (const control of document.querySelectorAll('button[data-sidebar]')) control.setAttribute('aria-pressed', String(control.dataset.sidebar === view));
}

function selectTool(tool, { view = $('studio').dataset.createView, scroll = true } = {}) {
  $('studio').dataset.tool = tool;
  $('studio').dataset.createView = view;
  for (const control of document.querySelectorAll('button[data-tool]')) control.setAttribute('aria-pressed', String(control.dataset.tool === tool));
  for (const control of document.querySelectorAll('button[data-create-view]')) control.setAttribute('aria-pressed', String(control.dataset.createView === view));
  if (tool === 'motifs' || tool === 'create') selectSidebar(tool);
  if (scroll) {
    const panel = { create: view === 'library' ? 'exploration-pane' : 'create-pane', motifs: 'motifs-pane', ai: 'director-pane', export: 'export-pane' }[tool];
    $(panel).scrollIntoView({ block: 'start' });
  }
}

function showFullPreview() {
  $('preview-panel').scrollIntoView({ block: 'start' });
  $(`mode-${mode}`).focus({ preventScroll: true });
}

function observeWorkbench() {
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      $('studio').dataset.previewVisible = String(entry.intersectionRatio >= 0.45);
    }, { threshold: [0.45] });
    observer.observe($('preview-stage'));
  } else {
    $('studio').dataset.previewVisible = 'false';
  }
  // When the on-screen keyboard reduces the visual viewport, leave room for typing.
  const updateKeyboard = () => {
    const editingText = document.activeElement?.matches('textarea,input[type=search],input[type=number],input[type=text]');
    const keyboardOpen = mobileLayout() && editingText && window.visualViewport && window.innerHeight - window.visualViewport.height > 100;
    document.body.classList.toggle('keyboard-open', !!keyboardOpen);
  };
  window.visualViewport?.addEventListener('resize', updateKeyboard);
  document.addEventListener('focusin', updateKeyboard);
  document.addEventListener('focusout', () => requestAnimationFrame(updateKeyboard));
}

function addListeners() {
  populateExportSizes();
  $('print-pdf-details').addEventListener('toggle', schedulePrintPreview);
  $('print-paper').addEventListener('change', schedulePrintPreview);
  $('print-margin').addEventListener('input', schedulePrintPreview);
  $('export-transparent').addEventListener('change', schedulePrintPreview);
  $('export-print-pdf').addEventListener('click', exportPrintPdf);
  $('export-size').addEventListener('change', refreshExportOptions);
  document.querySelector('.snow-link').addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const url = event.currentTarget.href;
    enqueueEdit(() => location.assign(url));
  });
  document.querySelector('.brand').addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.scrollTo({ top: 0 });
  });
  for (const control of document.querySelectorAll('button[data-sidebar]')) control.addEventListener('click', () => selectSidebar(control.dataset.sidebar));
  for (const control of document.querySelectorAll('button[data-tool]')) control.addEventListener('click', () => selectTool(control.dataset.tool));
  for (const control of document.querySelectorAll('button[data-create-view]')) control.addEventListener('click', () => selectTool('create', { view: control.dataset.createView }));
  $('preview-jump').addEventListener('click', showFullPreview);
  $('desktop-preview-jump').addEventListener('click', showFullPreview);
  $('open-export').addEventListener('click', () => mobileLayout() ? selectTool('export') : $('export-pane').scrollIntoView({ block: 'start' }));
  $('open-director').addEventListener('click', () => {
    if (mobileLayout()) selectTool('ai');
    else $('director-pane').scrollIntoView({ block: 'start' });
    $('director-prompt').focus({ preventScroll: true });
  });
  for (const control of $('artwork-style').querySelectorAll('[data-style]')) control.addEventListener('click', () => changeArtworkStyle(control.dataset.style));
  for (const node of $('layouts').children) node.addEventListener('click', () => {
    if (SUPPORTED_LAYOUTS.includes(node.dataset.layout)) commitEdit(base => propose(base, { pattern: { layout: node.dataset.layout } }));
  });
  $('template').addEventListener('change', event => {
    const value = event.target.value;
    if (SUPPORTED_TEMPLATES.includes(value)) commitEdit(base => propose(base, { pattern: { template: value } }));
  });
  $('hero-motif').addEventListener('change', event => {
    const value = event.target.value;
    commitEdit(base => {
      const main = base.motifs.find(ref => ref.motif_id === value);
      if (!main || main === base.motifs[0]) return null;
      const motifs = [main, ...base.motifs.filter(ref => ref !== main)];
      return { ...copy(base), motifs, attribution: receiptAttribution(motifs) };
    }, { message: 'Main motif updated.', section: 'create-pane' });
  });
  $('distribution').addEventListener('change', event => {
    const value = event.target.value;
    if (SUPPORTED_DISTRIBUTIONS.includes(value)) commitEdit(base => propose(base, { pattern: { distribution: value } }));
  });
  $('palette').addEventListener('change', event => { const palette = palettes[event.target.value]; if (palette) commitEdit(base => propose(base, { colors: paletteColors(palette) })); });
  for (const input of document.querySelectorAll('[data-pattern]')) {
    const key = input.dataset.pattern;
    let keyActive = false;
    input.addEventListener('input', () => sliderEdits.input(key, Number(input.value)));
    input.addEventListener('pointerdown', () => sliderEdits.finish(key));
    input.addEventListener('pointerup', () => sliderEdits.finish(key));
    input.addEventListener('pointercancel', () => sliderEdits.finish(key));
    input.addEventListener('change', () => { if (!keyActive) sliderEdits.finish(key); });
    input.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return;
      if (!keyActive) sliderEdits.finish(key);
      keyActive = true;
    });
    const endKeys = () => { keyActive = false; sliderEdits.finish(key); };
    input.addEventListener('keyup', endKeys);
    input.addEventListener('blur', endKeys);
  }
  for (const control of document.querySelectorAll('[data-randomness]')) control.addEventListener('click', () => {
    commitEdit(base => propose(base, { pattern: RANDOMNESS[control.dataset.randomness] }));
  });
  $('seed').addEventListener('change', () => { const seed = Number($('seed').value); commitEdit(base => ({ ...copy(base), seed })); });
  $('shuffle-seed').addEventListener('click', () => { const seed = crypto.getRandomValues(new Uint32Array(1))[0]; commitEdit(base => ({ ...copy(base), seed })); });
  for (const key of ['width', 'height']) $(key).addEventListener('change', () => { const value = Number($(key).value); commitEdit(base => ({ ...copy(base), canvas: { ...base.canvas, [key]: value } })); });
  $('reset').addEventListener('click', () => commitPrepared(baseline, { message: 'Reset to the initial design.', section: 'create-pane' }));
  $('undo').addEventListener('click', undo);
  $('mobile-undo').addEventListener('click', undo);
  $('desktop-undo').addEventListener('click', undo);
  $('motif-search').addEventListener('input', () => { motifPage = 0; buildMotifControls(); });
  $('motif-symmetric-only').addEventListener('change', () => { motifPage = 0; buildMotifControls(); });
  $('motif-group').addEventListener('change', () => { motifPage = 0; buildMotifControls(); });
  $('motif-morphology').addEventListener('change', () => { motifPage = 0; buildMotifControls(); });
  $('motif-selected-only').addEventListener('change', () => { motifPage = 0; buildMotifControls(); });
  $('motif-prev').addEventListener('click', () => { motifPage = Math.max(0, motifPage - 1); buildMotifControls(); });
  $('motif-next').addEventListener('click', () => { motifPage++; buildMotifControls(); });
  $('remix-input').addEventListener('input', () => { remixJob++; clearContent($('remix-result')); });
  $('black-white-print').addEventListener('change', event => { blackAndWhite = event.target.checked; renderMain(); });
  for (const selectedMode of ['surface', 'tile']) $(`mode-${selectedMode}`).addEventListener('click', () => { mode = selectedMode; renderMain(); });
  for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  document.querySelector('.tab-list').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = [...document.querySelectorAll('[data-tab]:not([hidden])')];
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    selectTab(next.dataset.tab);
    next.focus();
  });
  $('preset-filter').addEventListener('change', event => {
    presetFilter = event.target.value;
    presetPage = 0;
    $('print-preset-help').hidden = presetFilter !== 'bw-print';
    renderPresets();
  });
  $('preset-prev').addEventListener('click', () => { presetPage = Math.max(0, presetPage - 1); renderPresets(); });
  $('preset-next').addEventListener('click', () => { presetPage++; renderPresets(); });
  $('browse-presets').addEventListener('click', () => {
    selectTab('presets');
    if (mobileLayout()) selectTool('create', { view: 'library' });
    else $('exploration-pane').scrollIntoView({ block: 'start' });
  });
  for (const lock of document.querySelectorAll('.locks input')) lock.addEventListener('change', () => { invalidateDirection(); clearContent($('director-result')); renderSafari(); });
  $('safari-refresh').addEventListener('click', () => { batch += 1; renderSafari(); });
  $('director-form').addEventListener('submit', renderDirection);
  $('director-view-results').addEventListener('click', () => {
    const first = $('director-result').querySelector('.pattern-card');
    (first || $('director-result')).scrollIntoView({ block: 'start' });
  });
  for (const control of document.querySelectorAll('[data-director-intent]')) control.addEventListener('click', () => {
    directorIntent = control.dataset.directorIntent;
    for (const button of document.querySelectorAll('[data-director-intent]')) button.setAttribute('aria-pressed', String(button === control));
    directorPromptJob += 1;
    invalidateDirection();
    clearContent($('director-result'));
    $('director-library').hidden = true;
    if (directorIntent === 'refine' && aiEnabled && localSelector?.isReady && selectedLocalModel().planner) {
      $('director-run-status').textContent = 'Refinements adjust your current design. Choose Create from library for a new AI design.';
    }
  });
  $('director-prompt').addEventListener('input', () => {
    directorGeneration = 0;
    directorPromptJob += 1;
    invalidateDirection();
    clearContent($('director-result'));
    $('director-library').hidden = true;
    updateMotifHint();
  });
  $('director-find-motifs').addEventListener('click', event => browseLibrary(event.currentTarget.dataset.facet));
  $('director-browse-all').addEventListener('click', () => browseLibrary());
  $('enlarge-motifs').addEventListener('click', () => commitEdit(base => {
    let receipt = base;
    for (let attempt = 0; attempt < 4; attempt++) {
      receipt = sizeRepair(receipt, [], attempt);
      if (readableComposition(compose(receipt, 'tile').repeatCell, receipt.canvas)) break;
    }
    return receipt;
  }, { message: 'Increased motif size for this repeat.', section: 'create-pane' }));
  for (const button of document.querySelectorAll('[data-director-prompt]')) button.addEventListener('click', () => {
    directorGeneration = 0;
    $('director-prompt').value = button.dataset.directorPrompt;
    $('director-form').requestSubmit();
  });
  for (const button of document.querySelectorAll('[data-copy-agent-prompt]')) button.addEventListener('click', async () => {
    const prompt = $(button.dataset.copyAgentPrompt);
    const feedback = button.closest('.agent-prompt').querySelector('.agent-copy-feedback');
    try {
      await navigator.clipboard.writeText(prompt.value);
      feedback.textContent = 'Copied. Paste this prompt into your agent.';
    } catch {
      prompt.closest('details').open = true;
      prompt.focus();
      prompt.select();
      feedback.textContent = 'Prompt selected. Copy it using your browser or keyboard.';
    }
  });
  $('director-enable').addEventListener('click', toggleLocalAi);
  $('director-model')?.addEventListener('change', changeLocalModel);
  $('planner-files').addEventListener('change', () => {
    if (aiEnabled) disableLocalAi('Model folder changed. Load the selected files.');
  });
  updateModelDetail();
  updateDirectorControls();
  $('save-history').addEventListener('click', () => enqueueEdit(() => saveHistory('export-pane'), 'export-pane'));
  $('save-history-secondary').addEventListener('click', () => enqueueEdit(() => saveHistory('exploration-pane'), 'exploration-pane'));
  for (const mode of ['tile', 'surface']) $('export-' + mode).addEventListener('click', () => {
    const settings = exportSettings(mode);
    enqueueEdit(() => exportSvg(mode, settings), 'export-pane');
  });
  $('export-tile-png').addEventListener('click', () => exportPng('tile'));
  $('export-surface-png').addEventListener('click', () => exportPng('surface'));
  for (const format of ['svg', 'png']) $(`export-sheet-${format}`).addEventListener('click', () => exportMotifSheet(format));
  $('export-manifest').addEventListener('click', () => {
    if (!lastExportManifest) return;
    try {
      download(lastExportManifest.filename, lastExportManifest.json, 'application/json');
      status('Export manifest downloaded.', false, 'export-pane');
    } catch (error) { status(error.message, true, 'export-pane'); }
  });
  $('export-recipe').addEventListener('click', () => enqueueEdit(() => {
    download(`sekka-${current.seed}-recipe.json`, JSON.stringify(validated(current), null, 2), 'application/json');
    status('Recipe JSON downloaded.', false, 'export-pane');
  }, 'export-pane'));
  $('remix-preview').addEventListener('click', previewRemix);
  $('copy-link').addEventListener('click', async () => {
    await editQueue.run(() => {});
    const url = new URL(location.href);
    url.hash = `recipe=${encodeRemix(validated(current))}`;
    try { await navigator.clipboard.writeText(url.href); $('remix-message').textContent = 'Current remix link copied.'; }
    catch { $('remix-input').value = url.href; $('remix-input').select(); $('remix-message').textContent = 'Select and copy the remix link above.'; }
  });
}

$('remix-open').addEventListener('click', () => openRemix());
$('remix-dialog').addEventListener('close', () => { remixJob += 1; });

async function start() {
  try {
    if (!crypto.subtle) throw new Error('Open the studio on localhost to verify artwork hashes.');
    const indexResponse = await fetchLocal(INDEX);
    if (indexResponse.status === 404) {
      demo = true;
      const manifest = await getJson(new URL('manifest.json', CROP));
      attribution = manifest.attribution;
      collectionVersion = '0.0.0-demo';
      assetDetails = await Promise.all(LEGACY_STEMS.map(async stem => {
        const legacy = manifest.tiles.find(tile => tile.stem === stem && tile.quality === 'ok');
        if (!legacy) throw new Error('The two demo motifs are unavailable.');
        const asset = await readMotif(legacy);
        return { id: asset.motif_id, legacy, group: 'Demo', labels: [], assets: { svg: { sha256: asset.artifact_sha256 } } };
      }));
      $('collection-note').textContent = 'Demo collection · 2 legacy motifs';
    } else {
      if (!indexResponse.ok) throw new Error('Could not load the collection index.');
      const index = validateIndex(await indexResponse.json(), INDEX);
      collectionVersion = index.version;
      compatibleReleases = index.compatibleReleases;
      assetDetails = index.motifs;
      $('collection-note').textContent = `Verified collection · ${assetDetails.length} motifs`;
    }
    byId = new Map(assetDetails.map(m => [m.id, m]));
    $('director-browse-all').textContent = `Browse all ${assetDetails.length} motifs`;
    curatedPresets = demo ? [] : availablePresets(byId);
    $('preset-tab').hidden = !curatedPresets.length;
    $('browse-presets').hidden = !curatedPresets.length;
    const paletteData = await getJson(new URL('../../public_assets/palettes.json', import.meta.url));
    palettes = localPaletteData(paletteData);
    if (!palettes.edo_classic_indigo) throw new Error('The initial palette is unavailable.');
    for (const group of [...new Set(assetDetails.map(m => m.group).filter(g => typeof g === 'string'))].sort()) {
      const option = element('option', '', group);
      option.value = group;
      $('motif-group').append(option);
    }
    for (const facet of MORPHOLOGY_FACETS) {
      const count = assetDetails.filter(motif => motifFacets(motif.id).includes(facet.id)).length;
      if (!count) continue;
      const option = element('option', '', `${facet.label} · ${facet.ja} (${count})`);
      option.value = facet.id;
      $('motif-morphology').append(option);
    }
    $('motif-facet').hidden = $('motif-morphology').options.length === 1;
    const params = new URLSearchParams(location.search);
    const hasDNA = params.has('dna');
    let dnaError = '';
    if (hasDNA) {
      try {
        if (demo || params.getAll('dna').length !== 1 || [...params.keys()].some(key => key !== 'dna') || location.hash) {
          throw new Error('Use a Crystal DNA link with one code and no other design inputs.');
        }
        const [dna, studioDNA] = await Promise.all([
          import('../crystal-explorer/dna.mjs'), import('./dna-studio.mjs'),
        ]);
        const artwork = await studioDNA.createDNAArtwork(params.get('dna'), byId, dna);
        dnaArtwork = { ...artwork, validate: receipt => studioDNA.validateDNAReceipt(receipt, artwork) };
      } catch (error) { dnaError = `Could not open Crystal DNA. ${error.message}`; }
    }
    const initial = demo ? assetDetails : assetDetails.slice(0, 2);
    const refs = dnaArtwork ? [dnaArtwork.ref] : initial.map(m => ({ motif_id: m.id, artifact_sha256: m.assets.svg.sha256 }));
    const receipt = dnaArtwork ? createReceipt(refs, palettes.edo_classic_indigo, dnaArtwork.attribution, COMPOSER_VERSION) :
      curatedPresets.length ? presetReceipt(curatedPresets[0], byId, collectionVersion) :
      createReceipt(refs, palettes.edo_classic_indigo, receiptAttribution(refs), COMPOSER_VERSION);
    receipt.collection_release = dnaArtwork?.release || collectionVersion;
    if (dnaArtwork) {
      receipt.canvas = { width: 720, height: 540 };
      Object.assign(receipt.pattern, { scale: 1.05, density: 0.7, spacing: 16 });
      document.body.classList.add('dna-mode');
      document.querySelector('.intro-copy').textContent = 'Edit this modern composition and download SVG or PNG to keep your session changes.';
      const explorerLink = document.querySelector('.history-links a[href="../crystal-explorer/"]');
      explorerLink.href = '../crystal-explorer/?parts=' + encodeURIComponent(params.get('dna')) + '#dna';
      $('draft-status').textContent = 'Crystal DNA edits last for this session. Download SVG or PNG to keep the result.';
      $('open-export').textContent = 'Download';
      $('export-title').textContent = 'Download';
    }
    baseline = copy(receipt);
    let validRemix = false;
    if (!hasDNA && location.hash.startsWith('#recipe=')) {
      try { validated(decodeRemix(location.hash)); validRemix = true; } catch {}
    }
    const request = hasDNA ? null : requestedDesign(location.search, curatedPresets, byId, validRemix);
    let prepared;
    let initialMessage = dnaError;
    let requestApplied = false;
    let restoredApplied = false;
    if (request?.item) {
      try {
        const items = request.kind === 'selection' ? request.item : request.kind === 'motif' ? [request.item] : [];
        const refs = items.map(item => referenceForStyle(item, request.style || 'historical'));
        const requestedReceipt = request.kind === 'preset' ? presetReceipt(request.item, byId, collectionVersion) :
          createReceipt(refs, palettes.edo_classic_indigo, receiptAttribution(refs), COMPOSER_VERSION);
        requestedReceipt.collection_release = collectionVersion;
        prepared = await prepare(requestedReceipt);
        compose(prepared.receipt, 'surface', prepared.loaded);
        compose(prepared.receipt, 'tile', prepared.loaded);
        requestApplied = true;
        initialMessage = request.kind === 'selection' ? `Opened a pattern with ${refs.length} selected crystals.` :
          request.kind === 'preset' ? `Opened ${request.item.title}.` : `Opened motif ${request.id}.`;
      } catch (error) { prepared = null; initialMessage = `Could not open the requested ${request.kind}. ${error.message}`; }
    } else if (request) {
      initialMessage = `The requested ${request.kind} is unavailable. Opened your current design instead.`;
    }
    let restored = null;
    if (!prepared && !hasDNA) {
      restored = readDraft(storage(), [draftKey(), ...(!demo ? compatibleReleases.map(draftKey) : [])], validated);
      if (restored) {
        try {
          prepared = await prepare(restored.receipt);
          compose(prepared.receipt, 'surface', prepared.loaded);
          compose(prepared.receipt, 'tile', prepared.loaded);
          restoredApplied = true;
          initialMessage ||= 'Restored your current design.';
        } catch { prepared = null; initialMessage ||= 'Could not restore the saved draft. Opened the initial design.'; }
      }
    }
    prepared ||= await prepare(receipt);
    assets = prepared.loaded;
    current = prepared.receipt;
    if (requestApplied) {
      if (persistDraft()) consumeRequest();
    } else if (restoredApplied) {
      persistDraft();
    } else if (!storage()) {
      $('draft-status').textContent = 'Browser storage is unavailable. Download a recipe to keep this design.';
    }
    if (!dnaArtwork) buildMotifControls();
    else persistDraft();
    buildPaletteControls();
    history = loadHistory();
    $('history-count').textContent = history.length;
    refreshControls();
    renderMain();
    const openedPreset = curatedPresets.find(preset => matchesPreset(current, preset));
    if (openedPreset?.collection === 'bw-print') {
      presetFilter = 'bw-print';
      $('preset-filter').value = presetFilter;
      $('print-preset-help').hidden = false;
    }
    const matchingPreset = filteredPresets().findIndex(preset => matchesPreset(current, preset));
    if (matchingPreset >= 0) presetPage = Math.floor(matchingPreset / PRESET_PAGE_SIZE);
    if (!dnaArtwork) selectTab(curatedPresets.length ? 'presets' : 'safari');
    addListeners();
    observeWorkbench();
    $('studio').inert = false;
    for (const id of ['save-history', 'export-recipe', 'remix-preview', 'copy-link', 'open-director']) $(id).disabled = false;
    $('status').classList.add('visually-hidden');
    status(initialMessage, Boolean(dnaError || (request && !requestApplied)), 'preview-panel');
    if (!hasDNA && location.hash.startsWith('#recipe=')) { openRemix(location.hash); previewRemix(); }
  } catch (error) {
    status(`Pattern Studio could not load. ${error.message}`, true);
  }
}

start();
