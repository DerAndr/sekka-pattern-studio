import { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, composePatternSvg } from '../../packages/pattern-composer/index.js';
import { validateIndex, collectionAttribution, checkCollectionReceipt, VerifiedAssetCache, artworkForStyle, motifForReference, referenceForStyle, artworkStyle } from './collection.mjs';
import { createReceipt, paletteColors, propose, safari, family, analyzeDirection, changedFields, encodeRemix, decodeRemix } from './creative.mjs';
import { availablePresets, presetReceipt } from './presets.mjs';
import { localModel } from '../../packages/local-art-director/selection.js';

const CROP = new URL('../../public_assets/crops/crops_110/', import.meta.url);
const LEGACY_STEMS = ['110_r3_c1', '110_r3_c2'];
const HISTORY_KEY = 'sekka-studio-demo-history-v1';
const AI_NOTICE = 'Local rules are ready. Enable the selected model to rank suggestions in this browser.';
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
let selectionJob = 0;
let remixJob = 0;
const resolved = new Map();
const refKey = ref => ref.motif_id + ':' + ref.artifact_sha256;
const styleLabel = style => ({ historical: 'Historical ink', clean: 'Clean vector', mixed: 'Mixed artwork' })[style];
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
let baseline;
let history = [];
let undoStack = [];
let mode = 'surface';
let batch = 0;
let activeTab = 'presets';
let curatedPresets = [];
let presetPage = 0;
let presetRenderJob = 0;
const PRESET_PAGE_SIZE = 6;
let refreshTimer;
let revision = 0;
let directorJob = 0;
let localSelector;
let aiEnabled = false;
let aiLoadJob = 0;
let aiReadyDetails = '';

function status(message = '', error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

async function fetchLocal(url) {
  // A local static server can briefly reset an idle connection. Retry only
  // a network failure; sizes, digests and HTTP status still validate normally.
  try { return await fetch(url); }
  catch {
    await new Promise(resolve => setTimeout(resolve, 150));
    return fetch(url);
  }
}

async function getJson(url) {
  const response = await fetchLocal(url);
  if (!response.ok) throw new Error(`Could not load ${url.pathname} (${response.status}).`);
  return response.json();
}

async function readVerifiedMotif(tile) {
  const descriptor = tile.assets.svg;
  const response = await fetchLocal(new URL(descriptor.path, INDEX));
  if (!response.ok) throw new Error(`Could not load motif ${tile.id}.`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== descriptor.bytes) throw new Error('Artwork size mismatch.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const artifact_sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (artifact_sha256 !== descriptor.sha256) throw new Error('Artwork hash mismatch.');
  return parseMotif(bytes, tile.id, artifact_sha256);
}

function parseMotif(bytes, motif_id, artifact_sha256) {
  const document = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml');
  const svg = document.documentElement;
  if (svg.localName !== 'svg' || svg.namespaceURI !== 'http://www.w3.org/2000/svg' || document.querySelector('parsererror')) throw new Error('Invalid SVG.');
  const viewBox = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (viewBox.length !== 4 || !viewBox.every(Number.isFinite) || viewBox[2] <= 0 || viewBox[3] <= 0) throw new Error('Invalid viewBox.');
  const paths = [];
  for (const child of svg.children) {
    if (child.localName === 'metadata') continue;
    if (child.localName !== 'path' || child.namespaceURI !== svg.namespaceURI || child.children.length || child.hasAttribute('transform')) throw new Error('Unsupported artwork.');
    const d = child.getAttribute('d');
    const fillRule = child.getAttribute('fill-rule') || 'nonzero';
    if (!d || !/^[\s\d.,+\-eEaAcChHlLmMqQsStTvVzZ]+$/.test(d) || !['evenodd', 'nonzero'].includes(fillRule)) throw new Error('Invalid SVG path.');
    paths.push({ d, fillRule });
  }
  if (!paths.length) throw new Error('No artwork paths.');
  return { motif_id, artifact_sha256, viewBox, paths };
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

const cache = new VerifiedAssetCache(async tile => {
  const asset = demo ? await readMotif(tile.legacy) : await readVerifiedMotif(tile);
  const key = refKey(asset);
  resolved.delete(key);
  resolved.set(key, asset);
  while (resolved.size > 64) resolved.delete(resolved.keys().next().value);
  return asset;
}, 64);

function validated(receipt) {
  return checkCollectionReceipt(receipt, byId, collectionVersion, demo ? attribution : null, compatibleReleases);
}

function receiptAttribution(refs) {
  return demo ? attribution : collectionAttribution(refs.map(ref => motifForReference(byId.get(ref.motif_id), ref)));
}

async function prepare(receipt) {
  const valid = validated(receipt);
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

function compose(receipt, selectedMode = 'surface', loaded = null) {
  const selected = loaded || receipt.motifs.map(ref => assets.find(a => refKey(a) === refKey(ref)) || resolved.get(refKey(ref)));
  if (selected.some(a => !a)) throw new Error('Artwork is not loaded.');
  return composePatternSvg(receipt, selected, { mode: selectedMode });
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
  const filtered = assetDetails.filter(m => (!group || m.group === group) &&
    (!query || [m.id, m.group, ...(Array.isArray(m.labels) ? m.labels : Object.values(m.labels || {}))].join(' ').toLowerCase().includes(query)));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  motifPage = Math.min(motifPage, pages - 1);
  $('motifs').replaceChildren();
  for (const tile of filtered.slice(motifPage * PAGE_SIZE, (motifPage + 1) * PAGE_SIZE)) {
    const option = button('', 'motif-option', () => toggleMotif(tile));
    option.dataset.motif = tile.id;
    option.setAttribute('aria-label', `Motif ${tile.id}`);
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = motifThumbnail(tile);
    option.append(image, element('span', '', tile.id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C')));
    $('motifs').append(option);
  }
  $('motif-page').textContent = `${motifPage + 1} / ${pages} · ${filtered.length} motifs`;
  $('motif-prev').disabled = motifPage === 0;
  $('motif-next').disabled = motifPage + 1 >= pages;
  if (current) refreshControls();
}

function motifThumbnail(tile) {
  if (demo) return new URL(tile.legacy.thumb, CROP).href;
  const selected = current?.motifs.find(ref => ref.motif_id === tile.id);
  const style = current && artworkStyle(current.motifs, byId) === 'clean' && tile.variants?.clean ? 'clean' : 'historical';
  const artwork = selected ? motifForReference(tile, selected) : artworkForStyle(tile, style);
  return new URL(artwork.assets.thumb.path, INDEX).href;
}

async function changeArtworkStyle(style) {
  try {
    const motifs = current.motifs.map(ref => referenceForStyle(byId.get(ref.motif_id), style));
    const next = { ...copy(current), collection_release: collectionVersion, motifs, attribution: receiptAttribution(motifs) };
    await commitPrepared(next, { message: styleLabel(style) + ' applied.' });
  } catch (error) {
    status(error.message, true);
  }
}

async function toggleMotif(tile) {
  const selected = current.motifs.some(m => m.motif_id === tile.id);
  if (selected && current.motifs.length === 1) { status('Keep at least one motif selected.', true); return; }
  if (!selected && current.motifs.length >= 32) { status('Select up to 32 motifs.', true); return; }
  try {
    const style = artworkStyle(current.motifs, byId) === 'clean' ? 'clean' : 'historical';
    const motifs = selected ? current.motifs.filter(m => m.motif_id !== tile.id)
      : [...current.motifs, referenceForStyle(tile, style)];
    const next = { ...copy(current), collection_release: collectionVersion, motifs, attribution: receiptAttribution(motifs) };
    await commitPrepared(next, { message: 'Motif selection updated.' });
  } catch (error) { status(error.message, true); }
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
  if (patternValue(receipt, 'template') !== (preset.pattern.template ?? 'grid')) return false;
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
    if (apply) apply.setAttribute('aria-pressed', String(selected));
  }
}

function refreshControls() {
  const currentStyle = artworkStyle(current.motifs, byId);
  for (const node of $('motifs').children) {
    node.setAttribute('aria-pressed', String(current.motifs.some(motif => motif.motif_id === node.dataset.motif)));
    const image = node.querySelector('img');
    const thumbnail = motifThumbnail(byId.get(node.dataset.motif));
    if (image && image.src !== thumbnail) image.src = thumbnail;
  }
  $('artwork-style').hidden = !assetDetails.some(tile => tile.variants?.clean);
  for (const control of $('artwork-style').querySelectorAll('[data-style]')) {
    control.setAttribute('aria-pressed', String(control.dataset.style === currentStyle));
    control.disabled = control.dataset.style === 'clean' && current.motifs.some(ref => !byId.get(ref.motif_id).variants?.clean);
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
  $('undo').disabled = undoStack.length === 0;
  refreshPresetSelection();
}

function renderMain(result = compose(current, mode)) {
  assignSvg($('pattern-preview'), result.svg);
  $('pattern-preview').alt = `${pretty(current.pattern.layout)} ${mode === 'tile' ? 'repeat tile' : 'pattern'} with ${current.motifs.length} snow crystal motif${current.motifs.length === 1 ? '' : 's'}`;
  const palette = palettes[selectedPalette(current)];
  const preset = curatedPresets.find(item => matchesPreset(current, item));
  const template = patternValue(current, 'template');
  const title = preset?.title || (template === 'grid' ? palette?.label || 'Custom colors' : TEMPLATE_INFO[template].title);
  $('pattern-name').textContent = `${title} · ${pretty(current.pattern.layout)}`;
  $('pattern-details').textContent = `${Math.round(result.width)} × ${Math.round(result.height)} px · ${result.placementCount} placements per repeat · ${distributionLabel(patternValue(current, 'distribution'))} · Seed ${current.seed} · ${styleLabel(artworkStyle(current.motifs, byId))}`;
  $('mode-surface').setAttribute('aria-pressed', String(mode === 'surface'));
  $('mode-tile').setAttribute('aria-pressed', String(mode === 'tile'));
}

function scheduleCards() {
  clearTimeout(refreshTimer);
  if (activeTab === 'presets') return;
  refreshTimer = setTimeout(refreshTab, 130);
}

/** Validate and compose before replacing current state. Invalid edits leave the last valid pattern intact. */
async function commitPrepared(next, options = {}) {
  const job = ++selectionJob;
  const sourceRevision = revision;
  try {
    const { receipt, loaded } = await prepare(next);
    if (job !== selectionJob || sourceRevision !== revision) return false;
    return commit(receipt, { ...options, loaded });
  } catch (error) {
    if (job === selectionJob) status(error.message, true);
    return false;
  }
}

function commit(next, { pushUndo = true, message = '', loaded = assets } = {}) {
  selectionJob += 1;
  try {
    const receipt = validated(next);
    if (JSON.stringify(receipt) === JSON.stringify(current)) { refreshControls(); return true; }
    const result = compose(receipt, mode, loaded);
    // Both output modes must remain usable for export.
    compose(receipt, mode === 'surface' ? 'tile' : 'surface', loaded);
    if (pushUndo) {
      undoStack.push(copy(current));
      if (undoStack.length > 40) undoStack.shift();
    }
    assets = loaded;
    current = receipt;
    selectionJob += 1;
    revision += 1;
    directorJob += 1;
    batch = 0;
    clearContent($('director-result'));
    refreshControls();
    renderMain(result);
    scheduleCards();
    status(message);
    return true;
  } catch (error) {
    refreshControls();
    status(error.message, true);
    return false;
  }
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
  try { assignSvg(image, compose(validated(item.receipt), 'surface', loaded).svg); }
  catch (error) { valid = false; image.hidden = true; subtitle = error.message; }
  const data = element('div', 'card-data');
  const name = element('strong', '', item.title);
  const details = element('small', '', subtitle || item.subtitle || `${pretty(item.receipt.pattern.layout)} · ${Number(item.receipt.pattern.scale.toFixed(2))}×`);
  const actions = element('div', 'card-actions');
  const apply = button('Apply', 'button secondary', () => (onApply || (() => commitPrepared(item.receipt, { message: `Applied ${item.title}.` })))());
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

async function renderPresets() {
  const job = ++presetRenderJob;
  const container = $('preset-cards');
  const pageCount = Math.max(1, Math.ceil(curatedPresets.length / PRESET_PAGE_SIZE));
  presetPage = Math.min(presetPage, pageCount - 1);
  $('preset-page').textContent = `${presetPage + 1} / ${pageCount}`;
  $('preset-prev').disabled = presetPage === 0;
  $('preset-next').disabled = presetPage + 1 >= pageCount;
  clearContent(container);
  const pending = element('p', 'muted', 'Preparing curated patterns…');
  container.append(pending);
  const visible = curatedPresets.slice(presetPage * PRESET_PAGE_SIZE, (presetPage + 1) * PRESET_PAGE_SIZE);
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
          const next = presetReceipt(preset, byId, collectionVersion, current.canvas);
          const applied = await commitPrepared(next, { message: `Applied ${preset.title}.` });
          if (applied && activeTab === 'presets' && matchesPreset(current, preset) && matchMedia('(max-width: 740px)').matches) {
            $('preview-stage').scrollIntoView({ block: 'start' });
          }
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
  const suggestions = safari(current, palettes, activeLocks(), batch).filter(item => {
    const signature = JSON.stringify(item.receipt);
    if (signatures.has(signature)) return false;
    signatures.add(signature);
    return true;
  });
  replaceCards($('safari-cards'), suggestions, item => card(item, {
    onApply: () => { if (sourceRevision === revision) commit(item.receipt, { message: `Applied ${item.title}.` }); },
  }), 'Unlock a setting to make new variations.');
}

function renderFamily() {
  const sourceRevision = revision;
  replaceCards($('family-cards'), family(current), item => card(item, {
    onApply: () => { if (sourceRevision === revision) commit(item.receipt, { message: `Applied ${item.title}.` }); },
  }));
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
      onApply: () => commit(entry.receipt, { loaded, message: 'Applied saved pattern.' }),
      onRemove: () => { history = history.filter(candidate => candidate.id !== entry.id); persistHistory(); renderHistory(); },
    }));
  }
}

function saveHistory() {
  const signature = JSON.stringify(current);
  if (history.some(entry => JSON.stringify(entry.receipt) === signature)) { status('This design is already in your history.'); return; }
  history.unshift({ id: crypto.randomUUID(), created: new Date().toISOString(), receipt: copy(current) });
  history = history.slice(0, 12);
  if (persistHistory()) status('Current design saved to history.');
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
    $(`${tab.dataset.tab}-panel`).hidden = !selected;
  }
  refreshTab();
}

function changeSummary(base, next) {
  return changedFields(base, next).map(key => {
    if (key === 'colors') return palettes[selectedPalette(next)]?.label || 'custom colors';
    if (key in next.pattern) return `${pretty(key)} ${next.pattern[key]}`;
    return pretty(key);
  }).join(' · ');
}

function displayAiStatus(message, local = false) {
  $('director-mode').textContent = local ? 'Local AI · Beta' : 'Local · Rules';
  $('director-ai-status').textContent = message;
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
}

function disableLocalAi(message = AI_NOTICE) {
  aiEnabled = false;
  aiReadyDetails = '';
  aiLoadJob += 1;
  directorJob += 1;
  localSelector?.unload();
  clearContent($('director-result'));
  $('director-enable').textContent = 'Download & enable';
  displayAiStatus(message);
}

function changeLocalModel() {
  updateModelDetail();
  const message = `${selectedLocalModel().label} selected. Enable local AI to load it. Rules are ready.`;
  if (aiEnabled) disableLocalAi(message);
  else displayAiStatus(message);
}

async function toggleLocalAi() {
  if (aiEnabled) {
    disableLocalAi();
    return;
  }
  const model = selectedLocalModel();
  aiEnabled = true;
  aiReadyDetails = '';
  const loadJob = ++aiLoadJob;
  $('director-enable').textContent = 'Unload local AI';
  displayAiStatus(`Initializing ${model.label}. Rules remain available…`);
  try {
    if (!localSelector) {
      const { LocalArtDirector } = await import('../../packages/local-art-director/index.js');
      if (loadJob !== aiLoadJob || !aiEnabled) return;
      localSelector = new LocalArtDirector({
        onStatus: event => {
          if (!aiEnabled) return;
          const label = selectedLocalModel().label;
          if (event.status === 'ready') displayAiStatus(aiReadyDetails || `${label} ready · ranks existing suggestions in this browser`, true);
          else if (event.status === 'selecting') displayAiStatus(`${label} · Ranking recipe candidates locally…`, true);
          else if (event.status === 'rules') displayAiStatus(MODEL_FALLBACK_MESSAGES[event.reason] || 'Local model unavailable · using rules');
        },
        onProgress: (percent, message) => { if (aiEnabled) displayAiStatus(`${Math.round(percent)}% · ${message}`); },
        onError: message => {
          if (!aiEnabled) return;
          aiEnabled = false;
          aiReadyDetails = '';
          aiLoadJob += 1;
          $('director-enable').textContent = 'Download & enable';
          displayAiStatus(`${selectedLocalModel().label} unavailable · ${message}`);
        },
      });
    }
    const info = await localSelector.load(model.id);
    if (loadJob === aiLoadJob && aiEnabled) {
      aiReadyDetails = `Ready · ${model.label} · ${info.device.toUpperCase()} (${info.dtype})`;
      displayAiStatus(aiReadyDetails, true);
    }
  } catch (error) {
    if (loadJob !== aiLoadJob || !aiEnabled) return;
    aiEnabled = false;
    aiReadyDetails = '';
    $('director-enable').textContent = 'Download & enable';
    displayAiStatus(`${model.label} unavailable · ${error.message}`);
  }
}

function describeColor(hex) {
  const [red, green, blue] = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16));
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const tone = lightness < 85 ? 'dark' : lightness > 185 ? 'light' : 'medium';
  if (max - min < 20) return `${tone} neutral`;
  const hue = 60 * (max === red ? (green - blue) / (max - min)
    : max === green ? 2 + (blue - red) / (max - min) : 4 + (red - green) / (max - min));
  const hueName = ['red', 'gold', 'green', 'teal', 'blue', 'purple'][Math.round((hue + 360) % 360 / 60) % 6];
  return `${tone} ${hueName}`;
}

function candidateSummary(receipt) {
  const p = receipt.pattern;
  const template = patternValue(receipt, 'template');
  const templateName = TEMPLATE_INFO[template].title;
  const style = styleLabel(artworkStyle(receipt.motifs, byId));
  const background = describeColor(receipt.colors.background);
  const inks = [...new Set(receipt.colors.figures.map(describeColor))].slice(0, 3).join('/');
  const sizeJitter = patternValue(receipt, 'scale_jitter');
  const variation = p.placement_jitter === 0 && p.rotation_jitter_deg === 0 && sizeJitter === 0
    ? 'regular placement' : p.placement_jitter <= 0.2 && p.rotation_jitter_deg <= 10 && sizeJitter <= 0.15
      ? 'gentle variation' : 'varied placement';
  return [
    template === 'grid' ? templateName : `${templateName} ${patternValue(receipt, 'template_intensity')}`,
    `${background} background, ${inks} ink`,
    `${pretty(p.layout)} ${patternValue(receipt, 'distribution')}`,
    `${variation}, density ${p.density}, gap ${p.spacing}, motif scale ${p.scale}`,
    `${receipt.motifs.length} ${style} motifs`,
  ].join('; ').slice(0, 200);
}

async function renderDirection(event) {
  event.preventDefault();
  const job = ++directorJob;
  const sourceRevision = revision;
  clearContent($('director-result'));
  const locks = activeLocks();
  const brief = $('director-prompt').value.trim();
  const { direction, recognized, guidance } = analyzeDirection(current, brief, palettes, locks);
  if (!brief || guidance || (!direction && (recognized || !localSelector?.isReady))) {
    const message = guidance || (recognized ? 'No changes for this direction with the current settings and locks.'
      : 'Try a color, layout, motif scale, spacing or mood such as “quiet indigo” or “small geometric repeat”. Existing locks may prevent some changes.');
    $('director-result').append(element('p', 'muted', message));
    return;
  }
  const primary = direction?.receipt;
  const variations = primary ? [
    { title: 'Suggested direction', receipt: primary },
    { title: 'A little more open', receipt: propose(primary, { pattern: { density: primary.pattern.density * 0.9, spacing: primary.pattern.spacing + 8 } }, locks) },
    { title: 'Subtle scale variation', receipt: propose(primary, { pattern: { scale: primary.pattern.scale * 0.91 } }, locks) },
  ] : safari(current, palettes, locks, batch);
  const signatures = new Set([JSON.stringify(current)]);
  const candidates = [];
  for (const item of variations) {
    const signature = JSON.stringify(item.receipt);
    if (signatures.has(signature)) continue;
    try { validated(item.receipt); compose(item.receipt, 'surface'); compose(item.receipt, 'tile'); }
    catch { continue; }
    signatures.add(signature);
    candidates.push({ ...item, id: String.fromCharCode(65 + candidates.length) });
  }
  if (!candidates.length) {
    $('director-result').append(element('p', 'muted', 'No valid changes with these settings and locks. Try another brief or unlock a setting.'));
    return;
  }
  let choice = null;
  if (aiEnabled && localSelector?.isReady && candidates.length >= 2) {
    $('director-result').append(element('p', 'muted', 'Ranking recipe choices with the local model…'));
    try {
      choice = await localSelector.select({ brief, candidates: candidates.map(item => ({ id: item.id, summary: candidateSummary(item.receipt) })), fallbackId: candidates[0].id });
    } catch (error) {
      if (job === directorJob) displayAiStatus(`Local ranking failed · using rules. ${error.message}`);
    }
  }
  if (job !== directorJob || sourceRevision !== revision) return;
  clearContent($('director-result'));
  if (!direction) $('director-result').append(element('p', 'muted', 'No specific art-direction rule matched. These are exploratory variations of the current design.'));
  if (choice?.mode === 'local-ai' && candidates.some(item => item.id === choice.id)) {
    candidates.sort((a, b) => Number(b.id === choice.id) - Number(a.id === choice.id));
    $('director-result').append(element('p', 'muted', 'Local AI selected a preferred recipe. Review these variants before applying.'));
  } else if (choice?.mode === 'rules') {
    $('director-result').append(element('p', 'muted', choice.reason === 'ambiguous' ? 'AI uncertain — choose a proposed variation.' : 'Local ranking unavailable; showing rules-based suggestions.'));
  }
  for (const item of candidates) {
    const displayedItem = choice?.mode === 'local-ai' && item.id === choice.id ? { ...item, title: `${item.title} · AI pick` } : item;
    $('director-result').append(card(displayedItem, {
      subtitle: changeSummary(current, item.receipt),
      onApply: () => {
        if (sourceRevision !== revision) { status('The pattern has changed. Generate fresh art direction.', true); return; }
        if (commit(item.receipt, { message: 'Applied art direction.' }) && matchMedia('(max-width: 740px)').matches) {
          $('preview-stage').scrollIntoView({ block: 'start' });
        }
      },
    }));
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

function exportSvg(selectedMode) {
  try {
    const result = compose(validated(current), selectedMode);
    const style = artworkStyle(current.motifs, byId);
    download(`sekka-demo-${current.seed}${style === 'historical' ? '' : '-' + style}-${selectedMode}.svg`, result.svg, 'image/svg+xml');
    status(`${selectedMode === 'tile' ? 'Repeat tile' : 'Surface'} SVG exported.`);
  } catch (error) { status(error.message, true); }
}

function openRemix(input = '') {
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
      onApply: () => {
        if (commit(receipt, { loaded, message: 'Applied remixed recipe.' })) {
          $('remix-dialog').close();
          if (location.hash.startsWith('#recipe=')) window.history.replaceState(null, '', location.pathname + location.search);
        }
      },
    }));
  } catch (error) { if (job === remixJob) $('remix-message').textContent = `Cannot import: ${error.message}`; }
}

function addListeners() {
  for (const control of $('artwork-style').querySelectorAll('[data-style]')) control.addEventListener('click', () => changeArtworkStyle(control.dataset.style));
  for (const node of $('layouts').children) node.addEventListener('click', () => {
    if (SUPPORTED_LAYOUTS.includes(node.dataset.layout)) commit(propose(current, { pattern: { layout: node.dataset.layout } }));
  });
  $('template').addEventListener('change', event => {
    if (SUPPORTED_TEMPLATES.includes(event.target.value)) commit(propose(current, { pattern: { template: event.target.value } }));
  });
  $('hero-motif').addEventListener('change', event => {
    const main = current.motifs.find(ref => ref.motif_id === event.target.value);
    if (!main || main === current.motifs[0]) return;
    const motifs = [main, ...current.motifs.filter(ref => ref !== main)];
    commit({ ...copy(current), motifs, attribution: receiptAttribution(motifs) }, { message: 'Main motif updated.' });
  });
  $('distribution').addEventListener('change', event => {
    if (SUPPORTED_DISTRIBUTIONS.includes(event.target.value)) commit(propose(current, { pattern: { distribution: event.target.value } }));
  });
  $('palette').addEventListener('change', event => { const palette = palettes[event.target.value]; if (palette) commit(propose(current, { colors: paletteColors(palette) })); });
  for (const input of document.querySelectorAll('[data-pattern]')) {
    input.addEventListener('input', () => commit(propose(current, { pattern: { [input.dataset.pattern]: Number(input.value) } })));
  }
  for (const control of document.querySelectorAll('[data-randomness]')) control.addEventListener('click', () => {
    commit(propose(current, { pattern: RANDOMNESS[control.dataset.randomness] }));
  });
  $('seed').addEventListener('change', () => commit({ ...copy(current), seed: Number($('seed').value) }));
  $('shuffle-seed').addEventListener('click', () => commit({ ...copy(current), seed: crypto.getRandomValues(new Uint32Array(1))[0] }));
  for (const key of ['width', 'height']) $(key).addEventListener('change', () => commit({ ...copy(current), canvas: { ...current.canvas, [key]: Number($(key).value) } }));
  $('reset').addEventListener('click', () => commitPrepared(baseline, { message: 'Reset to the initial design.' }));
  $('undo').addEventListener('click', async () => {
    const previous = undoStack.at(-1);
    if (previous && await commitPrepared(previous, { pushUndo: false, message: 'Restored previous settings.' })) undoStack.pop();
    refreshControls();
  });
  $('motif-search').addEventListener('input', () => { motifPage = 0; buildMotifControls(); });
  $('motif-group').addEventListener('change', () => { motifPage = 0; buildMotifControls(); });
  $('motif-prev').addEventListener('click', () => { motifPage = Math.max(0, motifPage - 1); buildMotifControls(); });
  $('motif-next').addEventListener('click', () => { motifPage++; buildMotifControls(); });
  $('remix-input').addEventListener('input', () => { remixJob++; clearContent($('remix-result')); });
  for (const selectedMode of ['surface', 'tile']) $(`mode-${selectedMode}`).addEventListener('click', () => { mode = selectedMode; renderMain(); });
  for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  $('preset-prev').addEventListener('click', () => { presetPage = Math.max(0, presetPage - 1); renderPresets(); });
  $('preset-next').addEventListener('click', () => { presetPage++; renderPresets(); });
  $('browse-presets').addEventListener('click', () => {
    selectTab('presets');
    $('presets-panel').scrollIntoView({ block: 'start' });
  });
  for (const lock of document.querySelectorAll('.locks input')) lock.addEventListener('change', () => { directorJob += 1; clearContent($('director-result')); renderSafari(); });
  $('safari-refresh').addEventListener('click', () => { batch += 1; renderSafari(); });
  $('director-form').addEventListener('submit', renderDirection);
  for (const button of document.querySelectorAll('[data-director-prompt]')) button.addEventListener('click', () => {
    $('director-prompt').value = button.dataset.directorPrompt;
    $('director-form').requestSubmit();
  });
  $('director-enable').addEventListener('click', toggleLocalAi);
  $('director-model')?.addEventListener('change', changeLocalModel);
  updateModelDetail();
  $('save-history').addEventListener('click', saveHistory);
  $('save-history-secondary').addEventListener('click', saveHistory);
  $('export-tile').addEventListener('click', () => exportSvg('tile'));
  $('export-surface').addEventListener('click', () => exportSvg('surface'));
  $('export-recipe').addEventListener('click', () => download(`sekka-demo-${current.seed}-recipe.json`, JSON.stringify(validated(current), null, 2), 'application/json'));
  $('remix-preview').addEventListener('click', previewRemix);
  $('copy-link').addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = `recipe=${encodeRemix(validated(current))}`;
    try { await navigator.clipboard.writeText(url.href); $('remix-message').textContent = 'Current remix link copied.'; }
    catch { $('remix-input').value = url.href; $('remix-input').select(); $('remix-message').textContent = 'Select and copy the remix link above.'; }
  });
}

$('remix-open').addEventListener('click', () => openRemix());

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
      const cleanCount = assetDetails.filter(tile => tile.variants?.clean).length;
      $('collection-note').textContent = `Verified collection · ${assetDetails.length} motifs${cleanCount === assetDetails.length ? ' · two line styles' : ''}`;
    }
    byId = new Map(assetDetails.map(m => [m.id, m]));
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
    const initial = demo ? assetDetails : assetDetails.slice(0, 2);
    const refs = initial.map(m => ({ motif_id: m.id, artifact_sha256: m.assets.svg.sha256 }));
    const receipt = curatedPresets.length
      ? presetReceipt(curatedPresets[0], byId, collectionVersion)
      : createReceipt(refs, palettes.edo_classic_indigo, receiptAttribution(refs), COMPOSER_VERSION);
    receipt.collection_release = collectionVersion;
    const prepared = await prepare(receipt);
    assets = prepared.loaded;
    current = prepared.receipt;
    baseline = copy(current);
    buildMotifControls();
    buildPaletteControls();
    history = loadHistory();
    $('history-count').textContent = history.length;
    refreshControls();
    renderMain();
    selectTab(curatedPresets.length ? 'presets' : 'safari');
    addListeners();
    $('studio').inert = false;
    for (const id of ['save-history', 'export-recipe', 'remix-preview', 'copy-link']) $(id).disabled = false;
    status();
    if (location.hash.startsWith('#recipe=')) { openRemix(location.hash); previewRemix(); }
  } catch (error) {
    status(`Pattern Studio could not load. ${error.message}`, true);
  }
}

start();
