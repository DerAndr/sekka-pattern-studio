import { validateIndex, artworkForStyle } from '../pattern-studio/collection.mjs?v=20261230d';
import { SCENES, TRACKS, lightScene, scenePreferences, SNOW_STYLES, snowMotifs } from './scene-settings.mjs?v=snow-sym1';
import { MORPHOLOGY_FACETS, motifFacets } from '../pattern-studio/motif-morphology.mjs?v=20261222g';
import { SnowfallSimulation } from './physics.mjs';
import { linkStudioGroups, picksKey, studioGroups, spotlightPicks } from './spotlight-data.mjs?v=party1';
import { mountNewYear } from './new-year.mjs?v=village1';
import { festival } from './festival.mjs?v=village1';
import { ShakeDetector, hasMotionData, scatterPlayingSnow } from './motion.mjs?v=20261221d';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const INDEX = new URL('../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
const audio = $('soundtrack');
const preferenceKey = 'sekka-snowfall-settings-v1';
function readPreferences() {
  try { return scenePreferences(JSON.parse(localStorage.getItem(preferenceKey)), matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch { return scenePreferences({}, matchMedia('(prefers-reduced-motion: reduce)').matches); }
}
let preferences = readPreferences();
const linkedStyle = new URL(location.href).searchParams.get('style');
if (SNOW_STYLES.includes(linkedStyle)) preferences.artwork = linkedStyle;
let spriteTint = '#ffffff';
let readyMotifs = [];
let readyStyle;
let spotlightIndex = -1;
let currentTrack = 'satie';
let catalogue;
let savedPicks = [];
let newYear;
let simulation;
let sprites = [];
let atlasRequest;
let width = 0;
let height = 0;
let bankGradient;
let frame = 0;
let lastTime = 0;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let paused = motionPreference.matches;
let restoreFocusId = 'hide-controls';
let seed = crypto.getRandomValues(new Uint32Array(1))[0];
let readyCount = 0;
let failedCount = 0;
let shakeEnabled = false;
let detector;
let motionTimer = 0;
let motionSeen = false;
let shakeRequestPending = false;
let resumeShake = false;

function message(text, announcement = null) {
  $('status').textContent = text;
  if (announcement !== null && $('loading-announcement').textContent !== announcement) {
    $('loading-announcement').textContent = announcement;
  }
}

function updateBankGradient() {
  const [light, shadow] = document.body.dataset.light === 'true' ? ['#e9f1f1', '#a3bac7'] : ['#e6f4ff', '#7594ac'];
  bankGradient = ctx.createLinearGradient(0, height * .83, 0, height);
  bankGradient.addColorStop(0, light);
  bankGradient.addColorStop(1, shadow);
}

function savePreferences() {
  preferences = scenePreferences({
    theme: $('theme').value, base: $('background-color').value, glow: $('glow-color').value,
    animated: $('animate-background').checked, clock: $('show-clock').checked, spotlight: $('show-spotlight').checked,
    artwork: $('artwork').value, artworkVersion: 2,
    density: Number($('density').value), wind: Number($('wind').value), speed: Number($('speed').value),
    track: $('track').value, volume: Number($('volume').value),
  });
  try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch {}
}

function updateClock() {
  const clock = $('scene-clock');
  clock.hidden = !$('show-clock').checked;
  if (clock.hidden) return;
  const now = new Date();
  $('clock-time').dateTime = now.toISOString();
  $('clock-time').textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  $('clock-date').textContent = now.toLocaleDateString('en-GB', { weekday: 'short', month: 'short', day: 'numeric' });
}

function updateSpotlight(advance = false) {
  const link = $('crystal-spotlight');
  link.hidden = !$('show-spotlight').checked || !readyMotifs.length;
  if (link.hidden) return;
  if (advance || spotlightIndex < 0) spotlightIndex = (spotlightIndex + 1) % readyMotifs.length;
  spotlightIndex %= readyMotifs.length;
  const motif = readyMotifs[spotlightIndex];
  const facet = MORPHOLOGY_FACETS.find(item => motifFacets(motif.id).includes(item.id));
  $('spotlight-image').src = sprites[spotlightIndex].toDataURL('image/png');
  link.title = facet ? `${facet.ja} (${facet.reading}) · ${facet.label}. ${facet.description}` : 'Open this historical crystal in Crystal Spotlight';
  $('spotlight-title').textContent = facet ? `${facet.ja} · ${facet.reading}` : 'Snow crystal';
  $('spotlight-detail').textContent = `${motif.id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C')} · Spotlight ↗`;
  const url = new URL('./spotlight/', location.href);
  url.searchParams.set('motif', motif.id);
  url.searchParams.set('style', readyStyle);
  link.href = url.href;
}

function applyScene() {
  const base = $('background-color').value;
  const glow = $('glow-color').value;
  const light = lightScene(base, glow);
  document.body.dataset.theme = $('theme').value;
  document.body.dataset.light = String(light);
  document.body.dataset.animateBackground = String($('animate-background').checked);
  document.body.style.setProperty('--base', base);
  document.body.style.setProperty('--glow', glow);
  const nextTint = light && document.body.dataset.newYear !== 'true' ? '#314155' : '#ffffff';
  if (nextTint !== spriteTint) {
    spriteTint = nextTint;
    for (const sprite of sprites) {
      const surface = sprite.getContext('2d');
      surface.globalCompositeOperation = 'source-in';
      surface.fillStyle = spriteTint;
      surface.fillRect(0, 0, sprite.width, sprite.height);
      surface.globalCompositeOperation = 'source-over';
    }
    updateSpotlight();
  }
  updateBankGradient();
  render();
}

function updateSpeed() {
  const speed = Number($('speed').value);
  $('speed-value').textContent = `${speed}×`;
}

function updateDensity() {
  const density = Number($('density').value);
  $('density-value').textContent = `${Math.round(density * 100)}%`;
  simulation?.setDensity(density);
  if (paused) render();
}

function chooseScene() {
  const preset = SCENES[$('theme').value];
  if (preset) {
    $('background-color').value = preset.base;
    $('glow-color').value = preset.glow;
    $('density').value = preset.density;
    $('wind').value = preset.wind;
    updateDensity();
    updateWind();
  }
  applyScene();
  savePreferences();
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(8_000_000 / (width * height)));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.imageSmoothingQuality = 'medium';
  updateBankGradient();
  if (simulation) simulation.resize(width, height);
  render();
}

async function verifiedBytes(descriptor, signal) {
  const url = new URL(descriptor.path, INDEX);
  url.searchParams.set('v', descriptor.sha256);
  let response;
  try { response = await fetch(url, { signal }); }
  catch (error) {
    if (signal.aborted) throw error;
    response = await fetch(url, { signal, cache: 'reload' });
  }
  if (!response.ok) throw new Error('Crystal artwork returned HTTP ' + response.status);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== descriptor.bytes) throw new Error('Crystal artwork size mismatch');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = [...digest].map(n => n.toString(16).padStart(2, '0')).join('');
  if (hash !== descriptor.sha256) throw new Error('Crystal artwork hash mismatch');
  return bytes;
}

async function bitmapFromPng(bytes) {
  const blob = new Blob([bytes], { type: 'image/png' });
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* Older browsers use an Image. */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    const loaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
    });
    image.src = url;
    await loaded;
    return image;
  } finally { URL.revokeObjectURL(url); }
}

// The verified thumbnails are dark ink on paper. Use their luminance as a
// transparent mask, once per motif, so each frame simply draws a cached sprite.
async function makeSprite(motif, style, signal) {
  const artwork = artworkForStyle(motif, style);
  const bytes = await verifiedBytes(artwork.assets.thumb, signal);
  const bitmap = await bitmapFromPng(bytes);
  // Thin symmetric strokes can disappear when sampled at falling-snow sizes.
  // Average them into a smaller sprite once, before the per-frame rotation.
  const size = style === 'symmetric' ? 64 : 128;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const surface = sprite.getContext('2d', { willReadFrequently: true });
  surface.imageSmoothingQuality = 'high';
  const scale = size / Math.max(bitmap.width, bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  surface.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
  if (bitmap.close) bitmap.close();
  const data = surface.getImageData(0, 0, size, size);
  const tint = spriteTint.slice(1).match(/.{2}/g).map(value => parseInt(value, 16));
  for (let i = 0; i < data.data.length; i += 4) {
    const light = (data.data[i] * 77 + data.data[i + 1] * 150 + data.data[i + 2] * 29) / 256;
    data.data[i + 3] *= Math.pow(Math.max(0, 1 - light / 255), style === 'symmetric' ? .48 : .62);
    data.data[i] = tint[0]; data.data[i + 1] = tint[1]; data.data[i + 2] = tint[2];
  }
  surface.putImageData(data, 0, 0);
  return sprite;
}

function makeSimulation() {
  return new SnowfallSimulation({ width, height, seed, density: Number($('density').value),
    wind: Number($('wind').value), motifCount: Math.max(1, sprites.length) });
}

function drawCrystal(particle, opacity) {
  const sprite = sprites[particle.motif];
  if (!sprite) return;
  ctx.save();
  ctx.translate(particle.x, particle.y);
  ctx.rotate(particle.angle);
  ctx.globalAlpha = opacity;
  ctx.drawImage(sprite, -particle.radius, -particle.radius, particle.radius * 2, particle.radius * 2);
  ctx.restore();
}

function drawFallingCrystal(particle) {
  const opacity = .34 + .62 * particle.depth;
  drawCrystal(particle, opacity);
  if (particle.x < particle.radius) drawCrystal({ ...particle, x: particle.x + width }, opacity);
  else if (particle.x > width - particle.radius) drawCrystal({ ...particle, x: particle.x - width }, opacity);
}

function render() {
  ctx.clearRect(0, 0, width, height);
  if (!simulation || !bankGradient) return;
  newYear?.backdrop(ctx, width, height, sprites);
  const bank = simulation.bank;
  if (bank.length > 1) {
    const step = width / (bank.length - 1);
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height - bank[0]);
    for (let i = 1; i < bank.length - 1; i++) {
      const x = step * i;
      const nextY = height - (bank[i] + bank[i + 1]) / 2;
      ctx.quadraticCurveTo(x, height - bank[i], x + step / 2, nextY);
    }
    ctx.lineTo(width, height - bank[bank.length - 1]);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = bankGradient;
    ctx.globalAlpha = .8;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const flake of simulation.settled) {
    if (flake.y - flake.radius <= simulation.groundAt(flake.x)) drawCrystal(flake, .43);
  }
  // Depth changes the visual transparency. All geometry is in CSS pixels.
  for (const flake of simulation.particles) drawFallingCrystal(flake);
  newYear?.paint(ctx, width, height, sprites);
}

function animate(time) {
  frame = 0;
  const seconds = lastTime ? (time - lastTime) / 1000 : 0;
  lastTime = time;
  if (paused || document.hidden || !simulation) return;
  simulation.step(seconds * preferences.speed);
  render();
  frame = requestAnimationFrame(animate);
}

function updatePlayback() {
  document.body.dataset.paused = String(paused || document.hidden);
  if (!document.hidden) updateClock();
  $('pause').disabled = !simulation;
  $('reset').disabled = !simulation;
  $('stir').disabled = !simulation || paused;
  $('pause').textContent = paused ? 'Play' : 'Pause';
  newYear?.controls();
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  lastTime = 0;
  if (!paused && !document.hidden && simulation) frame = requestAnimationFrame(animate);
  else render();
}

function orderMotifs(motifs) {
  // The atlas begins with representatives from throughout the collection and
  // gradually adds the rest; inputs and artwork identities remain authentic.
  const order = [];
  const stride = motifs.length % 17 ? 17 : 1;
  for (let i = 0; i < motifs.length; i++) order.push(motifs[(seed + i * stride) % motifs.length]);
  return order;
}

function refreshPicks() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(picksKey)); } catch {}
  const byId = new Map(catalogue.motifs.map(m => [m.id, m]));
  const picks = spotlightPicks(saved, byId);
  savedPicks = picks.ids.map(id => byId.get(id));
  const params = new URL(location.href).searchParams;
  $('snow-picks').hidden = !savedPicks.length;
  $('picks-toggle').checked = savedPicks.length > 0 && (params.has('picks') ? params.get('picks') === '1' : picks.active);
  $('picks-label').textContent = 'Snow with my picks (' + savedPicks.length + ')';
  if ($('picks-toggle').checked && !params.has('style') && SNOW_STYLES.includes(saved?.style)) $('artwork').value = saved.style;
}

$('picks-toggle').addEventListener('change', () => {
  const url = new URL(location.href);
  url.searchParams.set('picks', $('picks-toggle').checked ? '1' : '0');
  history.replaceState(null, '', url);
  refreshPicks();
  loadAtlas();
});

async function loadAtlas() {
  atlasRequest?.abort();
  const controller = new AbortController();
  atlasRequest = controller;
  const { signal } = controller;
  const style = $('artwork').value;
  document.querySelector('.spotlight-entry').href = './spotlight/?style=' + style;
  const picked = $('picks-toggle').checked;
  const motifs = orderMotifs(snowMotifs(picked ? savedPicks : catalogue.motifs, style));
  const studio = $('snow-studio');
  studio.hidden = !picked;
  linkStudioGroups($('snow-group'), studio, new URL('../pattern-studio/', location.href), picked ? studioGroups(savedPicks, style) : [], style);
  if (picked) {
    simulation = null;
    sprites = [];
    readyMotifs = [];
    updateSpotlight();
    updatePlayback();
  }
  const next = [];
  const nextMotifs = [];
  readyCount = 0;
  failedCount = 0;
  message('Preparing snow crystals…', 'Preparing snow crystals…');
  try {
    for (let offset = 0; offset < motifs.length; offset += 6) {
      if (signal.aborted) return;
      const batch = await Promise.allSettled(motifs.slice(offset, offset + 6).map(m => makeSprite(m, style, signal)));
      if (signal.aborted) return;
      for (const [index, item] of batch.entries()) {
        if (item.status === 'fulfilled') { next.push(item.value); nextMotifs.push(motifs[offset + index]); }
        else failedCount++;
      }
      readyCount = next.length;
      if (next.length && sprites !== next) {
        sprites = next;
        readyMotifs = nextMotifs;
        readyStyle = style;
        spotlightIndex = -1;
        updateSpotlight();
        simulation = makeSimulation();
        updatePlayback();
      } else if (simulation && sprites === next) simulation.setMotifCount(next.length);
      message(`${readyCount} of ${motifs.length} crystals ready${failedCount ? ` · ${failedCount} unavailable` : ''}`);
      if (offset + 6 < motifs.length) await new Promise(resolve => setTimeout(resolve, offset === 0 ? 50 : 180));
    }
    if (!next.length) {
      const error = 'No verified artwork loaded. Change artwork style to retry.';
      message(error, error);
    } else if (failedCount) {
      const warning = `${readyCount} crystals ready · ${failedCount} unavailable`;
      message(warning, warning);
    } else message(picked ? 'Snowing with ' + readyCount + ' Spotlight ' + (readyCount === 1 ? 'pick' : 'picks') : '', 'Snow crystals ready.');
  } catch (error) {
    if (!signal.aborted) {
      const warning = error.message || 'Could not load snow crystals.';
      message(warning, warning);
    }
  }
}

function togglePause() {
  paused = !paused;
  updatePlayback();
}

function resetDrift() {
  seed = crypto.getRandomValues(new Uint32Array(1))[0];
  simulation?.reset(seed);
  render();
}

function stirSnow() {
  scatterPlayingSnow(simulation, paused, { x: Math.random() - .5, y: -.3, strength: .8 });
}

function receiveMotion(event) {
  if (document.hidden || !detector) return;
  if (!motionSeen && hasMotionData(event)) {
    motionSeen = true;
    clearTimeout(motionTimer);
    $('shake-enable').textContent = 'Disable shake';
    $('shake-enable').dataset.active = 'true';
    $('motion-status').textContent = 'Shake is on. Shake your phone while the snowfall plays.';
  }
  const orientation = window.screen.orientation?.angle ?? window.orientation ?? 0;
  const impulse = detector.update(event, performance.now(), Number(orientation) || 0);
  scatterPlayingSnow(simulation, paused, impulse);
}

function stopShake() {
  window.removeEventListener('devicemotion', receiveMotion);
  clearTimeout(motionTimer);
  shakeEnabled = false;
  motionSeen = false;
  detector = null;
  $('shake-enable').dataset.active = 'false';
  $('shake-enable').textContent = 'Enable shake';
}

function beginShake() {
  detector = new ShakeDetector();
  motionSeen = false;
  window.addEventListener('devicemotion', receiveMotion, { passive: true });
  shakeEnabled = true;
  $('shake-enable').textContent = 'Cancel check';
  $('motion-status').textContent = 'Checking motion. Move your phone gently to test its sensor.';
  motionTimer = setTimeout(() => {
    if (!shakeEnabled || motionSeen) return;
    stopShake();
    $('shake-enable').textContent = 'Retry shake';
    $('motion-status').textContent = 'No motion data received. Check your browser’s motion sensor permissions and retry, or use Stir snow.';
  }, 4500);
}

async function enableShake() {
  if (shakeRequestPending) return;
  shakeRequestPending = true;
  $('shake-enable').disabled = true;
  $('shake-enable').textContent = 'Checking…';
  $('motion-status').textContent = 'Checking motion sensor permission…';
  try {
    const motion = window.DeviceMotionEvent;
    if (typeof motion?.requestPermission === 'function' && await motion.requestPermission() !== 'granted') throw new Error('Permission not granted');
    beginShake();
  } catch {
    stopShake();
    $('motion-status').textContent = 'Motion permission was not granted. Check the browser’s site permissions and tap Enable shake again.';
  } finally {
    shakeRequestPending = false;
    $('shake-enable').disabled = false;
  }
}

function toggleShake() {
  if (shakeRequestPending) return;
  if (shakeEnabled) {
    stopShake();
    $('motion-status').textContent = 'Phone shake is off. Tap Enable shake to turn it on again.';
    return;
  }
  enableShake();
}

function updateWind() {
  const wind = Number($('wind').value);
  simulation?.setWind(wind);
  $('wind-value').textContent = Math.abs(wind) < .05 ? 'Calm' : `${Math.abs(wind) > .55 ? 'Strong' : 'Gentle'} ${wind < 0 ? 'left' : 'right'}`;
}

let lastAudibleVolume = preferences.volume || 0.85;
let musicError = '';

function updateMusicButton() {
  const playing = !audio.paused && !audio.ended && !audio.error;
  $('music').textContent = playing ? (audio.readyState < 3 ? 'Stop loading' : 'Stop music') : 'Play music';
  $('music').dataset.playing = String(playing && audio.readyState >= 3);
  newYear?.controls();
  $('volume').value = audio.volume;
  $('volume-value').textContent = $('volume').disabled ? 'Device control' : `${Math.round(audio.volume * 100)}%`;
  $('volume-note').hidden = !$('volume').disabled;
  const notice = musicError || (playing && !isParty() ? `♪ ${TRACKS[currentTrack].credit.split(' · ')[0]}` : '');
  if ($('music-status').textContent !== notice) $('music-status').textContent = notice;
}

function setMusicVolume(value) {
  try { audio.volume = value; } catch { /* Some mobile browsers use hardware volume only. */ }
  $('volume').disabled = Math.abs(audio.volume - value) > .005;
  if (audio.volume > 0) lastAudibleVolume = audio.volume;
  updateMusicButton();
}

function updateTrackCredit() {
  const track = TRACKS[currentTrack];
  const source = document.createElement('a');
  source.href = track.source;
  source.target = '_blank';
  source.rel = 'noopener';
  source.textContent = 'CC0 source';
  $('track-credit').replaceChildren(document.createTextNode(track.credit + ' · '), source, document.createTextNode('.'));
}

const isParty = () => document.body.dataset.newYear === 'true';
const villageTrack = $('village-track');
try { if (localStorage.getItem('sekka-village-track') === 'swing') villageTrack.value = 'swing'; } catch {}
villageTrack.addEventListener('change', () => {
  try { localStorage.setItem('sekka-village-track', villageTrack.value); } catch {}
  switchSoundtrack(true);
});
function switchSoundtrack(enabled) {
  villageTrack.hidden = !enabled || document.body.dataset.festival !== 'village';
  const playing = !audio.paused && !audio.ended;
  audio.loop = enabled || $('track').value !== 'shuffle';
  musicError = '';
  if (playing) playMusic();
  else updateMusicButton();
}

function selectTrack(advance = false) {
  const selected = $('track').value;
  if (selected === 'shuffle') {
    const choices = Object.keys(TRACKS).filter(id => id !== currentTrack);
    if (advance) currentTrack = choices[Math.floor(Math.random() * choices.length)];
  } else currentTrack = selected;
  audio.loop = selected !== 'shuffle';
  updateTrackCredit();
}

async function playMusic() {
  musicError = '';
  try {
    const id = !isParty() ? currentTrack : villageTrack.hidden ? 'swing' : villageTrack.value;
    if (audio.dataset.track !== id) {
      audio.dataset.track = id;
      const file = id === 'waltz' ? 'lantern-waltz.mp3' : id === 'swing' ? 'midnight-swing.mp3' : TRACKS[id].file;
      audio.src = new URL('../../public_assets/audio/' + file, import.meta.url).href;
    } else if (audio.error) audio.load();
    audio.muted = false;
    if (audio.volume === 0) setMusicVolume(lastAudibleVolume);
    const playback = audio.play();
    updateMusicButton();
    await playback;
  } catch (error) {
    if (error.name === 'NotAllowedError') musicError = 'Your browser blocked music. Tap Play music again or check audio permissions.';
    else if (error.name !== 'AbortError') musicError = 'Music could not start. Tap Play music to retry.';
  }
  updateMusicButton();
}

function toggleMusic() {
  musicError = '';
  if (audio.paused || audio.ended || audio.error) playMusic();
  else { audio.pause(); updateMusicButton(); }
}

function changeTrack() {
  const playing = !audio.paused && !audio.ended;
  selectTrack(true);
  musicError = '';
  if (playing) playMusic();
  else updateMusicButton();
  savePreferences();
}

function setSettingsOpen(open) {
  document.body.dataset.settings = String(open);
  $('settings').hidden = !open;
  $('settings-toggle').setAttribute('aria-expanded', String(open));
  if (open) $('settings').scrollTop = 0;
}

function closeSettings() {
  setSettingsOpen(false);
  $('settings-toggle').focus({ preventScroll: true });
}

function showControls() {
  document.body.dataset.focus = 'false';
  $('show-controls').hidden = true;
  $(restoreFocusId).focus({ preventScroll: true });
}

function hideControls(returnTo = 'hide-controls') {
  restoreFocusId = returnTo;
  setSettingsOpen(false);
  document.body.dataset.focus = 'true';
  $('show-controls').hidden = false;
  $('show-controls').focus({ preventScroll: true });
}

function supportsFullscreen() {
  return document.fullscreenEnabled !== false && typeof document.documentElement.requestFullscreen === 'function';
}

function updateFullscreenButton() {
  if (document.fullscreenElement) $('fullscreen').textContent = 'Exit full screen';
  else if (supportsFullscreen()) $('fullscreen').textContent = 'Full screen';
  else {
    $('fullscreen').textContent = 'Immersive view';
    $('fullscreen-status').textContent = 'Browser full screen is unavailable. Immersive view hides the controls within this page.';
  }
}

async function toggleFullscreen() {
  if (!supportsFullscreen() && !document.fullscreenElement) {
    hideControls('settings-toggle');
    return;
  }
  $('fullscreen-status').textContent = '';
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      if (!document.fullscreenElement) throw new Error('Full screen did not start');
      hideControls('settings-toggle');
    }
  } catch {
    $('fullscreen-status').textContent = 'Full screen could not change. Use Hide controls for immersive view.';
  }
}

for (const [id, value] of Object.entries({
  theme: preferences.theme, 'background-color': preferences.base, 'glow-color': preferences.glow,
  artwork: preferences.artwork, density: preferences.density, wind: preferences.wind, speed: preferences.speed,
  track: preferences.track, volume: preferences.volume,
})) $(id).value = value;
$('animate-background').checked = preferences.animated;
$('show-clock').checked = preferences.clock;
$('show-spotlight').checked = preferences.spotlight;
selectTrack();
applyScene();
updateDensity();
updateSpeed();
updateWind();
updateClock();
setInterval(() => { if (!document.hidden) updateClock(); }, 15000);
setInterval(() => { if (!document.hidden && !paused) updateSpotlight(true); }, 24000);

$('pause').addEventListener('click', togglePause);
$('reset').addEventListener('click', resetDrift);
$('stir').addEventListener('click', stirSnow);
$('shake-enable').addEventListener('click', toggleShake);
const phoneControls = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 0 || matchMedia('(any-pointer:coarse), (max-width: 700px)').matches;
if (phoneControls) {
  $('motion-controls').hidden = false;
  if (!window.DeviceMotionEvent && !('ondevicemotion' in window)) {
    $('shake-enable').disabled = true;
    $('shake-enable').textContent = 'Shake unavailable';
    $('motion-status').textContent = 'Phone motion is unavailable in this browser. You can use Stir snow instead.';
  }
}
$('music').addEventListener('click', toggleMusic);
$('fullscreen').addEventListener('click', toggleFullscreen);
$('hide-controls').addEventListener('click', () => hideControls());
$('show-controls').addEventListener('click', showControls);
$('settings-toggle').addEventListener('click', () => setSettingsOpen($('settings').hidden));
$('settings-close').addEventListener('click', closeSettings);
updateFullscreenButton();
$('theme').addEventListener('change', chooseScene);
for (const id of ['background-color', 'glow-color']) $(id).addEventListener('input', () => {
  $('theme').value = 'custom';
  applyScene();
  savePreferences();
});
$('animate-background').addEventListener('change', () => { applyScene(); savePreferences(); });
$('show-clock').addEventListener('change', () => { updateClock(); savePreferences(); });
$('show-spotlight').addEventListener('change', () => { updateSpotlight(); savePreferences(); });
$('track').addEventListener('change', changeTrack);
$('artwork').addEventListener('change', () => {
  savePreferences();
  const url = new URL(location.href);
  if (url.searchParams.has('style') || $('picks-toggle').checked) {
    url.searchParams.set('style', preferences.artwork);
    history.replaceState(null, '', url);
  }
  if (catalogue) loadAtlas();
});
$('density').addEventListener('input', () => { updateDensity(); savePreferences(); });
$('speed').addEventListener('input', () => { updateSpeed(); savePreferences(); });
$('wind').addEventListener('input', () => { updateWind(); savePreferences(); });
$('volume').addEventListener('input', () => {
  const value = Number($('volume').value);
  if (value > 0) audio.muted = false;
  setMusicVolume(value);
  savePreferences();
});
setMusicVolume(preferences.volume);
for (const event of ['play', 'playing', 'pause', 'waiting', 'stalled', 'volumechange', 'ended']) audio.addEventListener(event, updateMusicButton);
audio.addEventListener('ended', () => { if (!isParty() && $('track').value === 'shuffle') { selectTrack(true); playMusic(); } });
audio.addEventListener('error', () => {
  musicError = 'Music could not load. Tap Play music to retry.';
  updateMusicButton();
});
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', updatePlayback);
document.addEventListener('fullscreenchange', () => {
  updateFullscreenButton();
  if (!document.fullscreenElement && document.body.dataset.focus === 'true') showControls();
  resize();
});
motionPreference.addEventListener?.('change', event => {
  if (event.matches) {
    paused = true;
    updatePlayback();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.dataset.focus === 'true') showControls();
  else if (e.key === 'Escape' && !$('settings').hidden) closeSettings();
  else if (e.code === 'Space' && e.target === document.body && simulation) { e.preventDefault(); togglePause(); }
});
window.addEventListener('pagehide', () => {
  if (frame) cancelAnimationFrame(frame);
  atlasRequest?.abort();
  resumeShake = shakeEnabled && motionSeen;
  if (shakeEnabled) {
    stopShake();
    $('motion-status').textContent = 'Move your phone to scatter snowflakes after enabling shake.';
  }
  audio.pause();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  if (resumeShake) beginShake();
  if (catalogue) { refreshPicks(); loadAtlas(); }
});

async function start() {
  resize();
  message('Preparing snow crystals…', 'Preparing snow crystals…');
  try {
    if (!crypto.subtle) throw new Error('Open the scene on HTTPS or localhost to verify artwork.');
    const response = await fetch(INDEX, { cache: 'no-cache' });
    if (!response.ok) throw new Error('The snow crystal collection is unavailable.');
    catalogue = validateIndex(await response.json(), INDEX);
    const artwork = $('artwork');
    for (const option of artwork.options) {
      const count = snowMotifs(catalogue.motifs, option.value).length;
      option.disabled = !count;
      option.textContent += ' · ' + count;
    }
    if (artwork.selectedOptions[0]?.disabled) artwork.value = [...artwork.options].find(o => !o.disabled).value;
    refreshPicks();
    await loadAtlas();
  } catch (error) {
    const warning = error.message || 'Could not load the collection.';
    message(warning, warning);
  }
}

newYear = mountNewYear({ closeSettings, applyScene, render, motionPreference, festival: festival(render, switchSoundtrack), switchSoundtrack });
updateMusicButton();
start();
