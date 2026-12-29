import { readFile, writeFile } from 'node:fs/promises';
import { pngDimensions, withPngMetadata } from '../../apps/pattern-studio/png-export.mjs';
import { initWasm, Resvg } from './resvg/index.mjs';
import { expandRasterRepeat } from './raster-repeat.mjs';

const [svgPath, resultPath, pngPath, fallback] = process.argv.slice(2);
const result = JSON.parse(await readFile(resultPath, 'utf8'));
const metadata = result.sheet || result.receipt;
const dimensions = result.sheet ? metadata.canvas : result;
const { width, height } = pngDimensions(dimensions.width, dimensions.height);

await initWasm(await readFile(new URL('./resvg/index_bg.wasm', import.meta.url)));

function measure(svg) {
  const probe = new Resvg(svg, {});
  let box;
  try {
    box = probe.getBBox();
    if (!box) throw new Error('Missing repeat symbol bounds.');
    return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height };
  } finally { box?.free(); probe.free(); }
}

// The SVG is emitted by the verified composer. Match the browser's rasterizer:
// map the complete vector period to the integer PNG dimensions and keep alpha.
let source = await readFile(svgPath, 'utf8');
if (fallback === '--expand-repeat') source = expandRasterRepeat(source, dimensions.width, dimensions.height, measure);
const svg = source.replace(/<svg\b[^>]*>/, root => root
  .replace(/\bwidth="[^"]*"/, `width="${width}"`)
  .replace(/\bheight="[^"]*"/, `height="${height}"`)
  .replace(/\s+preserveAspectRatio="[^"]*"/, '')
  .replace(/>$/, ' preserveAspectRatio="none">'));
const options = {};
if (result.sheet?.labels) {
  const font = await readFile(new URL('./resvg/labels.ttf', import.meta.url));
  options.font = { fontBuffers: [font], defaultFontFamily: 'Atkinson Hyperlegible', sansSerifFamily: 'Atkinson Hyperlegible' };
}
let renderer, image;
try {
  renderer = new Resvg(svg, options);
  image = renderer.render();
} catch (error) {
  // A trapped WASM render can leave a borrowed object whose free() masks the
  // original error. Exit this isolated process and let the launcher retry.
  throw new Error(`SVG raster rendering failed: ${error.message}`);
}
try {
  if (image.width !== width || image.height !== height) throw new Error('PNG renderer returned unexpected dimensions.');
  const png = await withPngMetadata(new Blob([image.asPng()], { type: 'image/png' }), metadata, {
    transparentBackground: result.transparent_background || result.sheet?.transparent_background || false,
    blackAndWhite: result.black_white_print || false,
    dpi: result.print_dpi,
    metadataKeyword: result.sheet ? 'Sekka Motif Sheet' : 'Sekka Recipe',
  });
  await writeFile(pngPath, Buffer.from(await png.arrayBuffer()));
  console.log(JSON.stringify({ width, height, rasterizer: 'resvg-wasm@2.6.2', ...(fallback ? { raster_fallback: 'visible-vector-repeat' } : {}) }));
} finally { image.free(); renderer.free(); }
