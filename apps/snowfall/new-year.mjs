import { midnightSky } from './midnight-sky.mjs?v=village1';

const interval = 1700;
const finale = 24000;
const colors = ['#ffd177', '#6eeaff', '#ff83ba', '#9dffc8', '#c4a0ff', '#ff8869'];

export function newYearTarget(now) {
  const date = new Date(now);
  const today = date.getMonth() === 0 && date.getDate() === 1;
  return new Date(date.getFullYear() + (today ? 0 : 1), 0, 1).getTime();
}

export function yearPhase(elapsed) {
  const seconds = Math.ceil(Math.max(0, -elapsed) / 1000);
  const days = Math.floor(seconds / 86400);
  const clock = [3600, 60, 1].map((unit, i) =>
    String(Math.floor(seconds / unit) % (i ? 60 : 24)).padStart(2, '0')).join(' : ');
  return {
    display: seconds <= 10 ? String(seconds) : (days ? days + 'd ' : '') + clock,
    strike: elapsed < 0 || elapsed >= 12 * interval ? -1 : Math.floor(elapsed / interval),
    celebrating: elapsed >= 0 && elapsed < finale,
  };
}

// A single clock bell. Its inharmonic partials decay independently.
function strikeBell(audio) {
  const start = audio.currentTime;
  for (const [frequency, level, decay] of [[196,.12,4], [392,.145,3.8], [471,.064,2.4], [591,.045,2], [790,.06,1.8], [1140,.034,.75], [1788,.022,.28]]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + decay);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + decay);
  }
}

// Only cache the sprites actually used by a burst. Reuse the verified snow masks.
const tints = new WeakMap();
function tinted(sprite, color) {
  if (!tints.has(sprite)) tints.set(sprite, new Map());
  const cache = tints.get(sprite);
  if (!cache.has(color)) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 80;
    const ctx = tile.getContext('2d');
    ctx.drawImage(sprite, 0, 0, 80, 80);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 80, 80);
    cache.set(color, tile);
  }
  return cache.get(color);
}

function firework(ctx, w, h, sprites, index, age) {
  if (age < -.65 || age > 4) return;
  const seed = index * 2.39996;
  const x = w * (.5 + (index % 2 ? 1 : -1) * (.28 + .095 * Math.sin(seed)));
  const y = h * (.27 + .11 * Math.cos(seed));
  const radius = Math.min(w * .29, h * .31, 330);
  const color = colors[index % colors.length];
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  if (age < 0) {
    for (let j = 0; j < 19; j++) {
      ctx.globalAlpha = (1 - j / 19) ** 2;
      ctx.beginPath();
      ctx.arc(0, (h - y) * ((age - j * .008) / .65) ** 2, 2.7 - j * .1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color + '00');
  ctx.globalAlpha = .45 * Math.exp(-age * 2);
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  const distance = radius * (1 - Math.exp(-age * 2.6));
  const fade = Math.min(1, (4 - age) / 2.4);
  const count = w < 600 ? 30 : 48;
  for (let i = 0; i < count; i++) {
    const a = seed + i * 2 * Math.PI / count;
    const r = distance * (i % 2 ? .54 : 1) * (.94 + .09 * Math.cos(i * 5));
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r + radius * age ** 2 * .112;
    ctx.strokeStyle = color;
    ctx.globalAlpha = fade * .78 * Math.exp(-age * 1.8);
    ctx.beginPath();
    ctx.moveTo(dx * .46, dy * .46);
    ctx.lineTo(dx, dy);
    ctx.stroke();
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(a + age * (i % 2 ? -.74 : .61));
    ctx.globalAlpha = fade * (.88 + .12 * Math.sin(6 * age + i));
    const size = Math.min(48, Math.max(23, radius * .18)) * (i % 2 ? .64 : 1);
    const tile = tinted(sprites[(index * 7 + i % 6) % sprites.length], i % 3 ? color : '#fff3ce');
    ctx.drawImage(tile, -size / 2, -size / 2, size, size);
    ctx.fillStyle = '#fff6dc';
    ctx.fillRect(-1, -1, 2, 2);
    if (i % 3 === 1) {
      ctx.globalAlpha *= .8 * (1 + Math.cos(age * 8 + i)) / 2;
      ctx.fillRect(-.65, -5, 1.3, 10);
      ctx.fillRect(-5, -.65, 10, 1.3);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function mountNewYear({ closeSettings, applyScene, render, motionPreference, festival, switchSoundtrack }) {
  const el = id => document.getElementById(id);
  const scene = el('midnight');
  let reduced = motionPreference.matches;
  motionPreference.addEventListener('change', event => { reduced = event.matches; });
  const language = el('year-language');
  const languageKey = 'sekka-new-year-language';
  let savedLanguage;
  try { savedLanguage = localStorage.getItem(languageKey); } catch {}
  const requested = new URL(location.href).searchParams.get('lang') || savedLanguage;
  language.value = Object.hasOwn(words, requested) ? requested : 'en';
  let copy = words[language.value];
  let target, preview, timer, audio, lastStrike = -1;
  const dots = Array.from({ length: 12 }, () => el('strikes').appendChild(document.createElement('i')));
  const chimes = el('bells');
  function controls() {
    const music = el('soundtrack');
    const playing = !music.paused && !music.ended && !music.error;
    const paused = document.body.dataset.paused === 'true';
    el('pause').textContent = scene.hidden ? (paused ? 'Play' : 'Pause') : paused ? copy.play : copy.pause;
    el('music').textContent = scene.hidden ? (playing ? 'Stop music' : 'Play music') : playing ? copy.mute : copy.music;
    if (festival) festival.audio(!scene.hidden, language.value, music, playing);
    el('hide-controls').textContent = scene.hidden ? 'Hide controls' : copy.hide;
    el('show-controls').textContent = scene.hidden ? 'Show controls' : copy.show;
  }
  function translate() {
    copy = words[language.value];
    festival?.translate(language.value);
    scene.lang = language.value;
    el('year-exit').textContent = '← ' + copy.exit;
    el('skip-to-fireworks').textContent = copy.skip;
    el('greeting').firstChild.textContent = copy.greeting[0] + ' ';
    el('greeting').lastElementChild.textContent = copy.greeting[1];
    scene.setAttribute('aria-label', copy.greeting.join(' '));
    chimes.textContent = audio ? copy.sound : copy.bells;
    el('bell-message').textContent = '';
    controls();
    tick();
  }
  language.onchange = () => {
    try { localStorage.setItem(languageKey, language.value); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('lang', language.value);
    history.replaceState(null, '', url);
    translate();
  };
  function silence() {
    audio?.close().catch(() => {});
    audio = null;
    chimes.setAttribute('aria-pressed', 'false');
    chimes.textContent = copy.bells;
  }
  chimes.onclick = async () => {
    el('bell-message').textContent = '';
    if (audio) return silence();
    try {
      audio = new AudioContext();
      await audio.resume();
      if (!audio) return;
      chimes.setAttribute('aria-pressed', 'true');
      chimes.textContent = copy.sound;
      strikeBell(audio);
    } catch {
      silence();
      el('bell-message').textContent = copy.unavailable;
    }
  };
  function tick() {
    clearTimeout(timer);
    if (scene.hidden || document.hidden) return;
    const now = Date.now();
    if (now - target >= 86400000 && !preview) target = newYearTarget(now);
    if (preview && (now - preview >= finale || (now >= target && now - target < finale))) {
      preview = null;
      lastStrike = -1;
    }
    const elapsed = yearElapsed(now, target, preview);
    const { display, strike, celebrating } = yearPhase(elapsed);
    const year = new Date(target).getFullYear();
    const midnight = elapsed >= 0;
    document.body.dataset.finale = String(celebrating);
    scene.dataset.last = String(!midnight && elapsed >= -10000);
    scene.dataset.midnight = String(midnight);
    el('year-kicker').textContent = midnight ? '✦   ' + year + '   ✦' :
      (preview ? copy.preview : copy.midnight) + '  ·  ' + year + '  ·  ' + copy.local;
    el('rehearse').textContent = preview ? copy.stop : copy.preview;
    el('rehearse').disabled = !preview && celebrating;
    el('skip-to-fireworks').hidden = !preview || midnight;
    el('countdown').hidden = midnight;
    el('dial').hidden = midnight;
    el('greeting').hidden = !midnight;
    if (!midnight) {
      const nextDisplay = display.replace('d', copy.day);
      scene.dataset.days = String(display.includes('d'));
      if (el('countdown').textContent !== nextDisplay) {
        el('countdown').textContent = nextDisplay;
        if (elapsed >= -10000 && !reduced && document.body.dataset.paused !== 'true')
          el('countdown').animate([{ opacity: .4, transform: 'scale(.68)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
      }
      const time = new Date(target + elapsed);
      const minutes = time.getMinutes() + time.getSeconds() / 60;
      const angles = [30 * time.getHours() + minutes / 2, 6 * minutes, 6 * time.getSeconds()];
      angles.forEach((angle, i) => el('dial').children[i].style.setProperty('--angle', angle + 'deg'));
    }
    festival?.clock(new Date(target + elapsed), reduced || document.body.dataset.paused === 'true');
    el('strikes').hidden = !celebrating;
    if (celebrating) dots.forEach((dot, i) => dot.classList.toggle('lit', strike === -1 || i <= strike));
    if (strike >= 0 && lastStrike !== strike && audio?.state === 'running') strikeBell(audio);
    lastStrike = strike;
    const next = strike >= 0 ? interval - elapsed % interval : elapsed < 0 ? (-elapsed % 1000 || 1000) : 1000 - now % 1000;
    timer = setTimeout(tick, Math.max(16, preview && elapsed < -10000 ? next / 10 : next));
  }
  function open(enabled) {
    scene.hidden = !enabled;
    document.body.dataset.newYear = String(enabled);
    switchSoundtrack?.(enabled);
    document.body.dataset.finale = 'false';
    preview = null;
    target = newYearTarget(Date.now());
    lastStrike = -1;
    if (!enabled) silence();
    translate();
    applyScene();
  }
  function toggle(enabled) {
    closeSettings();
    const url = new URL(location.href);
    if (enabled) url.searchParams.set('newyear', '1');
    else url.searchParams.delete('newyear');
    history.replaceState(null, '', url);
    open(enabled);
    el(enabled ? 'bells' : 'new-year').focus({ preventScroll: true });
  }
  el('new-year').onclick = () => toggle(true);
  el('year-exit').onclick = () => toggle(false);
  el('rehearse').onclick = () => {
    if (!preview && Date.now() >= target && Date.now() - target < finale) return;
    preview = preview ? null : Date.now() + 21000;
    lastStrike = -1;
    tick();
    render();
  };
  el('skip-to-fireworks').onclick = () => {
    preview = Date.now();
    tick();
    render();
  };
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('pagehide', silence);
  open(new URL(location.href).searchParams.get('newyear') === '1');
  return {
    controls,
    backdrop(ctx, width, height, sprites) {
      if (scene.hidden || !sprites.length) return;
      const now = Date.now();
      const still = reduced || document.body.dataset.paused === 'true';
      midnightSky(ctx, width, height, sprites, tinted, yearElapsed(now, target, preview), still ? 0 : now / 1000, still, festival);
    },
    paint(ctx, width, height, sprites) {
      if (scene.hidden || !sprites.length) return;
      const now = Date.now();
      const elapsed = yearElapsed(now, target, preview);
      const still = reduced || document.body.dataset.paused === 'true';
      if (still) return;
      if (elapsed < -650 || elapsed > finale) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // The gust crosses the whole screen while the fireworks bloom at the edges.
      if (elapsed > 0) {
        const t = elapsed / 1000;
        const n = Math.min(95, Math.ceil(width / 12));
        for (let i = 0; i < n; i++) {
          const depth = (i * .618034) % 1;
          const y = ((i * .371 + t * (.065 + depth * .1)) % 1) * (height + 56) - 28;
          const x = (i * .754877 % 1) * width + Math.sin(t * .81 + i) * 38;
          const size = 14 + depth * 32;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(i + t * (depth - .45));
          ctx.globalAlpha = Math.min(1, t, (finale - elapsed) / 2500) * (.15 + depth * .52);
          ctx.drawImage(tinted(sprites[i % sprites.length], '#e9f8ff'), -size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
      for (let i = 0; i < 12; i++) {
        const age = (elapsed - i * interval) / 1000;
        firework(ctx, width, height, sprites, i, age);
        if (i >= 8) firework(ctx, width, height, sprites, i + 13, age - .42);
      }
      ctx.restore();
    },
  };
}
const words = {
  en: {
    greeting: ['HAPPY', 'NEW YEAR!'], midnight: 'Midnight', local: 'Local time', day: 'd',
    bells: 'Enable chimes', sound: 'Chimes on', unavailable: 'Chimes unavailable in this browser.',
    preview: 'Preview', stop: 'End preview', skip: 'Fireworks', exit: 'Snowfall',
    hide: 'Hide', show: 'Show controls', play: 'Play', pause: 'Pause', music: 'Music', mute: 'Stop music',
  },
  ru: {
    greeting: ['С НОВЫМ', 'ГОДОМ!'], midnight: 'Полночь', local: 'Местное время', day: ' д.',
    bells: 'Куранты', sound: 'Куранты вкл.', unavailable: 'Браузер не смог включить куранты.',
    preview: 'Репетиция', stop: 'Завершить', skip: 'Салют', exit: 'Снегопад',
    hide: 'Скрыть', show: 'Показать меню', play: 'Продолжить', pause: 'Пауза', music: 'Музыка', mute: 'Без музыки',
  },
  de: {
    greeting: ['FROHES', 'NEUES JAHR!'], midnight: 'Mitternacht', local: 'Ortszeit', day: ' T.',
    bells: 'Glocken an', sound: 'Glocken aktiv', unavailable: 'Glocken sind in diesem Browser nicht verfügbar.',
    preview: 'Vorschau', stop: 'Beenden', skip: 'Feuerwerk', exit: 'Schneefall',
    hide: 'Ausblenden', show: 'Menü anzeigen', play: 'Weiter', pause: 'Pause', music: 'Musik', mute: 'Musik aus',
  },
};

// Compress the first 110 seconds into 11 for the rehearsal. Keep the final ten in real time.
export function yearElapsed(now, target, preview) {
  if (preview == null) return now - target;
  const delta = now - preview;
  return delta < -10000 ? -10000 + (delta + 10000) * 10 : delta;
}
