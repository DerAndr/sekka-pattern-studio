export const songs = {
  waltz:   { title:'Lantern Waltz',   file:'lantern-waltz.mp3',   scene:'village' },
  swing:   { title:'Midnight Swing',  file:'midnight-swing.mp3',  scene:'city' },
  koto:    { title:'Snow over Kyoto', file:'snow-over-kyoto.mp3', scene:'japan' },
  neon:    { title:'Neon Orbit',      file:'neon-orbit.mp3',      scene:'tech' },
  marimba: { title:'Penguin Parade',  file:'penguin-parade.mp3',  scene:'toys' },
};
const ids = Object.keys(songs);
export const firstSong = scene => ids.find(id => songs[id].scene === scene) ?? 'waltz';

// Draw a full set before refilling. Avoid the previous finale at the next opening.
export function playlist(random = Math.random) {
  let current, remaining = [];
  function reset(id) {
    current = id;
    remaining = ids.filter(other => other !== id);
    return current;
  }
  function advance() {
    if (!remaining.length) {
      const candidates = ids.filter(id => id !== current);
      return reset(candidates[Math.floor(random()*candidates.length)]);
    }
    [current] = remaining.splice(Math.floor(random()*remaining.length),1);
    return current;
  }
  return { reset, advance, get current() { return current; } };
}

const translations = {
  en:['Music selection','Mix','Next song','Waltz','Swing','Koto','Synth','Marimba'],
  ru:['Выбор музыки','Микс','Следующий трек','Вальс','Свинг','Кото','Синт','Маримба'],
  de:['Musikauswahl','Mix','Nächster Titel','Walzer','Swing','Koto','Synth','Marimba'],
};

export function holidayMusic(select, next, refresh) {
  const queue = playlist();
  const key = 'sekka-holiday-music';
  let choice, language = 'en', scene;
  try { choice = localStorage.getItem(key); } catch {}
  if (!ids.includes(choice)) choice = 'mix';
  for (const id of ['mix',...ids]) select.add(new Option('',id));
  select.value = choice;
  function label(lang = language) {
    language = lang;
    const [title,mix,skip,...names] = translations[lang];
    select.setAttribute('aria-label',title);
    next.setAttribute('aria-label',skip);
    next.title = skip;
    const name = names[ids.indexOf(queue.current)];
    select.options[0].textContent = choice === 'mix' && name ? mix+' · '+name : mix;
    ids.forEach((id,i) => { select.options[i+1].textContent = names[i]; });
    select.title = songs[queue.current]?.title || mix;
  }
  function advance() {
    queue.advance();
    label();
  }
  select.onchange = () => {
    choice = select.value;
    try { localStorage.setItem(key,choice); } catch {}
    if (choice === 'mix') advance();
    else queue.reset(choice);
    refresh();
  };
  next.onclick = () => { advance(); refresh(); };
  return {
    label, advance,
    get current() { return queue.current; },
    get mix() { return choice === 'mix'; },
    show(enabled, theme) {
      select.hidden = !enabled;
      next.hidden = !enabled || choice !== 'mix';
      if (!enabled) return;
      if (scene !== theme) queue.reset(choice === 'mix' ? firstSong(theme) : choice);
      scene = theme;
      label();
    },
  };
}
