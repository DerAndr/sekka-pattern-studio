import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { COMPOSER_VERSION, composePatternSvg } from '../../packages/pattern-composer/index.js';
import { artworkForStyle, checkCollectionReceipt, collectionAttribution, motifForReference, validateIndex } from '../../apps/pattern-studio/collection.mjs';
import { createReceipt, encodeRemix } from '../../apps/pattern-studio/creative.mjs';
import { availablePresets, presetReceipt } from '../../apps/pattern-studio/presets.mjs';
import { getSurfaceSize, surfaceReceipt, printSvg, motifSheetMetadata, composeMotifSheet, SURFACE_SIZES } from '../../apps/pattern-studio/export-options.mjs';

const STUDIO_URL = 'https://derandr.github.io/sekka-pattern-studio/';
const INDEX = new URL('../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
const PALETTES = new URL('../palettes.json', import.meta.url);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

const USAGE = `Usage (from an approved public repository checkout):
  node public_assets/agent/compose.mjs --list-presets
  node public_assets/agent/compose.mjs --preset <preset-id> [output.svg] [--mode tile|surface] [--transparent-background] [--black-white-print] [--size <size-id>]
  node public_assets/agent/compose.mjs --spec <design.json> [output.svg] [--mode tile|surface] [--transparent-background] [--black-white-print] [--size <size-id>]
  node public_assets/agent/compose.mjs <receipt.json> [output.svg] [--mode tile|surface] [--transparent-background] [--black-white-print] [--size <size-id>]
  node public_assets/agent/compose.mjs --preset <preset-id> [output.svg] --sheet selected|collection [--no-labels] [--transparent-background]

Size IDs: ${SURFACE_SIZES.flatMap(group => group.sizes.map(size => size.id)).join(', ')}. Sizes select surface export. Motif sheets write a .sheet.json sidecar. Pattern exports return the verified receipt and Remix URL; supplying output.svg writes the SVG and .receipt.json sidecar. The default export mode is tile. Add --prepare without an output path to validate the input and identify required artwork before fetching it. Python 3 is required for SVG parsing (set PYTHON to its executable if necessary).`;

function parseArgs(argv) {
  const args = [...argv];
  if (args.length === 1 && args[0] === '--list-presets') return { list: true };
  const prepareIndex = args.indexOf('--prepare');
  const prepare = prepareIndex >= 0;
  if (prepare) args.splice(prepareIndex, 1);
  let mode = 'tile';
  const modeIndex = args.indexOf('--mode');
  if (modeIndex >= 0) {
    mode = args[modeIndex + 1];
    if (!['tile', 'surface'].includes(mode)) throw new Error('Export mode must be tile or surface.');
    args.splice(modeIndex, 2);
  }
  const transparentIndex = args.indexOf('--transparent-background');
  const transparentBackground = transparentIndex >= 0;
  if (transparentBackground) args.splice(transparentIndex, 1);
  const blackWhiteIndex = args.indexOf('--black-white-print');
  const blackAndWhite = blackWhiteIndex >= 0;
  if (blackAndWhite) args.splice(blackWhiteIndex, 1);
  const sizeIndex = args.indexOf('--size');
  let size = null;
  if (sizeIndex >= 0) {
    size = getSurfaceSize(args[sizeIndex + 1]);
    if (!size || modeIndex >= 0 && mode !== 'surface') throw new Error('Choose a supported surface size.');
    mode = 'surface';
    args.splice(sizeIndex, 2);
  }
  const sheetIndex = args.indexOf('--sheet');
  let sheet = null;
  if (sheetIndex >= 0) {
    sheet = args[sheetIndex + 1];
    if (!['selected', 'collection'].includes(sheet) || size || modeIndex >= 0) throw new Error('Choose a sheet scope without a pattern size or mode.');
    args.splice(sheetIndex, 2);
  }
  if (sheet && blackAndWhite) throw new Error('--black-white-print applies to patterns only.');
  const labelsIndex = args.indexOf('--no-labels');
  const labels = labelsIndex < 0;
  if (!labels) {
    if (!sheet) throw new Error('--no-labels requires --sheet.');
    args.splice(labelsIndex, 1);
  }
  let kind = 'receipt';
  if (['--spec', '--preset'].includes(args[0])) kind = args.shift().slice(2);
  const [input, output] = args;
  if (!input || input.startsWith('--') || args.length > 2 || (output && !output.toLowerCase().endsWith('.svg'))) {
    throw new Error('Invalid arguments. Supply a preset ID or a JSON path, optionally followed by output.svg.');
  }
  if (prepare && output) throw new Error('--prepare returns artwork references without writing a file.');
  return { kind, input, output, mode, transparentBackground, blackAndWhite, size, sheet, labels, prepare };
}

function requireObject(value, fields, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) {
    throw new Error(`Unknown or invalid fields in ${label}.`);
  }
}

function buildSpec(spec, byId, version, palettes) {
  requireObject(spec, ['motifs', 'palette', 'colors', 'seed', 'canvas', 'pattern'], 'spec');
  if (!Array.isArray(spec.motifs) || !spec.motifs.length || spec.motifs.length > 32) throw new Error('Choose between 1 and 32 verified motifs.');
  const selected = spec.motifs.map(choice => {
    requireObject(choice, ['id', 'style'], 'motif choice');
    const motif = byId.get(choice.id);
    if (!motif) throw new Error(`Unknown verified motif: ${choice.id}.`);
    return artworkForStyle(motif, choice.style === undefined ? 'historical' : choice.style);
  });
  if (spec.palette !== undefined && spec.colors !== undefined) throw new Error('Choose a palette ID or explicit colors.');
  const paletteId = spec.palette ?? 'edo_classic_indigo';
  const palette = palettes[paletteId];
  if (typeof paletteId !== 'string' || !Object.hasOwn(palettes, paletteId)) throw new Error(`Unknown palette: ${paletteId}.`);
  const references = selected.map(motif => ({ motif_id: motif.id, artifact_sha256: motif.assets.svg.sha256 }));
  const receipt = createReceipt(references, palette, collectionAttribution(selected), COMPOSER_VERSION);
  receipt.collection_release = version;
  if (spec.colors !== undefined) receipt.colors = spec.colors;
  if (spec.seed !== undefined) receipt.seed = spec.seed;
  if (spec.canvas !== undefined) receipt.canvas = spec.canvas;
  if (spec.pattern !== undefined) {
    requireObject(spec.pattern, Object.keys(receipt.pattern), 'pattern');
    receipt.pattern = { ...receipt.pattern, ...spec.pattern };
  }
  return receipt;
}

// Parse exclusively the bytes already verified against the collection digest.
// This mirrors the browser's path-only SVG ingestion without a Node dependency.
const PARSE_SVGS = `import sys, json, base64, xml.etree.ElementTree as ET
ns = '{http://www.w3.org/2000/svg}'
result = []
for src in json.load(sys.stdin):
    data = base64.b64decode(src, validate=True)
    if b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():
        raise ValueError('DTD/entity declarations are unsupported')
    svg = ET.fromstring(data)
    if svg.tag != ns + 'svg' or 'transform' in svg.attrib:
        raise ValueError('Expected a normalized SVG root')
    viewbox = [float(v) for v in svg.attrib['viewBox'].replace(',', ' ').split()]
    paths = []
    for child in svg:
        if child.tag == ns + 'metadata':
            continue
        if child.tag != ns + 'path' or len(child) or 'transform' in child.attrib:
            raise ValueError('Unsupported SVG artwork; expected path-only motifs')
        paths.append({'d': child.attrib['d'], 'fillRule': child.attrib.get('fill-rule', 'nonzero')})
    result.append({'viewBox': viewbox, 'paths': paths})
json.dump(result, sys.stdout)`;

function readArtwork(receipt, byId) {
  const bytes = receipt.motifs.map(reference => {
    const descriptor = motifForReference(byId.get(reference.motif_id), reference).assets.svg;
    const svg = readFileSync(new URL(descriptor.path, INDEX));
    if (svg.byteLength !== descriptor.bytes) throw new Error(`Artwork size mismatch: ${reference.motif_id}.`);
    if (createHash('sha256').update(svg).digest('hex') !== descriptor.sha256) throw new Error(`Artwork digest mismatch: ${reference.motif_id}.`);
    return svg.toString('base64');
  });
  const parser = spawnSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), ['-c', PARSE_SVGS], {
    input: JSON.stringify(bytes), encoding: 'utf8', maxBuffer: 128 * 1024 * 1024,
  });
  if (parser.error) throw new Error(`Could not run Python 3 SVG parser: ${parser.error.message}`);
  if (parser.status !== 0) throw new Error(`SVG parser rejected artwork: ${parser.stderr.trim()}`);
  const parsed = JSON.parse(parser.stdout);
  if (parsed.length !== receipt.motifs.length) throw new Error('Unexpected artwork parser result.');
  return parsed.map((motif, index) => ({ ...receipt.motifs[index], ...motif }));
}

function main(argv) {
  if (!argv.length || (argv.length === 1 && argv[0] === '--help')) {
    console.log(USAGE);
    return;
  }
  const args = parseArgs(argv);
  const index = validateIndex(readJson(INDEX), INDEX);
  const byId = new Map(index.motifs.map(motif => [motif.id, motif]));
  const presets = availablePresets(byId);
  if (args.list) {
    console.log(JSON.stringify(presets, null, 2));
    return;
  }
  let receipt;
  if (args.kind === 'preset') {
    const preset = presets.find(candidate => candidate.id === args.input);
    if (!preset) throw new Error(`Unknown preset: ${args.input}. Use --list-presets.`);
    receipt = presetReceipt(preset, byId, index.version);
  } else if (args.kind === 'spec') {
    receipt = buildSpec(readJson(args.input), byId, index.version, readJson(PALETTES).palettes);
  } else {
    receipt = readJson(args.input);
  }
  const verified = surfaceReceipt(checkCollectionReceipt(receipt, byId, index.version, null, index.compatibleReleases), args.size);
  if (args.prepare) {
    const sheet = args.sheet ? motifSheetMetadata(verified, byId, args.sheet, args.labels, args.transparentBackground, { collectionRelease: index.version }) : null;
    console.log(JSON.stringify({ receipt: verified, ...(sheet ? { sheet } : {}), artwork_verified: false }, null, 2));
    return;
  }
  if (args.sheet) {
    const sheet = motifSheetMetadata(verified, byId, args.sheet, args.labels, args.transparentBackground, { collectionRelease: index.version });
    const result = composeMotifSheet(sheet, readArtwork(sheet, byId));
    let output, sheetPath;
    if (args.output) {
      output = resolve(args.output);
      sheetPath = output + '.sheet.json';
      if (args.kind !== 'preset' && [output, sheetPath].includes(resolve(args.input))) throw new Error('Choose an output path different from the input JSON.');
      writeFileSync(output, result.svg, 'utf8');
      writeFileSync(sheetPath, JSON.stringify(result.metadata, null, 2) + '\n', 'utf8');
    }
    console.log(JSON.stringify({ sheet: result.metadata, artwork_verified: true, ...(output ? { output, sheet_path: sheetPath } : {}) }, null, 2));
    return;
  }
  const assets = readArtwork(verified, byId);
  // Preview and export share the same periodic cell. Ensure that both sizes are viable.
  const tile = composePatternSvg(verified, assets, { mode: 'tile', transparentBackground: args.transparentBackground, blackAndWhite: args.blackAndWhite });
  const surface = composePatternSvg(verified, assets, { mode: 'surface', transparentBackground: args.transparentBackground, blackAndWhite: args.blackAndWhite });
  const result = args.mode === 'tile' ? tile : surface;
  const remixUrl = STUDIO_URL + '#recipe=' + encodeRemix(verified);
  let output;
  let receiptPath;
  if (args.output) {
    output = resolve(args.output);
    receiptPath = output + '.receipt.json';
    if (args.kind !== 'preset' && [output, receiptPath].includes(resolve(args.input))) throw new Error('Choose an output path different from the input JSON.');
    writeFileSync(output, printSvg(result, args.size), 'utf8');
    writeFileSync(receiptPath, JSON.stringify(verified, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify({ receipt: verified, remix_url: remixUrl, mode: args.mode, width: result.width, height: result.height,
    placement_count: result.placementCount, artwork_verified: true, ...(args.size ? { size_id: args.size.id, ...(args.size.dpi ? { print_dpi: args.size.dpi, physical_size: args.size.physical } : {}) } : {}),
    ...(args.transparentBackground ? { transparent_background: true } : {}), ...(args.blackAndWhite ? { black_white_print: true } : {}), ...(output ? { output, receipt_path: receiptPath } : {}) }, null, 2));
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`Sekka Pattern Studio: ${error.message}`);
  process.exitCode = 1;
}
