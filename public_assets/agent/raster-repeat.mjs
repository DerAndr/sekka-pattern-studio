/** Expand the composer's periodic paint into clipped, visible vector uses.
 * Used only if the pinned rasterizer cannot paint the original SVG pattern.
 * The exported SVG and receipt remain the original, compact repeat.
 */
export function expandRasterRepeat(source, width, height) {
  const pattern = /<pattern id="([A-Za-z0-9_-]+)" patternUnits="userSpaceOnUse" patternContentUnits="userSpaceOnUse" width="([^"]+)" height="([^"]+)" overflow="hidden">([\s\S]*?)<\/pattern>/.exec(source);
  if (!pattern) throw new Error('Expected the verified composer repeat pattern.');
  const [, id, tileWidthText, tileHeightText, markup] = pattern;
  const tileWidth = Number(tileWidthText), tileHeight = Number(tileHeightText);
  if (![width, height, tileWidth, tileHeight].every(value => Number.isFinite(value) && value > 0)) throw new Error('Invalid vector repeat dimensions.');
  const paint = [...source.matchAll(/<rect\b[^>]*\bfill="url\(#([A-Za-z0-9_-]+)\)"\s*\/>/g)].find(match => match[1] === id);
  if (!paint) throw new Error('Missing repeat paint rectangle.');
  // Composer uses are centered on their translation and rotated about that
  // center. A conservative bounding circle keeps every possible visible path.
  const placements = [...markup.matchAll(/<use\b[^>]*\/>/g)].map(([use]) => {
    const translation = /transform="translate\(([^ ]+) ([^)]+)\) rotate\([^)]+\)"/.exec(use);
    const w = Number(/\bwidth="([^"]+)"/.exec(use)?.[1]);
    const h = Number(/\bheight="([^"]+)"/.exec(use)?.[1]);
    const x = Number(translation?.[1]), y = Number(translation?.[2]);
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) throw new Error('Invalid repeat placement.');
    return { use, x, y, radius: Math.hypot(w, h) / 2 + 1 };
  });
  if (!placements.length) throw new Error('The repeat pattern contains no placements.');
  const clipIds = new Map(), definitions = [], cells = [];
  for (let row = 0; row < Math.ceil(height / tileHeight); row++) {
    for (let column = 0; column < Math.ceil(width / tileWidth); column++) {
      const x = column * tileWidth, y = row * tileHeight;
      const w = Math.min(tileWidth, width - x), h = Math.min(tileHeight, height - y);
      const visible = placements.filter(p => p.x + p.radius >= 0 && p.y + p.radius >= 0 && p.x - p.radius <= w && p.y - p.radius <= h);
      if (!visible.length) continue;
      // Periodic wrap copies are already in the composer output. Clip each cell
      // to avoid double-painting overlapping copies at cell boundaries.
      const key = `${w} ${h}`;
      let clipId = clipIds.get(key);
      if (!clipId) {
        clipId = `${id}-raster-clip-${clipIds.size}`;
        clipIds.set(key, clipId);
        definitions.push(`<clipPath id="${clipId}"><rect width="${w}" height="${h}"/></clipPath>`);
      }
      cells.push(`<g transform="translate(${x} ${y})" clip-path="url(#${clipId})">${visible.map(p => p.use).join('\n')}</g>`);
    }
  }
  return source.replace(pattern[0], definitions.join('\n')).replace(paint[0], cells.join('\n'));
}
