import { scenery, respond } from './winter-scenes.mjs?v=village1';

const themes = ['village', 'city', 'japan', 'tech', 'toys'];
const labels = {
  en: {
    title: 'Winter scene', names: ['Winter village','Big city','Japan','High tech','Toy express'],
    hint: ['Tap to light up the village','Tap to launch fireworks','Tap to release a lantern','Tap for a pulse of light','Tap to launch a rocket'],
    tracks: ['Village music','Waltz','Swing','Play Lantern Waltz'],
    music: '♪ Music', loading: 'Loading…', error: 'Try music again', play: 'Play Midnight Swing',
  },
  ru: {
    title: 'Зимняя сцена', names: ['Деревня','Большой город','Япония','Хай-тек','Паровозик'],
    hint: ['Коснись экрана — зажги огни в деревне','Коснись неба — запусти салют','Коснись неба — отпусти фонарик','Коснись неба — создай волну','Коснись неба — запусти ракету'],
    tracks: ['Музыка в деревне','Вальс','Свинг','Включить Lantern Waltz'],
    music: '♪ Музыка', loading: 'Загрузка…', error: 'Повторить', play: 'Включить Midnight Swing',
  },
  de: {
    title: 'Winterszene', names: ['Winterdorf','Großstadt','Japan','Hightech','Spielzeugzug'],
    hint: ['Antippen und das Dorf erleuchten','Antippen für Feuerwerk','Antippen für eine Laterne','Antippen für Lichtwellen','Antippen für eine Rakete'],
    tracks: ['Dorfmusik','Walzer','Swing','Lantern Waltz abspielen'],
    music: '♪ Musik', loading: 'Lädt…', error: 'Erneut versuchen', play: 'Midnight Swing abspielen',
  },
};

export function chooseTheme(request, saved) {
  return themes.find(id => id === request) || themes.find(id => id === saved) || themes[0];
}

export function festival(render, switchSoundtrack) {
  const el = id => document.getElementById(id);
  const dial = el('dial'), hint = el('sky-hint'), select = el('year-theme');
  const key = 'sekka-winter-scene';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  let theme = chooseTheme(new URL(location.href).searchParams.get('scene'), saved);
  let copy = labels.en, events = [], previousSecond, towerTime;
  const paint = scenery();
  const music = el('soundtrack'), tracks = el('village-track');
  for (const id of themes) select.add(new Option(id, id));
  select.value = theme;
  document.body.dataset.festival = theme;
  select.addEventListener('change', () => {
    theme = select.value;
    document.body.dataset.festival = theme;
    switchSoundtrack(true);
    events = [];
    hint.textContent = copy.hint[select.selectedIndex];
    const url = new URL(location.href);
    url.searchParams.set('scene',theme);
    history.replaceState(null,'',url);
    try { localStorage.setItem(key,theme); } catch {}
    render();
  });
  for (let i=1; i<=12; i++) {
    const number = document.createElement('span');
    number.textContent = i;
    const a = i * Math.PI / 6;
    number.style.left = (50 + 36 * Math.sin(a)) + '%';
    number.style.top = (50 - 36 * Math.cos(a)) + '%';
    dial.append(number);
  }
  const face = document.createElement('b');
  face.textContent = '雪';
  dial.append(face);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function tap(x,y) {
    if (el('midnight').hidden || reduce.matches || document.body.dataset.paused === 'true') return;
    // Let a tap on the dial break into two showers instead of hiding the effect underneath it.
    const face = dial.getBoundingClientRect();
    const dx = x - face.left - face.width/2, dy = y - face.top - face.height/2;
    function launch(px) {
      const target = innerWidth * (px < innerWidth/2 ? .145 : .855);
      const drift = Math.min(140,Math.max(-140,target-px));
      events.push({ x:px, y, drift, start:Date.now()/1000 });
    }
    if (face.width && Math.hypot(dx,dy) < face.width/2 && el('midnight').dataset.last !== 'true') {
      launch(face.left-28);
      x = face.right+28;
    }
    launch(x);
    events = events.slice(-8);
  }
  el('scene').addEventListener('pointerdown', e => {
    if (e.button === 0) tap(e.clientX,e.clientY);
  });
  hint.onclick = () => tap(innerWidth * (events.length % 2 ? .77 : .23), innerHeight * .42);
  return {
    get theme() { return theme; },
    translate(lang) {
      copy = labels[lang];
      tracks.setAttribute('aria-label',copy.tracks[0]);
      [...tracks.options].forEach((opt,i) => { opt.textContent = copy.tracks[i+1]; });
      select.setAttribute('aria-label',copy.title);
      [...select.options].forEach((opt,i) => { opt.textContent = copy.names[i]; });
      hint.textContent = copy.hint[select.selectedIndex];
      hint.hidden = false;
    },
    audio(enabled, lang, music, playing) {
      const button = el('music');
      if (!enabled) { button.removeAttribute('title'); return; }
      const strings = labels[lang];
      if (!playing) button.textContent = music.error ? strings.error : strings.music;
      else if (music.readyState < 3) button.textContent = strings.loading;
      button.title = playing ? button.textContent : !tracks.hidden && tracks.value==='waltz' ? strings.tracks[3] : strings.play;
    },
    clock(time, still) {
      towerTime = time;
      // The seconds hand sweeps forward through twelve even when the minute rolls over.
      const seconds = Math.floor(time.getTime()/1000);
      const hand = dial.children[2];
      hand.style.transition = !still && seconds-previousSecond === 1 ? 'transform .28s ease-out' : 'none';
      hand.style.setProperty('--angle', (seconds % 86400) * 6 + 'deg');
      if (seconds % 86400 < 1) hand.style.transition = 'none';
      previousSecond = seconds;
    },
    draw(ctx,w,h,time,still,sprites,tinted) {
      ctx.save();
      if (still) events = [];
      paint(ctx,w,h,theme,time,events,still ? null : music,towerTime);
      if (events.length) {
        events = events.filter(e => time - e.start < 5);
        for (const e of events) respond(ctx,theme,e,time-e.start,sprites,tinted);
      }
      ctx.restore();
    },
  };
}
