const namedColors = {
  'dark midnight blue': '#0D1B2A', 'midnight blue': '#0D1B2A', 'dark blue': '#102F46', navy: '#18364D',
  'navy blue': '#18364D', indigo: '#203D5D', 'ice blue': '#BEE4F6', 'light blue': '#A8D4E5', blue: '#466F9B',
  'warm ivory': '#F6F0DF', ivory: '#F6F0DF', 'warm cream': '#F4E9D7', cream: '#F4E9D7',
  white: '#F8FAFC', black: '#202327', 'sage green': '#A5B5A0', sage: '#A5B5A0',
  'muted spruce green': '#46705A', 'spruce green': '#315B4B', 'forest green': '#254D3C', green: '#46705A',
  'antique gold': '#A57731', 'warm gold': '#D6A75F', gold: '#D6A75F',
  'soft rose': '#E2B3BE', 'dusty rose': '#BC8598', 'deep rose': '#903F62', rose: '#B96479',
  'soft pink': '#E4A6BA', pink: '#E4A6BA', red: '#AB433D', lavender: '#B7A7CD',
  purple: '#755682', 'deep plum': '#542B49', 'dark plum': '#542B49', plum: '#783B55',
  teal: '#397B7B', silver: '#B9C9D2', charcoal: '#30343A', rust: '#A34E37', ochre: '#AC792F',
};

const names = Object.keys(namedColors).sort((a, b) => b.length - a.length).map(name => name.replaceAll(' ', '[ -]+'));
const color = `(?<![a-z0-9])(?:#[0-9a-f]{6}|${names.join('|')})(?![a-z0-9])`;
const hexFor = word => namedColors[word.toLowerCase().replace(/[- ]+/g, ' ')] ?? word.toUpperCase();

function colorMatch(prompt, pattern) {
  for (const match of prompt.matchAll(new RegExp(pattern, 'gi'))) {
    if (!/\b(?:no|not|without|avoid)\s+$/i.test(prompt.slice(0, match.index))) return match;
  }
  return null;
}

function luminance(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function inkContrast(ink, background) {
  const a = luminance(ink), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Below 3:1 the thin original ink can be difficult to see, especially on a small preview.
export function artworkContrastWarning(colors) {
  return colors.figures.some(ink => inkContrast(ink, colors.background) < 3)
    ? 'Some ink colors have low contrast on this ground. Try a lighter or darker ink for fine details.' : null;
}

export function requestedColors(prompt, colors) {
  const find = pattern => {
    const match = colorMatch(prompt, pattern);
    return match && hexFor(match[1]);
  };
  const background = find(`(${color})\\s+(?:background|ground|paper|backdrop)\\b`) ||
    find(`\\bon (?:an? )?(${color})`) || find(`\\b(?:background|ground|backdrop) (?:in |of |is )?(${color})`);
  const figure = find(`(${color})\\s+(?:(?:branching|fern-like|floral|geometric|delicate|large|small|white|ornate|pointed)\\s+){0,4}(?:crystals?|snowflakes?|flakes?|motifs?|inks?|linework|lines?|outlines?)\\b`) ||
    find(`\\b(?:inks?|lines?|linework|motifs?|crystals?|snowflakes?|flakes?|flowers?|stars?) (?:in |of |is )(${color})`);
  const accent = find(`(${color})\\s+(?:accents?|sparks?)\\b`);
  const pair = colorMatch(prompt, `(${color})\\s*(?:,?\\s+and\\s+|\\s*[&+/]\\s*)(${color})`);
  if (!background && !figure && !accent && !pair) return null;

  if (pair) {
    const first = hexFor(pair[1]), second = hexFor(pair[2]);
    const darker = luminance(first) <= luminance(second) ? first : second;
    const lighter = darker === first ? second : first;
    const bothInks = /^\s+(?:inks?|linework|lines?|motifs?|crystals?)\b/i.test(prompt.slice(pair.index + pair[0].length));
    const bg = background || (bothInks ? colors.background : figure === lighter ? darker : lighter);
    const selected = [first, second].filter(ink => ink !== bg);
    const inks = [...new Set([...(figure && !bothInks ? [figure] : []), ...selected, ...(accent ? [accent] : [])])].map(ink => {
      // A named sage hue can provide a cream-friendly medium-dark ink; preserve explicit hex requests.
      if (!figure && ink === namedColors.sage && !pair[1].startsWith('#') && !pair[2].startsWith('#') &&
          inkContrast(ink, bg) < 3 && inkContrast('#63785F', bg) >= 3) return '#63785F';
      return ink;
    });
    return { background: bg, figures: inks.length ? [...new Set(inks)].slice(0, 3) : [first] };
  }

  const bg = background || colors.background;
  const fallback = inkContrast('#F6F0DF', bg) >= inkContrast('#203D5D', bg) ? '#F6F0DF' : '#203D5D';
  const inks = figure ? [figure] : colors.figures.filter(ink => inkContrast(ink, bg) >= 3).slice(0, accent ? 1 : 3);
  if (!inks.length) inks.push(fallback);
  if (accent) inks.push(accent);
  return { background: bg, figures: [...new Set(inks)].slice(0, 3) };
}
