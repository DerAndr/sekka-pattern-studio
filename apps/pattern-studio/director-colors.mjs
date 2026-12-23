const namedColors = {
  'dark midnight blue': '#0D1B2A', 'midnight blue': '#0D1B2A', 'dark blue': '#102F46', navy: '#18364D',
  'dark navy': '#0D1B2A', 'midnight navy': '#112A40', 'royal blue': '#4169E1', 'sky blue': '#87CEEB',
  'navy blue': '#18364D', indigo: '#203D5D', 'ice blue': '#BEE4F6', 'light blue': '#A8D4E5', blue: '#466F9B',
  'warm ivory': '#F6F0DF', ivory: '#F6F0DF', 'warm cream': '#F4E9D7', cream: '#F4E9D7',
  white: '#F8FAFC', black: '#202327', 'sage green': '#A5B5A0', sage: '#A5B5A0',
  'muted spruce green': '#46705A', 'spruce green': '#315B4B', 'forest green': '#254D3C', green: '#286549',
  'dark green': '#254D3C', 'emerald green': '#198754', emerald: '#198754', 'mint green': '#A8DDC6', mint: '#A8DDC6',
  'light green': '#B7D99A', 'bright green': '#31A354', lime: '#A8CC43', olive: '#687647',
  'antique gold': '#A57731', 'warm gold': '#D6A75F', gold: '#D6A75F',
  'soft rose': '#E2B3BE', 'dusty rose': '#BC8598', 'deep rose': '#903F62', rose: '#B96479',
  'soft pink': '#E4A6BA', pink: '#E4A6BA', red: '#AB433D', lavender: '#B7A7CD',
  'light pink': '#F3C7D3', 'pale pink': '#F3C7D3', 'pastel pink': '#F3C7D3', 'blush pink': '#F3C7D3',
  'hot pink': '#FF69B4', 'bright pink': '#FF69B4', 'dark pink': '#B96479', magenta: '#C33386',
  coral: '#E77B70', burgundy: '#782D46', orange: '#DB7E3C', yellow: '#EBC75B', beige: '#D6C1A5', brown: '#795548',
  purple: '#755682', 'deep plum': '#542B49', 'dark plum': '#542B49', plum: '#783B55',
  teal: '#397B7B', silver: '#B9C9D2', charcoal: '#30343A', rust: '#A34E37', ochre: '#AC792F',
  'aqua splash': '#85CED1', aqua: '#85CED1', cyan: '#66C8D1', turquoise: '#53BDB9', aquamarine: '#7FCDBB',
  grey: '#858B91', gray: '#858B91', amber: '#C99029', chartreuse: '#A8CC43', taupe: '#9B8879',
};

const names = Object.keys(namedColors).sort((a, b) => b.length - a.length).map(name => name.replaceAll(' ', '[ -]+'));
const color = `(?<![a-z0-9])(?:#[0-9a-f]{6}|#[0-9a-f]{3}|${names.join('|')})(?![a-z0-9])`;
const colorList = `${color}(?:\\s*(?:,\\s*(?:and\\s+)?|\\band\\s+|[&+/]\\s*)${color}){0,2}`;
const backgroundRole = '(?:background|ground|paper|backdrop|canvas)';
const figureRole = '(?:crystals?|snowflakes?|flakes?|motifs?|figures?|foreground|inks?|linework|lines?|outlines?|strokes?|flowers?|stars?)';
const accentRole = '(?:accents?|sparks?)';
const colorQualifier = '(?:(?:branching|fern-like|floral|geometric|delicate|large|small|ornate|pointed|crisp|tiny|clean|hexagonal|six-lobed)\\s+){0,4}';
const asColor = `(?:\\s+colou?rs?)?\\s*(?:(?:from\\s+${color}\\s+to\\s+)|(?:should\\s+be|must\\s+be|needs?\\s+to\\s+be|(?:is|are|be|to|in|of|as))\\s+|[:=]\\s*)?`;
const hexFor = word => namedColors[word.toLowerCase().replace(/[- ]+/g, ' ')] ??
  (word.startsWith('#') && word.length === 4 ? '#' + [...word.slice(1)].map(channel => channel.repeat(2)).join('') : word).toUpperCase();
const hexList = words => [...words.matchAll(new RegExp(color, 'gi'))].map(match => hexFor(match[0]));

function colorMatch(prompt, pattern) {
  for (const match of prompt.matchAll(new RegExp(pattern, 'gi'))) {
    const before = prompt.slice(Math.max(0, match.index - 100), match.index);
    const negated = /\b(?:no|not|without|avoid|never|don't|don’t)\s+(?:(?:the|any|a|an|change|set|make|use|turn)\s+){0,5}$/i.test(before) ||
      new RegExp(`\\b(?:no|not|without|avoid)\\s+${color}\\s+(?:and|or)\\s+$`, 'i').test(before);
    if (!negated) return match;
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

export function requestedColors(prompt, colors, { preserveUnspecified = false } = {}) {
  const find = (...patterns) => patterns.map(pattern => colorMatch(prompt, pattern)).find(Boolean);
  const backgroundMatch = find(`\\b${backgroundRole}\\b${asColor}(${color})`,
    `(${color})\\s+${backgroundRole}\\b`, `\\bon\\s+(?:an?\\s+)?(${color})`);
  // Generic brightness is a ground constraint only when it directly describes
  // the ground. Named and literal colors retain their exact values above.
  const brightnessMatch = !backgroundMatch && find(
    `\\b${backgroundRole}\\b${asColor}(dark|light)\\b(?![ -]+${color})`,
    `\\b(dark|light)\\s+${backgroundRole}\\b`);
  const figureMatch = find(`\\b${figureRole}\\b${asColor}(${colorList})`,
    `(${colorList})\\s+${colorQualifier}${figureRole}\\b`, `(${color})\\s+${colorQualifier}${figureRole}\\b`);
  const inferredFigures = !figureMatch && find(`(${colorList})\\s+on\\s+(?:an?\\s+)?${color}`);
  const accentMatch = find(`\\b${accentRole}\\b${asColor}(${color})`, `(${color})\\s+${accentRole}\\b`);
  const background = backgroundMatch ? hexFor(backgroundMatch[1]) :
    brightnessMatch ? (brightnessMatch[1].toLowerCase() === 'dark' ? '#0D1B2A' : '#F6F1E6') : null;
  const figures = figureMatch ? hexList(figureMatch[1]) : inferredFigures ? hexList(inferredFigures[1]) : [];
  if (inferredFigures && figures.length > 1 && figures.includes(background)) figures.splice(figures.indexOf(background), 1);
  if (figureMatch && backgroundMatch && figureMatch.index < backgroundMatch.index + backgroundMatch[0].length &&
      figures.length > 1 && figures[0] === background) figures.shift();
  const accent = accentMatch && hexFor(accentMatch[1]);
  const pair = !figures.length && colorMatch(prompt, `(${color})\\s*(?:,?\\s+and\\s+|\\s*[&+/]\\s*)(${color})`);
  if (!background && !figures.length && !accent && !pair) return null;

  if (pair && !accent) {
    const first = hexFor(pair[1]), second = hexFor(pair[2]);
    const darker = luminance(first) <= luminance(second) ? first : second;
    const lighter = darker === first ? second : first;
    const bg = background || lighter;
    const selected = [first, second].filter(ink => ink !== bg);
    const inks = [...new Set(selected)].map(ink => {
      // A named sage hue can provide a cream-friendly medium-dark ink; preserve explicit hex requests.
      if (!background && ink === namedColors.sage && !pair[1].startsWith('#') && !pair[2].startsWith('#') &&
          inkContrast(ink, bg) < 3 && inkContrast('#63785F', bg) >= 3) return '#63785F';
      return ink;
    });
    return { background: bg, figures: inks.length ? [...new Set(inks)].slice(0, 3) : [first] };
  }

  const bg = background || colors.background;
  const fallback = inkContrast('#F6F0DF', bg) >= inkContrast('#203D5D', bg) ? '#F6F0DF' : '#203D5D';
  if (preserveUnspecified && !figures.length && !accent) return { background: bg, figures: [...colors.figures] };
  const inks = figures.length ? figures : (preserveUnspecified ? colors.figures : colors.figures.filter(ink => inkContrast(ink, bg) >= 3)).slice(0, accent ? 1 : 3);
  if (!inks.length) inks.push(fallback);
  if (accent) inks.push(accent);
  return { background: bg, figures: [...new Set(inks)].slice(0, 3) };
}
