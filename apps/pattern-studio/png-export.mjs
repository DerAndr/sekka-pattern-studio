const MAX_PNG_AXIS = 8192;
const MAX_PNG_PIXELS = 32_000_000;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** A raster tile has integer pixel dimensions, even when its SVG period is fractional. */
export function pngDimensions(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Invalid PNG dimensions.');
  }
  const size = { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  if (size.width > MAX_PNG_AXIS || size.height > MAX_PNG_AXIS || size.width * size.height > MAX_PNG_PIXELS) {
    throw new RangeError('This PNG exceeds 8192 pixels per side or 32 million pixels. Use SVG for larger output.');
  }
  return size;
}

// PNG iTXt chunks support Unicode archive credits and exact recipe JSON.
function pngChunk(type, data) {
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, chunk.length - 4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(chunk.length - 4, (crc ^ 0xffffffff) >>> 0);
  return chunk;
}

function textChunk(keyword, value) {
  return pngChunk('iTXt', new TextEncoder().encode(`${keyword}\0\0\0\0\0${value}`));
}

/** Replace any browser-generated physical density with the requested print DPI. */
async function printDensity(png, dpi) {
  if (!Number.isInteger(dpi) || dpi <= 0 || dpi > 1200) throw new RangeError('Invalid print DPI.');
  const data = new Uint8Array(9);
  const view = new DataView(data.buffer);
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  view.setUint32(0, pixelsPerMeter);
  view.setUint32(4, pixelsPerMeter);
  data[8] = 1;
  const bytes = new Uint8Array(await png.arrayBuffer());
  const file = new DataView(bytes.buffer);
  const chunks = [pngChunk('pHYs', data)];
  for (let offset = 33; offset < bytes.length;) {
    const length = file.getUint32(offset);
    const end = offset + length + 12;
    if (end > bytes.length) throw new Error('Invalid PNG chunk length.');
    if (String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) !== 'pHYs') chunks.push(bytes.subarray(offset, end));
    offset = end;
  }
  return chunks;
}

export async function withPngMetadata(png, receipt, { transparentBackground = false, blackAndWhite = false, dpi, metadataKeyword = 'Sekka Recipe' } = {}) {
  const header = new Uint8Array(await png.slice(0, 33).arrayBuffer());
  if (header.length !== 33 || !PNG_SIGNATURE.every((byte, i) => header[i] === byte) ||
      new DataView(header.buffer).getUint32(8) !== 13 || String.fromCharCode(...header.subarray(12, 16)) !== 'IHDR') {
    throw new Error('The browser did not produce a valid PNG.');
  }
  const description = [receipt.attribution.required_credit, receipt.attribution.source_url].join('\n');
  const exportMetadata = { ...(blackAndWhite ? { black_white_print: true } : {}), ...(transparentBackground ? { transparent_background: true } : {}), ...(dpi ? { dpi } : {}) };
  return new Blob([
    png.slice(0, 33), textChunk('Description', description), textChunk(metadataKeyword, JSON.stringify(receipt)),
    ...(Object.keys(exportMetadata).length ? [textChunk('Sekka Export', JSON.stringify(exportMetadata))] : []),
    ...(dpi ? await printDensity(png, dpi) : [png.slice(33)]),
  ], { type: 'image/png' });
}

/** Rasterize the verified, self-contained SVG locally, with the original repeat period. */
export async function rasterizePatternPng(result, receipt, options = {}) {
  const { width, height } = pngDimensions(result.width, result.height);
  const root = new DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg') throw new Error('The pattern SVG could not be decoded.');
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  // Map the whole fractional repeat cell onto whole pixels without letterboxing.
  root.setAttribute('preserveAspectRatio', 'none');
  const svg = new XMLSerializer().serializeToString(root);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The browser could not render this pattern as PNG.'));
      image.src = url;
    });
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('PNG rendering is unavailable in this browser.');
    context.drawImage(image, 0, 0, width, height);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('PNG encoding failed. Try a smaller image or download SVG.');
    return { blob: await withPngMetadata(png, receipt, options), width, height };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 1;
  }
}
