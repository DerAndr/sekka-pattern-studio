import { parseMotif } from '../../pattern-studio/parse-motif.mjs';
import { AdvanceClock, spotlightReceipt, spotlightPatternUrl, spotlightSurface } from '../spotlight-swatch.mjs?v=20261230d';
import { artworkForStyle, validateIndex } from '../../pattern-studio/collection.mjs?v=20261230d';
import { lightScene, scenePreferences, SNOW_STYLES } from '../scene-settings.mjs?v=snow-sym1';
import { crystalCode, matchesCrystal, linkStudioGroups, picksKey, picksUrl, studioGroups, spotlightCard, spotlightOrder, spotlightCycle, spotlightPicks, spotlightSeconds, spotlightStep, spotlightStyle, spotlightUrl } from '../spotlight-data.mjs?v=party1';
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
let swatchPending = false;
let timer = null, pageActive = true, focusView = false;
let preferredStyle = prefs.artwork;
const timerKey = 'sekka-spotlight-timer';
let picks = { ids: [], active: false };
const currentCycle = () => spotlightCycle(order, motifs, preferredStyle, picks);

function savePicks() {
  try { localStorage.setItem(picksKey, JSON.stringify(picks)); }
  catch { setText('action-status', 'Your browser could not save these picks. They work in this tab only.'); }
}
const panelsKey = 'sekka-spotlight-panels';
const panels = { about: true, repeat: false };
let timerPreference = null;
try { timerPreference = localStorage.getItem(timerKey); } catch {}
try {
  const saved = JSON.parse(localStorage.getItem(panelsKey));
  panels.about = saved?.about !== false;
  panels.repeat = saved?.repeat === true;
} catch {}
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
  const interacting = $('crystal-gallery').open || $('source-disclosure').open || $('share-fallback').open ||
    !focusView && active?.matches(':focus-visible') && $('spotlight-panels').contains(active);
  const cycle = currentCycle();
  const pinned = cycle.length === 1 && cycle[0] === selected;
  $('spotlight-prev').disabled = $('spotlight-next').disabled = !cycle.length || pinned;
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
  button.textContent = active ? 'Show panels' : 'Hide panels';
  button.setAttribute('aria-expanded', String(!active));
  button.disabled = !active && !objectUrl;
  syncSwatch();
  scheduleAdvance();
}

function refreshPanels() {
  $('spotlight-caption').hidden = !panels.about;
  $('spotlight-repeat').hidden = !panels.repeat;
  for (const name of ['about', 'repeat']) $('spotlight-' + name + '-toggle').setAttribute('aria-pressed', String(panels[name]));
  syncSwatch();
  scheduleAdvance();
}

function syncSwatch() {
  if (panels.repeat && !focusView && pageActive && !document.hidden && selected && verifiedBytes && !swatchUrl && !swatchPending) {
    renderSwatch(motifs.get(selected), verifiedBytes, generation);
  }
}

function clearSwatch() {
  const image = $('spotlight-swatch');
  image.hidden = true;
  image.removeAttribute('src');
  if (swatchUrl) URL.revokeObjectURL(swatchUrl);
  swatchUrl = null;
  swatchPending = false;
  $('spotlight-pattern-studio').hidden = true;
  $('spotlight-pattern-studio').removeAttribute('href');
  $('swatch-status').hidden = false;
  $('swatch-status').textContent = 'Preparing the repeat…';
}

async function renderSwatch(motif, bytes, token) {
  const job = ++swatchJob;
  swatchPending = true;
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
    if (job === swatchJob) swatchPending = false;
  }
}
function updateMotion() {
  const stopped = paused || reduced.matches || document.hidden;
  document.body.dataset.paused = String(stopped);
  const button = $('spotlight-pause');
  button.textContent = reduced.matches ? 'Motion off' : paused ? 'Resume' : 'Pause';
  button.setAttribute('aria-label', reduced.matches ? 'Motion reduced' : paused ? 'Resume motion' : 'Pause motion');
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
    const assetUrl = new URL(descriptor.path, indexUrl);
    assetUrl.searchParams.set('v', descriptor.sha256);
    const response = await fetch(assetUrl, { signal: controller.signal });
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
    syncSwatch();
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
  input.value = spotlightStyle(motif, preferredStyle);
}

const currentSpotlightUrl = () => spotlightUrl(location.href, selected, $('spotlight-style').value);

function updateStudioLink() {
  const studio = new URL('../../pattern-studio/', location.href);
  const style = $('spotlight-style').value;
  const usePicks = picks.active && picks.ids.includes(selected) && SNOW_STYLES.includes(style);
  const split = usePicks && studioGroups(picks.ids.map(id => motifs.get(id)), style).length > 1;
  $('spotlight-studio').href = split ? './?gallery=1' : picksUrl(studio, usePicks ? picks.ids : [selected], style);
  setText('spotlight-studio', split ? 'Studio groups ↗' : usePicks ? 'Studio (' + picks.ids.length + ') ↗' : 'Studio ↗');
  $('back-to-snowfall').href = usePicks ? '../?picks=1&style=' + style : SNOW_STYLES.includes(style) ? '../?style=' + style : '../';
}

function showSelection(id, writeHistory = false) {
  const motif = motifs.get(id);
  clock.reset();
  clearArtwork();
  selected = motif?.id || null;
  setText('timer-label', picks.active ? picks.ids.length + (picks.ids.length === 1 ? ' pick' : ' picks') : 'Crystal timer');
  refreshLineStyle(motif);
  scheduleAdvance();
  $('share-fallback').close();
  $('source-disclosure').close();
  setText('action-status', '');
  $('spotlight-share').disabled = !motif;
  $('spotlight-source').disabled = !motif;
  $('spotlight-studio').hidden = !motif;
  $('spotlight-explorer').hidden = !motif;
  if (motif) $('spotlight-explorer').href = '../../crystal-explorer/?motif=' + encodeURIComponent(motif.id);
  $('source-link').hidden = !motif;
  for (const key of ['geometry', 'source-credit', 'source-details']) setText(key, '');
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
  setText('geometry', SPOTLIGHT_CARDS[motif.id]?.geometry ?? card.facet?.description ?? 'Historical snow crystal drawing.');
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
  const id = spotlightStep(currentCycle(), selected, direction);
  if (id) showSelection(id, true);
}
const picker = $('crystal-gallery');
const grid = $('gallery-grid');
const search = $('gallery-search');
const tiles = new Map();
const galleryStyle = $('gallery-style');
const onlyPicks = $('gallery-only');
let draft = null;

function updatePickActions() {
  const play = $('gallery-play');
  $('gallery-hint').hidden = !!draft || !!picks.ids.length;
  $('gallery-edit').hidden = !!draft;
  $('gallery-clear').hidden = !draft;
  $('gallery-clear').disabled = !draft?.size;
  play.hidden = !draft && !picks.ids.length;
  play.disabled = !!draft && !draft.size && !picks.ids.length;
  if (draft) {
    play.textContent = draft.size === 0 && picks.ids.length ? 'Remove saved picks' :
      (draft.size < 2 || reduced.matches ? 'Save' : 'Save & play') + ' (' + draft.size + ')';
  } else {
    setText('gallery-edit', picks.ids.length ? 'Edit picks (' + picks.ids.length + ')' : 'Select multiple');
    play.textContent = picks.active ? 'Use all crystals' : 'Use saved picks';
  }
}

function setEditing(editing) {
  draft = editing ? new Set(picks.ids) : null;
  $('gallery-uses').hidden = editing || !picks.ids.length;
  if (!editing && picks.ids.length) {
    const groups = studioGroups(picks.ids.map(id => motifs.get(id)), picks.style);
    linkStudioGroups($('picks-group'), $('picks-studio'), new URL('../../pattern-studio/', location.href), groups, picks.style);
  }
  picker.dataset.editing = String(editing);
  setText('gallery-heading', editing ? 'Choose crystals' : 'Crystal gallery');
  setText('gallery-close', editing ? 'Cancel' : 'Close');
  $('gallery-current').hidden = editing;
  onlyPicks.hidden = galleryStyle.hidden = !editing;
  onlyPicks.setAttribute('aria-pressed', 'false');
  for (const [id, tile] of tiles) {
    if (editing) tile.setAttribute('aria-pressed', String(draft.has(id)));
    else tile.removeAttribute('aria-pressed');
  }
  updatePickActions();
}


function filterGallery(reset = true) {
  let count = 0;
  const only = onlyPicks.getAttribute('aria-pressed') === 'true';
  for (const [id, button] of tiles) {
    button.hidden = (only && !draft.has(id)) || !matchesCrystal(motifs.get(id), button.title, search.value);
    if (!button.hidden) count++;
  }
  if (reset) grid.scrollTop = 0;
  setText('gallery-count', count === tiles.size ? count + ' crystals' :
    count ? count + ' of ' + tiles.size + ' crystals' : only ? 'No matching picks. Turn off Picks only to see all.' : 'No matches. Try “fern” or a page number.');
}

function crystalTile(motif) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = spotlightCard(motif, SPOTLIGHT_CARDS).title;
  const code = crystalCode(motif.id);
  button.setAttribute('aria-label', code + ' · ' + button.title);
  const image = new Image(180, 180);
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('error', () => {
    image.alt = 'No preview';
  });
  button.append(image, code);
  button.addEventListener('click', () => {
    if (draft) {
      if (!draft.delete(motif.id)) draft.add(motif.id);
      button.setAttribute('aria-pressed', String(draft.has(motif.id)));
      updatePickActions();
      if (onlyPicks.getAttribute('aria-pressed') === 'true') filterGallery(false);
      return;
    }
    picker.close();
    // Back should restore the crystal seen before browsing, even after auto-advance.
    if (selected) history.replaceState(null, '', currentSpotlightUrl());
    showSelection(motif.id, motif.id !== selected);
  });
  tiles.set(motif.id, button);
  grid.append(button);
  return button;
}

function renderTiles(lineStyle) {
  for (const motif of motifs.values()) {
    const tile = tiles.get(motif.id) ?? crystalTile(motif);
    const style = spotlightStyle(motif, lineStyle);
    const thumb = artworkForStyle(motif, style).assets.thumb;
    const url = new URL(thumb.path, indexUrl);
    url.searchParams.set('v', thumb.sha256);
    const image = tile.firstElementChild;
    if (image.src !== url.href || (image.complete && !image.naturalWidth)) {
      image.alt = '';
      image.src = url.href;
    }
    if (motif.id === selected) tile.setAttribute('aria-current', 'true');
    else tile.removeAttribute('aria-current');
  }
}

$('spotlight-gallery').addEventListener('click', () => {
  const returning = tiles.has(selected);
  renderTiles(preferredStyle);
  setEditing(false);
  $('gallery-current').disabled = !selected;
  search.value = '';
  picker.showModal();
  filterGallery();
  if (returning) tiles.get(selected).scrollIntoView({ block: 'center' });
  scheduleAdvance();
});
search.addEventListener('input', () => filterGallery());
$('gallery-edit').addEventListener('click', () => {
  galleryStyle.value = picks.ids.length ? picks.style : SNOW_STYLES.includes(preferredStyle) ? preferredStyle : 'clean';
  setEditing(true);
  renderTiles(galleryStyle.value);
  galleryStyle.focus();
});
galleryStyle.addEventListener('change', () => renderTiles(galleryStyle.value));
onlyPicks.addEventListener('click', () => {
  onlyPicks.setAttribute('aria-pressed', String(onlyPicks.getAttribute('aria-pressed') !== 'true'));
  search.value = '';
  filterGallery();
});
$('gallery-clear').addEventListener('click', () => {
  draft.clear();
  for (const tile of tiles.values()) tile.setAttribute('aria-pressed', 'false');
  onlyPicks.setAttribute('aria-pressed', 'false');
  updatePickActions();
  filterGallery();
});
$('gallery-play').addEventListener('click', () => {
  if (draft) {
    preferredStyle = galleryStyle.value;
    picks = { ids: [...draft], active: draft.size > 0, style: preferredStyle };
  } else {
    picks.active = !picks.active;
    if (picks.active) preferredStyle = picks.style;
  }
  picker.close();
  if (picks.active && picks.ids.length > 1 && !reduced.matches) {
    timerPreference = String(seconds || 40);
    try { localStorage.setItem(timerKey, timerPreference); } catch {}
    setTimer(timerPreference);
  }
  const cycle = currentCycle();
  showSelection(cycle.includes(selected) ? selected : cycle[0]);
  history.replaceState(null, '', currentSpotlightUrl());
  savePicks();
});
$('gallery-current').addEventListener('click', () => {
  search.value = '';
  filterGallery();
  const current = tiles.get(selected);
  current.focus({ preventScroll: true });
  current.scrollIntoView({ block: 'center' });
});
$('spotlight-prev').addEventListener('click', () => navigate(-1));
$('spotlight-next').addEventListener('click', () => navigate(1));
$('spotlight-style').addEventListener('change', () => {
  if (!selected) return;
  preferredStyle = $('spotlight-style').value;
  $('share-fallback').close();
  setText('action-status', '');
  if (picks.active && SNOW_STYLES.includes(preferredStyle)) {
    picks.style = preferredStyle;
    savePicks();
  }
  clock.reset();
  scheduleAdvance();
  updateStudioLink();
  history.replaceState(null, '', currentSpotlightUrl());
  loadArtwork(motifs.get(selected));
});
$('spotlight-details').addEventListener('click', () => showFocusView(!focusView));
for (const name of ['about', 'repeat']) {
  $('spotlight-' + name + '-toggle').addEventListener('click', () => {
    panels[name] = !panels[name];
    try { localStorage.setItem(panelsKey, JSON.stringify(panels)); } catch {}
    refreshPanels();
  });
}
refreshPanels();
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
$('spotlight-source').addEventListener('click', () => {
  $('source-disclosure').showModal();
  scheduleAdvance();
});
for (const id of ['source-disclosure', 'share-fallback', 'crystal-gallery']) $(id).addEventListener('close', scheduleAdvance);
document.addEventListener('focusin', scheduleAdvance);
document.addEventListener('focusout', () => queueMicrotask(scheduleAdvance));
$('spotlight-pause').addEventListener('click', () => { paused = !paused; updateMotion(); });
reduced.addEventListener('change', () => { if (reduced.matches) paused = true; updateMotion(); });
document.addEventListener('visibilitychange', () => {
  updateMotion();
  if (document.hidden && request) { request.abort(); request = null; generation++; }
  else if (!document.hidden && selected && !objectUrl && !request) loadArtwork(motifs.get(selected));
  else syncSwatch();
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
    else syncSwatch();
  }
});
function readLocation() {
  if (!loaded) return;
  picker.close();
  const params = new URL(location.href).searchParams;
  const id = params.get('motif');
  const style = params.get('style');
  const linkedStyle = SNOW_STYLES.includes(style) || style === 'geometry' ? style : null;
  preferredStyle = picks.active && !id ? picks.style : linkedStyle ?? prefs.artwork;
  const cycle = currentCycle();
  const start = preferredStyle === 'symmetric' ? Math.floor(Math.random() * cycle.length) : 0;
  const initial = id ?? cycle[start] ?? order[0];
  if (preferredStyle === 'symmetric' && !motifs.get(initial)?.variants?.symmetric && motifs.has(initial)) {
    preferredStyle = motifs.get(initial).variants?.clean ? 'clean' : 'historical';
  }
  setTimer(timerPreference, id !== null);
  showSelection(initial);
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
    if (!$('share-fallback').open) $('share-fallback').showModal();
    $('share-url').focus();
    $('share-url').select();
    setText('action-status', 'Select and copy the share link.');
    scheduleAdvance();
  }
});
async function start() {
  try {
    const response = await fetch(indexUrl, { cache: 'no-cache' });
    if (!response.ok) throw new Error('Collection unavailable');
    const index = validateIndex(await response.json(), indexUrl);
    release = index.version;
    motifs = new Map(index.motifs.map(motif => [motif.id, motif]));
    try {
      const saved = JSON.parse(localStorage.getItem(picksKey));
      picks = spotlightPicks(saved, motifs);
      picks.style = SNOW_STYLES.includes(saved?.style) ? saved.style : prefs.artwork;
    } catch {}
    order = spotlightOrder(index.motifs, SPOTLIGHT_CARDS);
    loaded = true;
    $('spotlight-gallery').disabled = $('spotlight-prev').disabled = $('spotlight-next').disabled = !order.length;
    readLocation();
    if (new URL(location.href).searchParams.get('gallery') === '1') $('spotlight-gallery').click();
  } catch {
    setText('spotlight-title', 'Collection unavailable');
    clearSwatch();
    setText('swatch-status', 'Repeat preview unavailable.');
    setText('art-status', 'The collection could not be loaded. Return to Snowfall or reload this page.');
    setText('action-status', 'Please reload to try again.');
  }
}
start();
