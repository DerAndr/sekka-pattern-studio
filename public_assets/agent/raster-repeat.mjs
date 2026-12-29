/** Expand the composer's periodic paint into visible vector uses.
 * Used only if the pinned rasterizer cannot paint the original SVG pattern.
 * The exported SVG and receipt remain the original, compact repeat.
 */
export function expandRasterRepeat(source, width, height, measure) {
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

  // A very large motif's circle can overlap the surface while its ink is
  // entirely outside resvg's layer limits. Measure such placements once
  // per symbol/size/rotation, with the translation factored out.
  const symbols = new Map([...source.matchAll(/<symbol id="([^"]+)"[^>]*>[\s\S]*?<\/symbol>/g)]
    .map(([symbol, name]) => [name, symbol]));
  const bounds = new Map();
  function inkBounds(use) {
    const centered = use.replace(/translate\([^)]+\)/, 'translate(0 0)');
    if (!bounds.has(centered)) {
      const symbol = symbols.get(/href="#([^"]+)"/.exec(use)?.[1]);
      if (!symbol) throw new Error('Missing repeat symbol.');
      bounds.set(centered, measure(`<svg xmlns="http://www.w3.org/2000/svg"><defs>${symbol}</defs>${centered}</svg>`));
    }
    return bounds.get(centered);
  }

  // The composer wraps each center into the half-open tile, then adds
  // edge copies. Repeat only the originals, in paint order, over the whole
  // surface. Its viewport clips the result without a per-cell clip group,
  // which can push nested symbol layers outside resvg's bounds on thin crops.
  const uses = [];
  for (const { use, x, y, radius } of placements) {
    if (x < 0 || x >= tileWidth || y < 0 || y >= tileHeight) continue;
    const left = Math.ceil((-x - radius) / tileWidth);
    const right = Math.floor((width - x + radius) / tileWidth);
    const top = Math.ceil((-y - radius) / tileHeight);
    const bottom = Math.floor((height - y + radius) / tileHeight);
    if (left > right || top > bottom) continue;
    const ink = measure && 2 * radius > Math.min(width, height) ? inkBounds(use) : null;
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const cx = x + column * tileWidth, cy = y + row * tileHeight;
        if (ink && (cx + ink.right < -1 || cy + ink.bottom < -1 ||
                    cx + ink.left > width + 1 || cy + ink.top > height + 1)) continue;
        uses.push(use.replace(/translate\([^)]+\)/, `translate(${cx} ${cy})`));
      }
    }
  }
  return source.replace(pattern[0], '').replace(paint[0], uses.join('\n'));
}
