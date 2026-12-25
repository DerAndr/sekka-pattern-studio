import { selectAssets } from '../../packages/pattern-composer/validation.js';
import { artworkForStyle, artworkStyle, collectionAttribution, motifForReference } from './collection.mjs?v=20261230c';

const screen = (id, label, width, height) => ({ id, label, width, height });
const print = (id, label, width, height, unit) => {
  const dpi = 300;
  const pixels = value => Math.round(value * dpi / (unit === 'mm' ? 25.4 : 1));
  return { id, label, width: pixels(width), height: pixels(height), dpi, physical: { width: `${width}${unit}`, height: `${height}${unit}` } };
};

export const SURFACE_SIZES = [
  { label: 'Desktop wallpapers', sizes: [
    screen('full-hd', 'Full HD', 1920, 1080),
    screen('qhd', 'QHD', 2560, 1440),
    screen('4k', '4K UHD', 3840, 2160),
    screen('ultrawide', 'Ultrawide', 3440, 1440),
    screen('macbook', 'Laptop 16:10', 2560, 1600),
  ] },
  { label: 'Mobile and social', sizes: [
    screen('phone', 'Phone 9:16', 1080, 1920),
    screen('phone-tall', 'Tall phone', 1440, 3200),
    screen('square', 'Square', 1080, 1080),
  ] },
  { label: 'Print · 300 dpi', sizes: [
    print('a5', 'A5 portrait', 148, 210, 'mm'),
    print('a4', 'A4 portrait', 210, 297, 'mm'),
    print('a4-landscape', 'A4 landscape', 297, 210, 'mm'),
    print('a3', 'A3 portrait', 297, 420, 'mm'),
    print('letter', 'US Letter', 8.5, 11, 'in'),
    print('photo-4x6', 'Photo 4 × 6 in', 4, 6, 'in'),
  ] },
];

export function getSurfaceSize(id) {
  return SURFACE_SIZES.flatMap(group => group.sizes).find(size => size.id === id) || null;
}

/** Snapshot the editable receipt and the options used for a completed export. */
export function exportManifest(receipt, { mode, size = null, format, transparentBackground, blackAndWhite = false }) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt) ||
      !['tile', 'surface'].includes(mode) || !['svg', 'png'].includes(format) ||
      typeof transparentBackground !== 'boolean' || typeof blackAndWhite !== 'boolean' ||
      (size !== null && (mode !== 'surface' || typeof size !== 'string' || !getSurfaceSize(size)))) {
    throw new Error('Invalid pattern export settings.');
  }
  return {
    schema_version: 1,
    receipt: structuredClone(receipt),
    export: { mode, size, format, transparent_background: transparentBackground, ...(blackAndWhite ? { black_white_print: true } : {}) },
  };
}

export function surfaceReceipt(receipt, size) {
  return size ? { ...receipt, canvas: { width: size.width, height: size.height } } : receipt;
}

export function printSvg(result, size) {
  if (!size?.physical) return result.svg;
  return result.svg.replace(`<svg xmlns="http://www.w3.org/2000/svg" width="${result.width}" height="${result.height}"`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.physical.width}" height="${size.physical.height}"`);
}

const xml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function motifSheetMetadata(receipt, byId, scope, labels, transparent, { demo = false, collectionRelease = receipt.collection_release } = {}) {
  if (!['selected', 'collection'].includes(scope)) throw new Error('Invalid motif sheet scope.');
  const style = artworkStyle(receipt.motifs, byId) === 'clean' ? 'clean' : 'historical';
  const selected = scope === 'selected'
    ? receipt.motifs.map(ref => motifForReference(byId.get(ref.motif_id), ref))
    : [...byId.values()].map(motif => artworkForStyle(motif, style === 'clean' && motif.variants?.clean ? 'clean' : 'historical'));
  return {
    schema_version: 1, collection_release: collectionRelease, scope,
    motifs: selected.map(motif => ({ motif_id: motif.id, artifact_sha256: motif.assets.svg.sha256 })),
    colors: { background: receipt.colors.background, ink: receipt.colors.figures[0] },
    labels, transparent_background: transparent,
    attribution: demo ? receipt.attribution : collectionAttribution(selected),
  };
}

/** Arrange each verified motif exactly once in a reusable vector contact sheet. */
export function composeMotifSheet(sheet, assets) {
  const { motifs, colors, labels, transparent_background: transparent } = sheet;
  if (!motifs.length || motifs.length > 256 || new Set(motifs.map(ref => ref.motif_id)).size !== motifs.length || assets.length !== motifs.length) {
    throw new Error('Choose between 1 and 256 unique motifs for a sheet.');
  }
  if (![colors.background, colors.ink].every(color => /^#[0-9a-f]{6}$/i.test(color))) throw new Error('Invalid sheet colors.');
  const columns = Math.ceil(Math.sqrt(motifs.length));
  const rows = Math.ceil(motifs.length / columns);
  const cell = motifs.length <= 32 ? 384 : 240;
  const width = columns * cell, height = rows * cell;
  const padding = Math.round(cell * 0.1), artSize = cell - 2 * padding - (labels ? 22 : 0);
  const metadata = { ...sheet, canvas: { width, height } };
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <metadata>${xml(JSON.stringify(metadata))}</metadata>`,
  ];
  if (!transparent) lines.push(`  <rect width="${width}" height="${height}" fill="${colors.background}"/>`);
  for (const [index, ref] of motifs.entries()) {
    // Validate independently to retain the composer's per-artwork path limits
    // without applying the small-pattern aggregate limit to the whole library.
    const [asset] = selectAssets({ motifs: [ref] }, [assets[index]]);
    const x = (index % columns) * cell, y = Math.floor(index / columns) * cell;
    const artX = x + (cell - artSize) / 2;
    const artY = y + padding;
    const name = ref.motif_id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C');
    lines.push(`  <g id="${ref.motif_id}">`,
      `    <svg x="${artX}" y="${artY}" width="${artSize}" height="${artSize}" viewBox="${asset.viewBox.join(' ')}" overflow="hidden">`,
      ...asset.paths.map(path => `      <path d="${path.d}" fill="${colors.ink}" fill-rule="${path.fillRule}"/>`),
      '    </svg>');
    if (labels) lines.push(`    <text x="${x + cell / 2}" y="${y + cell - padding}" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="${colors.ink}">${xml(name)}</text>`);
    lines.push('  </g>');
  }
  lines.push('</svg>');
  return { svg: lines.join('\n'), width, height, metadata };
}
