// Lightweight color, weather and soundtrack presets. All audio is opt-in.
export const SCENES = Object.freeze({
  midnight: { base: '#101d35', glow: '#456a88', density: 0.55, wind: 0.15 },
  aurora: { base: '#092329', glow: '#2b8a78', density: 0.45, wind: 0.20 },
  twilight: { base: '#241a3e', glow: '#80688d', density: 0.50, wind: 0.05 },
  kyoto: { base: '#24352f', glow: '#a47a54', density: 0.35, wind: 0.05 },
  hokkaido: { base: '#d3e2e8', glow: '#f5e4d7', density: 0.65, wind: -0.10 },
  alpine: { base: '#182b43', glow: '#536c93', density: 0.70, wind: 0.30 },
  nordic: { base: '#b3c9d1', glow: '#eaf2ef', density: 0.40, wind: -0.05 },
  vienna: { base: '#3e263a', glow: '#a46c69', density: 0.45, wind: 0.10 },
});

export const TRACKS = Object.freeze({
  satie: { file: 'gymnopedie-no-1.mp3', credit: 'Erik Satie, Gymnopédie No. 1 · Teknopazzo', source: 'https://commons.wikimedia.org/wiki/File:Gymnopedie_No._1..ogg' },
  bach: { file: 'bach-prelude.mp3', credit: 'J. S. Bach, Prelude in C major (BWV 846) · Kimiko Ishizaka', source: 'https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier,_Book_1_-_01_Prelude_No._1_in_C_major,_BWV_846.ogg' },
  chopin: { file: 'chopin-nocturne.mp3', credit: 'Frédéric Chopin, Nocturne Op. 37 No. 1 · Constantin Stephan', source: 'https://commons.wikimedia.org/wiki/File:Chopin-_Nocturne_op._37_no._1.ogg' },
  edo: { file: 'edo-lullaby.mp3', credit: 'Japanese melody, Edo lullaby · arrangement by Peter Gerloff, rendered from MIDI', source: 'https://commons.wikimedia.org/wiki/File:Wiegenlied_aus_Edo.mid' },
});

const validColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const luminance = hex => [1, 3, 5].map(i => {
  const x = parseInt(hex.slice(i, i + 2), 16) / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}).reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
export function lightScene(base, glow) {
  return luminance(base) * 0.7 + luminance(glow) * 0.3 > 0.31;
}

export const SNOW_STYLES = ['symmetric', 'clean', 'historical'];

export function snowMotifs(motifs, style) {
  return motifs.filter(m => style === 'historical' || m.variants?.[style]);
}

export function scenePreferences(value = {}, reducedMotion = false) {
  if (!value || typeof value !== 'object') value = {};
  const theme = value.theme === 'custom' || Object.hasOwn(SCENES, value.theme) ? value.theme : 'midnight';
  const preset = SCENES[theme] ?? SCENES.midnight;
  const bounded = (input, fallback, min, max) => Number.isFinite(input) && input >= min && input <= max ? input : fallback;
  return {
    theme, base: theme === 'custom' && validColor(value.base) ? value.base : preset.base,
    glow: theme === 'custom' && validColor(value.glow) ? value.glow : preset.glow,
    density: bounded(value.density, preset.density, 0.1, 1), wind: bounded(value.wind, preset.wind, -1, 1),
    speed: bounded(value.speed, 1, 0.25, 2),
    // Older settings saved the default clean style even for a volume change.
    artwork: value.artwork === 'historical' ? 'historical'
      : value.artworkVersion === 2 && value.artwork === 'clean' ? 'clean' : 'symmetric',
    artworkVersion: 2,
    animated: typeof value.animated === 'boolean' ? value.animated : !reducedMotion,
    clock: value.clock !== false, spotlight: value.spotlight === true,
    track: value.track === 'shuffle' || Object.hasOwn(TRACKS, value.track) ? value.track : 'satie',
    volume: bounded(value.volume, 0.85, 0, 1),
  };
}
