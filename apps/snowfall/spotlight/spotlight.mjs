import { validateIndex } from '../../pattern-studio/collection.mjs';
import { lightScene, scenePreferences } from '../scene-settings.mjs';
import { spotlightCard, spotlightOrder, spotlightStep, spotlightUrl } from '../spotlight-data.mjs';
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
let generation = 0, loaded = false;
function updateMotion() {
  const stopped = paused || reduced.matches || document.hidden;
  document.body.dataset.paused = String(stopped);
  const button = $('spotlight-pause');
  button.textContent = reduced.matches ? 'Motion reduced' : paused ? 'Resume rotation' : 'Pause rotation';
  button.disabled = reduced.matches;
}
updateMotion();
function clearArtwork() {
  generation++;
  request?.abort();
  request = null;
  const image = $('spotlight-art');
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
    const descriptor = motif.assets.svg;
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
    image.alt = 'Historical snow crystal ' + motif.id;
    image.src = objectUrl;
    image.hidden = false;
    status.hidden = true;
  } catch (error) {
    if (token === generation && !controller.signal.aborted) {
      status.textContent = 'Artwork unavailable. You can still read the label or choose another crystal.';
    }
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (request === controller) request = null;
  }
}
function setText(id, value) { $(id).textContent = value; }
function showSelection(id, writeHistory = false) {
  const motif = motifs.get(id);
  clearArtwork();
  selected = motif?.id || null;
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
  const studio = new URL('../../pattern-studio/', location.href);
  studio.searchParams.set('motif', motif.id);
  $('spotlight-studio').href = studio.href;
  if (writeHistory) history.pushState(null, '', spotlightUrl(location.href, motif.id));
  if (!document.hidden) loadArtwork(motif);
}
function navigate(direction) {
  const id = spotlightStep(order, selected, direction);
  if (id) showSelection(id, true);
}
$('spotlight-prev').addEventListener('click', () => navigate(-1));
$('spotlight-next').addEventListener('click', () => navigate(1));
$('spotlight-pause').addEventListener('click', () => { paused = !paused; updateMotion(); });
reduced.addEventListener('change', () => { if (reduced.matches) paused = true; updateMotion(); });
document.addEventListener('visibilitychange', () => {
  updateMotion();
  if (document.hidden && request) { request.abort(); request = null; generation++; }
  else if (!document.hidden && selected && !objectUrl && !request) loadArtwork(motifs.get(selected));
});
window.addEventListener('pagehide', event => {
  document.body.dataset.paused = 'true';
  if (event.persisted) { if (request) { request.abort(); request = null; generation++; } }
  else clearArtwork();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) { updateMotion(); if (selected && !document.hidden && !objectUrl && !request) loadArtwork(motifs.get(selected)); }
});
function readLocation() {
  if (!loaded) return;
  const id = new URL(location.href).searchParams.get('motif');
  showSelection(id === null ? order[0] : id);
}
window.addEventListener('popstate', readLocation);
$('spotlight-share').addEventListener('click', async () => {
  if (!selected) return;
  const url = spotlightUrl(location.href, selected).href;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);
    if (url === spotlightUrl(location.href, selected).href) setText('action-status', 'Share link copied.');
  } catch {
    if (!selected || url !== spotlightUrl(location.href, selected).href) return;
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
    motifs = new Map(index.motifs.map(motif => [motif.id, motif]));
    order = spotlightOrder(index.motifs, SPOTLIGHT_CARDS);
    loaded = true;
    $('spotlight-prev').disabled = $('spotlight-next').disabled = !order.length;
    readLocation();
  } catch {
    setText('spotlight-title', 'Collection unavailable');
    setText('art-status', 'The collection could not be loaded. Return to Snowfall or reload this page.');
    setText('action-status', 'Please reload to try again.');
  }
}
start();
