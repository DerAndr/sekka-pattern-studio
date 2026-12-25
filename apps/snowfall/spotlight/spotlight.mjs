import { parseMotif } from '../../pattern-studio/parse-motif.mjs';
import { AdvanceClock, spotlightReceipt, spotlightPatternUrl, spotlightSurface } from '../spotlight-swatch.mjs?v=20261230d';
import { artworkForStyle, validateIndex } from '../../pattern-studio/collection.mjs?v=20261230d';
import { lightScene, scenePreferences } from '../scene-settings.mjs';
import { spotlightCard, spotlightOrder, spotlightCycle, spotlightSeconds, spotlightStep, spotlightUrl } from '../spotlight-data.mjs?v=20261230g';
import { SPOTLIGHT_CARDS } from '../spotlight-cards.mjs';

const $ = id => document.getElementById(id);
const indexUrl = new URL('../../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let prefs;
try { prefs = scenePreferences(JSON.parse(localStorage.getItem('sekka-snowfall-settings-v1')), reduced.matches); }
catch { prefs = scenePreferences({}, reduced.matches); }
document.body.dataset.light = String(lightScene(prefs.base, prefs.glow));
document.body.style.setProperty('--base', prefs.base);
document.body.style.setProperty('--glow', prefs.glow);

let paused = reduced.matches || !prefs.animated;
let motifs = new Map(), order = [], selected = null, request = null, objectUrl = null;
let generation = 0, loaded = false, release = null, swatchUrl = null, verifiedBytes = null, swatchJob = 0;
let timer = null, pageActive = true, focusView = false;
let preferredStyle = 'historical';
const timerKey = 'sekka-spotlight-timer';
let timerPreference = null;
try { timerPreference = localStorage.getItem(timerKey); } catch {}
let seconds = 0;
const clock = new AdvanceClock();

function setTimer(value, deepLink = false) {
  seconds = spotlightSeconds(value, deepLink);
  clock.duration = seconds * 1000;
  clock.reset();
  scheduleAdvance();
}

function scheduleAdvance() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const active = document.activeElement;
  const interacting = !focusView && ($('source-disclosure').open || active?.matches(':focus-visible') &&
    ($('spotlight-caption').contains(active) || document.querySelector('.toolbar').contains(active)));
  const cycle = spotlightCycle(order, motifs, preferredStyle);
  const enabled = seconds > 0 && !reduced.matches && cycle.length > 1;
  const running = enabled && !document.hidden && pageActive && !interacting && loaded && !!selected;
  const control = $('spotlight-timer');
  control.disabled = !loaded || reduced.matches || cycle.length < 2;
  control.value = String(control.disabled ? 0 : seconds);
  control.title = reduced.matches ? 'Automatic changes are paused by your reduced motion setting.' : '';
  $('spotlight-caption').setAttribute('aria-live', enabled ? 'off' : 'polite');
  if (!running) { clock.pause(performance.now()); return; }
  timer = setTimeout(() => {
    timer = null;
    const id = spotlightStep(cycle, selected, 1);
    if (id) showSelection(id, false);
  }, clock.resume(performance.now()));
}

function showFocusView(active) {
  focusView = active;
  document.body.dataset.focusView = String(active);
  const button = $('spotlight-details');
  button.textContent = active ? 'Show details' : 'Hide details';
  button.setAttribute('aria-expanded', String(!active));
  button.disabled = !active && !objectUrl;
  scheduleAdvance();
}

function clearSwatch() {
  const image = $('spotlight-swatch');
  image.hidden = true;
  image.removeAttribute('src');
  if (swatchUrl) URL.revokeObjectURL(swatchUrl);
  swatchUrl = null;
  $('spotlight-pattern-studio').hidden = true;
  $('spotlight-pattern-studio').removeAttribute('href');
  $('swatch-status').hidden = false;
  $('swatch-status').textContent = 'Preparing the repeat...';
}

async function renderSwatch(motif, bytes, token) {
  const job = ++swatchJob;
  let url;
  try {
    const style = $('spotlight-style').value;
    const artwork = artworkForStyle(motif, style);
    const asset = parseMotif(bytes, motif.id, artwork.assets.svg.sha256);
    const receipt = spotlightReceipt(motif, release, style);
    const svg = spotlightSurface(receipt, asset);
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const probe = new Image();
    probe.src = url;
    await probe.decode();
    if (token !== generation || job !== swatchJob || document.hidden || !pageActive) return;
    swatchUrl = url;
    url = null;
    const image = $('spotlight-swatch');
    image.alt = 'Seamless indigo repeat of ' + motif.id;
    image.src = swatchUrl;
    image.hidden = false;
    $('swatch-status').hidden = true;
    const link = $('spotlight-pattern-studio');
    link.href = spotlightPatternUrl(location.href, receipt);
    link.hidden = false;
  } catch {
    if (token === generation && job === swatchJob) $('swatch-status').textContent = 'Repeat preview unavailable for this crystal.';
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
function updateMotion() {
  const stopped = paused || reduced.matches || document.hidden;
  document.body.dataset.paused = String(stopped);
  const button = $('spotlight-pause');
  button.textContent = reduced.matches ? 'Motion reduced' : paused ? 'Resume rotation' : 'Pause rotation';
  button.disabled = reduced.matches;
  scheduleAdvance();
}
updateMotion();
function clearArtwork() {
  generation++;
  swatchJob++;
  verifiedBytes = null;
  clearSwatch();
  request?.abort();
  request = null;
  const image = $('spotlight-art');
  $('spotlight-details').disabled = !focusView;
  image.hidden = true;
  image.removeAttribute('src');
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
}
async function loadArtwork(motif) {
  clearArtwork();
  const token = generation;
  const controller = new AbortController();
  request = controller;
  const status = $('art-status');
  status.hidden = false;
  status.textContent = 'Preparing the crystal…';
  let url;
  try {
    const style = $('spotlight-style').value;
    const descriptor = artworkForStyle(motif, style).assets.svg;
    const response = await fetch(new URL(descriptor.path, indexUrl), { signal: controller.signal });
    if (!response.ok) throw new Error('Artwork unavailable');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== descriptor.bytes) throw new Error('Artwork size mismatch');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = [...digest].map(n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== descriptor.sha256) throw new Error('Artwork hash mismatch');
    if (token !== generation || document.hidden) return;
    url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
    const probe = new Image();
    probe.src = url;
    await probe.decode();
    if (token !== generation || document.hidden) return;
    objectUrl = url;
    url = null;
    const image = $('spotlight-art');
    image.alt = $('spotlight-style').selectedOptions[0].textContent + ' of ' + motif.id;
    image.src = objectUrl;
    image.hidden = false;
    $('spotlight-details').disabled = false;
    status.hidden = true;
    verifiedBytes = bytes;
    renderSwatch(motif, bytes, token);
  } catch (error) {
    if (token === generation && !controller.signal.aborted) {
      $('swatch-status').textContent = 'Repeat preview unavailable for this crystal.';
      status.textContent = 'Artwork unavailable. You can still read the label or choose another crystal.';
    }
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (request === controller) request = null;
  }
}
function setText(id, value) { $(id).textContent = value; }
function refreshLineStyle(motif) {
  const input = $('spotlight-style');
  $('spotlight-style-field').hidden = !motif?.variants;
  for (const option of input.options) {
    const available = option.value === 'historical' || !!motif?.variants?.[option.value];
    option.disabled = option.hidden = !available;
  }
  const styles = ['historical', 'clean', 'geometry', 'symmetric'];
  const available = styles.slice(0, styles.indexOf(preferredStyle) + 1).reverse();
  input.value = available.find(style => style === 'historical' || motif?.variants?.[style]) || 'historical';
}

const currentSpotlightUrl = () => spotlightUrl(location.href, selected, $('spotlight-style').value);

function updateStudioLink() {
  const studio = new URL('../../pattern-studio/', location.href);
  const style = $('spotlight-style').value;
  studio.searchParams.set('motif', selected);
  if (style !== 'historical') studio.searchParams.set('style', style);
  $('spotlight-studio').href = studio.href;
}

function showSelection(id, writeHistory = false) {
  const motif = motifs.get(id);
  clock.reset();
  clearArtwork();
  selected = motif?.id || null;
  refreshLineStyle(motif);
  scheduleAdvance();
  $('share-fallback').hidden = true;
  setText('action-status', '');
  $('spotlight-share').disabled = !motif;
  $('spotlight-studio').hidden = !motif;
  $('source-link').hidden = !motif;
  $('spotlight-facet').hidden = !motif;
  $('source-disclosure').hidden = !motif;
  $('source-disclosure').open = false;
  $('impression-row').hidden = true;
  for (const key of ['geometry', 'impression', 'suggestion', 'source-credit', 'source-details']) setText(key, '');
  if (!motif) {
    setText('swatch-status', 'Repeat preview unavailable.');
    setText('spotlight-count', 'Crystal study');
    setText('spotlight-title', 'Crystal unavailable');
    setText('art-status', 'This motif is not in the published collection. Choose Previous or Next to continue.');
    $('art-status').hidden = false;
    return;
  }
  const card = spotlightCard(motif, SPOTLIGHT_CARDS);
  setText('spotlight-count', motif.id.replace('sekka.page-', 'Page ').replace('.row-', ' · Row ').replace('.column-', ' · Column '));
  setText('spotlight-title', card.title);
  setText('spotlight-facet', card.facet ? `${card.facet.ja} · ${card.facet.reading} · ${card.facet.label}` : 'Historical snow crystal');
  for (const key of ['geometry', 'impression', 'suggestion']) setText(key, card[key] || '');
  $('impression-row').hidden = !card.impression;
  const source = motif.source;
  const institution = { 'ndl-1832': 'National Diet Library', 'ndl-1942': 'National Diet Library',
    'shinshu-1840': 'Shinshu University Library', 'nijl-hokuetsu': 'National Institute of Japanese Literature' }[source.provider];
  setText('source-credit', [source.work, institution, source.frame ? 'Frame ' + source.frame : ''].filter(Boolean).join(' · '));
  setText('source-details', source.credit);
  $('source-link').href = source.record;
  updateStudioLink();
  if (writeHistory) history.pushState(null, '', currentSpotlightUrl());
  if (!document.hidden) loadArtwork(motif);
}
function navigate(direction) {
  const id = spotlightStep(spotlightCycle(order, motifs, preferredStyle), selected, direction);
  if (id) showSelection(id, true);
}
$('spotlight-prev').addEventListener('click', () => navigate(-1));
$('spotlight-next').addEventListener('click', () => navigate(1));
$('spotlight-style').addEventListener('change', () => {
  if (!selected) return;
  preferredStyle = $('spotlight-style').value;
  $('share-fallback').hidden = true;
  setText('action-status', '');
  clock.reset();
  scheduleAdvance();
  updateStudioLink();
  history.replaceState(null, '', currentSpotlightUrl());
  loadArtwork(motifs.get(selected));
});
$('spotlight-details').addEventListener('click', () => showFocusView(!focusView));
document.addEventListener('keydown', event => {
  if (focusView && event.key === 'Escape') {
    showFocusView(false);
    $('spotlight-details').focus({ preventScroll: true });
  }
});
$('spotlight-timer').addEventListener('change', event => {
  timerPreference = event.target.value;
  try { localStorage.setItem(timerKey, timerPreference); } catch {}
  setTimer(timerPreference);
});
$('source-disclosure').addEventListener('toggle', scheduleAdvance);
document.addEventListener('focusin', scheduleAdvance);
document.addEventListener('focusout', () => queueMicrotask(scheduleAdvance));
$('spotlight-pause').addEventListener('click', () => { paused = !paused; updateMotion(); });
reduced.addEventListener('change', () => { if (reduced.matches) paused = true; updateMotion(); });
document.addEventListener('visibilitychange', () => {
  updateMotion();
  if (document.hidden && request) { request.abort(); request = null; generation++; }
  else if (!document.hidden && selected && !objectUrl && !request) loadArtwork(motifs.get(selected));
  else if (!document.hidden && selected && verifiedBytes && !swatchUrl) renderSwatch(motifs.get(selected), verifiedBytes, generation);
});
window.addEventListener('pagehide', event => {
  pageActive = false;
  scheduleAdvance();
  document.body.dataset.paused = 'true';
  if (event.persisted) { if (request) { request.abort(); request = null; generation++; } }
  else clearArtwork();
});
window.addEventListener('pageshow', event => {
  pageActive = true;
  if (event.persisted) {
    updateMotion();
    if (selected && !document.hidden && !objectUrl && !request) loadArtwork(motifs.get(selected));
    else if (selected && !document.hidden && verifiedBytes && !swatchUrl) renderSwatch(motifs.get(selected), verifiedBytes, generation);
  }
});
function readLocation() {
  if (!loaded) return;
  const params = new URL(location.href).searchParams;
  const id = params.get('motif');
  const style = params.get('style');
  preferredStyle = ['clean', 'geometry', 'symmetric'].includes(style) ? style : 'historical';
  setTimer(timerPreference, id !== null);
  showSelection(id === null ? order[0] : id);
}
window.addEventListener('popstate', readLocation);
$('spotlight-share').addEventListener('click', async () => {
  if (!selected) return;
  const url = currentSpotlightUrl().href;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);
    if (url === currentSpotlightUrl().href) setText('action-status', 'Share link copied.');
  } catch {
    if (!selected || url !== currentSpotlightUrl().href) return;
    $('share-url').value = url;
    $('share-fallback').hidden = false;
    $('share-url').focus();
    $('share-url').select();
    setText('action-status', 'Select and copy the share link.');
  }
});
async function start() {
  try {
    const response = await fetch(indexUrl);
    if (!response.ok) throw new Error('Collection unavailable');
    const index = validateIndex(await response.json(), indexUrl);
    release = index.version;
    motifs = new Map(index.motifs.map(motif => [motif.id, motif]));
    order = spotlightOrder(index.motifs, SPOTLIGHT_CARDS);
    loaded = true;
    $('spotlight-prev').disabled = $('spotlight-next').disabled = !order.length;
    readLocation();
  } catch {
    setText('spotlight-title', 'Collection unavailable');
    clearSwatch();
    setText('swatch-status', 'Repeat preview unavailable.');
    setText('art-status', 'The collection could not be loaded. Return to Snowfall or reload this page.');
    setText('action-status', 'Please reload to try again.');
  }
}
start();
