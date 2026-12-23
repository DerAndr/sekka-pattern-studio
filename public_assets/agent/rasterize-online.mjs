import { readFile, writeFile } from 'node:fs/promises';
import { pngDimensions, withPngMetadata } from '../../apps/pattern-studio/png-export.mjs';
import { initWasm, Resvg } from './resvg/index.mjs';

const [svgPath, resultPath, pngPath] = process.argv.slice(2);
const result = JSON.parse(await readFile(resultPath, 'utf8'));
const metadata = result.sheet || result.receipt;
const dimensions = result.sheet ? metadata.canvas : result;
const { width, height } = pngDimensions(dimensions.width, dimensions.height);

// The SVG is emitted by the verified composer. Match the browser's rasterizer:
// map the complete vector period to the integer PNG dimensions and keep alpha.
const source = await readFile(svgPath, 'utf8');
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
await initWasm(await readFile(new URL('./resvg/index_bg.wasm', import.meta.url)));
const renderer = new Resvg(svg, options);
try {
  const image = renderer.render();
  try {
    if (image.width !== width || image.height !== height) throw new Error('PNG renderer returned unexpected dimensions.');
    const png = await withPngMetadata(new Blob([image.asPng()], { type: 'image/png' }), metadata, {
      transparentBackground: result.transparent_background || result.sheet?.transparent_background || false,
      dpi: result.print_dpi,
      metadataKeyword: result.sheet ? 'Sekka Motif Sheet' : 'Sekka Recipe',
    });
    await writeFile(pngPath, Buffer.from(await png.arrayBuffer()));
    console.log(JSON.stringify({ width, height, rasterizer: 'resvg-wasm@2.6.2' }));
  } finally { image.free(); }
} finally { renderer.free(); }
