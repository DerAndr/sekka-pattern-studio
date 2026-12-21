import { validateIndex, artworkForStyle } from '../pattern-studio/collection.mjs';
import { SnowfallSimulation } from './physics.mjs';
import { ShakeDetector, hasMotionData, scatterPlayingSnow } from './motion.mjs?v=20261221d';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const INDEX = new URL('../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
const audio = $('soundtrack');
const themes = {
  midnight: ['#e6f4ff', '#7594ac'],
  aurora: ['#e6f8f2', '#82a5a6'],
  twilight: ['#f5ecff', '#958da6'],
};
let catalogue;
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
  const [light, shadow] = themes[$('theme').value];
  bankGradient = ctx.createLinearGradient(0, height * .83, 0, height);
  bankGradient.addColorStop(0, light);
  bankGradient.addColorStop(1, shadow);
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(8_000_000 / (width * height)));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  updateBankGradient();
  if (simulation) simulation.resize(width, height);
  render();
}

async function verifiedBytes(descriptor, signal) {
  let response;
  try { response = await fetch(new URL(descriptor.path, INDEX), { signal }); }
  catch (error) {
    if (signal.aborted) throw error;
    response = await fetch(new URL(descriptor.path, INDEX), { signal, cache: 'reload' });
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
  const size = 128;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const surface = sprite.getContext('2d', { willReadFrequently: true });
  const scale = size / Math.max(bitmap.width, bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  surface.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
  if (bitmap.close) bitmap.close();
  const data = surface.getImageData(0, 0, size, size);
  for (let i = 0; i < data.data.length; i += 4) {
    const light = (data.data[i] * 77 + data.data[i + 1] * 150 + data.data[i + 2] * 29) / 256;
    data.data[i + 3] *= Math.pow(Math.max(0, 1 - light / 255), .62);
    data.data[i] = data.data[i + 1] = data.data[i + 2] = 255;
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
}

function animate(time) {
  frame = 0;
  const seconds = lastTime ? (time - lastTime) / 1000 : 0;
  lastTime = time;
  if (paused || document.hidden || !simulation) return;
  simulation.step(seconds);
  render();
  frame = requestAnimationFrame(animate);
}

function updatePlayback() {
  $('pause').disabled = !simulation;
  $('reset').disabled = !simulation;
  $('stir').disabled = !simulation || paused;
  $('pause').textContent = paused ? 'Play' : 'Pause';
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
  const stride = 17;
  for (let i = 0; i < motifs.length; i++) order.push(motifs[(i * stride) % motifs.length]);
  return order.length === new Set(order).size ? order : [...motifs];
}

async function loadAtlas() {
  atlasRequest?.abort();
  const controller = new AbortController();
  atlasRequest = controller;
  const { signal } = controller;
  const style = $('artwork').value;
  const motifs = orderMotifs(catalogue.motifs.filter(m => style === 'historical' || m.variants?.clean));
  const next = [];
  readyCount = 0;
  failedCount = 0;
  message('Preparing snow crystals…', 'Preparing snow crystals…');
  try {
    for (let offset = 0; offset < motifs.length; offset += 6) {
      if (signal.aborted) return;
      const batch = await Promise.allSettled(motifs.slice(offset, offset + 6).map(m => makeSprite(m, style, signal)));
      if (signal.aborted) return;
      for (const item of batch) {
        if (item.status === 'fulfilled') next.push(item.value);
        else failedCount++;
      }
      readyCount = next.length;
      if (next.length && sprites !== next) {
        sprites = next;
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
    } else message('', 'Snow crystals ready.');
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

let lastAudibleVolume = Number($('volume').value);
let musicError = '';

function updateMusicButton() {
  const playing = !audio.paused && !audio.ended && !audio.error;
  $('music').textContent = playing ? (audio.readyState < 3 ? 'Stop loading' : 'Stop music') : 'Play music';
  $('music').dataset.playing = String(playing && audio.readyState >= 3);
  $('volume').value = audio.volume;
  $('volume-value').textContent = $('volume').disabled ? 'Device control' : `${Math.round(audio.volume * 100)}%`;
  $('volume-note').hidden = !$('volume').disabled;
  if ($('music-status').textContent !== musicError) $('music-status').textContent = musicError;
}

function setMusicVolume(value) {
  try { audio.volume = value; } catch { /* Some mobile browsers use hardware volume only. */ }
  $('volume').disabled = Math.abs(audio.volume - value) > .005;
  if (audio.volume > 0) lastAudibleVolume = audio.volume;
  updateMusicButton();
}

async function toggleMusic() {
  musicError = '';
  try {
    if (audio.paused || audio.ended || audio.error) {
      if (audio.error) audio.load();
      audio.muted = false;
      if (audio.volume === 0) setMusicVolume(lastAudibleVolume);
      const playback = audio.play();
      updateMusicButton();
      await playback;
    } else audio.pause();
  } catch (error) {
    if (error.name === 'NotAllowedError') musicError = 'Your browser blocked music. Tap Play music again or check audio permissions.';
    else if (error.name !== 'AbortError') musicError = 'Music could not start. Tap Play music to retry.';
  }
  updateMusicButton();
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
$('theme').addEventListener('change', () => { document.body.dataset.theme = $('theme').value; updateBankGradient(); render(); });
$('artwork').addEventListener('change', () => { if (catalogue) loadAtlas(); });
$('density').addEventListener('input', () => {
  const density = Number($('density').value);
  $('density-value').textContent = `${Math.round(density * 100)}%`;
  simulation?.setDensity(density);
  if (paused) render();
});
$('wind').addEventListener('input', updateWind);
$('volume').addEventListener('input', () => {
  const value = Number($('volume').value);
  if (value > 0) audio.muted = false;
  setMusicVolume(value);
});
setMusicVolume(lastAudibleVolume);
for (const event of ['play', 'playing', 'pause', 'waiting', 'stalled', 'volumechange', 'ended']) audio.addEventListener(event, updateMusicButton);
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
  if (catalogue) loadAtlas();
});

async function start() {
  resize();
  message('Preparing snow crystals…', 'Preparing snow crystals…');
  try {
    if (!crypto.subtle) throw new Error('Open the scene on HTTPS or localhost to verify artwork.');
    const response = await fetch(INDEX);
    if (!response.ok) throw new Error('The snow crystal collection is unavailable.');
    catalogue = validateIndex(await response.json(), INDEX);
    if (!catalogue.motifs.some(m => m.variants?.clean)) $('artwork').value = 'historical';
    await loadAtlas();
  } catch (error) {
    const warning = error.message || 'Could not load the collection.';
    message(warning, warning);
  }
}

start();
