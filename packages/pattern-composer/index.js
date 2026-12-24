import { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, selectAssets, validateReceipt } from "./validation.js";
import { assignMixedPairs, mixedDimensions } from "./distribution.js";

import { organicSlots } from "./templates-organic.js";
import { structuredSlots } from "./templates-structured.js";

export { COMPOSER_VERSION, SUPPORTED_DISTRIBUTIONS, SUPPORTED_TEMPLATES, SUPPORTED_LAYOUTS, validateReceipt };

/**
 * @typedef {object} MotifAsset
 * @property {string} motif_id
 * @property {string} artifact_sha256
 * @property {[number, number, number, number]} viewBox
 * @property {{d: string, fillRule?: "nonzero"|"evenodd"}[]} paths
 */

/**
 * @typedef {object} Placement
 * @property {number} index
 * @property {number} row
 * @property {number} column
 * @property {number} motifIndex Index into the ordered receipt motifs.
 * @property {string} motif_id
 * @property {string} color
 * @property {number} x Center in the repeat cell.
 * @property {number} y Center in the repeat cell.
 * @property {number} width
 * @property {number} height
 * @property {number} rotation
 */

/**
 * @typedef {object} RepeatCell
 * @property {number} width
 * @property {number} height
 * @property {number} stepX
 * @property {number} stepY
 * @property {number} rows
 * @property {number} columns
 * @property {Placement[]} placements Canonical cell centers.
 * @property {(Placement & {shiftX: number, shiftY: number})[]} uses Periodic copies intersecting the tile.
 */

const BASE_PITCH = 160;
const BASE_MOTIF_RATIO = 0.72;
const LAYOUT_ROWS = { square: 1, halfdrop: 2, diagonal: 4, hex: 2 };
const MAX_PLACEMENTS = 2048;
const MAX_USES = 8192;
const MAX_TILE_DIMENSION = 32768;

// Match the existing Python RNG constants and unsigned 32-bit arithmetic.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function gcd(a, b) {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

function lcm(a, b) {
  return a * b / gcd(a, b);
}

// Quantize geometry before calculating the period and serialize with the same
// precision. A translated edge copy and its original retain the exact period.
function quantize(value) {
  return Math.round(value * 1000000) / 1000000 || 0;
}

function wrap(value, period) {
  const wrapped = quantize(((value % period) + period) % period);
  return wrapped === period ? 0 : wrapped;
}

function rowOffset(layout, row, pitch) {
  if (layout === "square") return 0;
  if (layout === "diagonal") return (row % 4) * pitch / 4;
  return (row % 2) * pitch / 2;
}

function repeatDimensions(receipt) {
  const { pattern, motifs, colors } = receipt;
  const stepX = quantize(BASE_PITCH / pattern.density + pattern.spacing);
  const stepY = pattern.layout === "hex" ? quantize(stepX * Math.sqrt(3) / 2) : stepX;

  // The legacy row-major motif/color cycle runs over canonical columns. Its
  // phase must return after both horizontal and vertical translations.
  let columns, rows;
  const distribution = pattern.distribution ?? "legacy";
  if ((pattern.template ?? "grid") !== "grid") {
    // Multi-role templates use a fixed, bounded periodic supercell.
    columns = rows = 8;
  } else if (distribution === "legacy" || motifs.length * colors.figures.length === 1) {
    columns = lcm(motifs.length, colors.figures.length);
    rows = lcm(LAYOUT_ROWS[pattern.layout], colors.figures.length);
    if (pattern.placement_jitter > 0 || pattern.rotation_jitter_deg > 0 || (pattern.scale_jitter ?? 0) > 0) {
      columns *= Math.ceil(4 / columns);
      rows *= Math.ceil(4 / rows);
    }
  } else {
    const dimensions = mixedDimensions(motifs.length, colors.figures.length, LAYOUT_ROWS[pattern.layout],
      stepX, stepY, MAX_TILE_DIMENSION, MAX_PLACEMENTS);
    if (!dimensions) throw new RangeError("Mixed repeat exceeds the supported tile dimension or placement budget");
    ({ rows, columns } = dimensions);
  }
  const width = quantize(columns * stepX);
  const height = quantize(rows * stepY);
  if (columns * rows > MAX_PLACEMENTS) {
    throw new RangeError(`Repeat cell exceeds ${MAX_PLACEMENTS} placements`);
  }
  if (width > MAX_TILE_DIMENSION || height > MAX_TILE_DIMENSION) {
    throw new RangeError(`Repeat cell exceeds ${MAX_TILE_DIMENSION} pixels on an axis`);
  }
  return { width, height, stepX, stepY, rows, columns };
}

function repeatUses(placements, width, height) {
  const uses = [];
  for (const placement of placements) {
    // The circumscribed rectangle radius conservatively bounds every rotation.
    // Include all periodic copies with potential ink inside the clipped tile.
    const radius = Math.hypot(placement.width, placement.height) / 2 + 0.000002;
    const minShiftX = Math.ceil((-placement.x - radius) / width);
    const maxShiftX = Math.floor((width - placement.x + radius) / width);
    const minShiftY = Math.ceil((-placement.y - radius) / height);
    const maxShiftY = Math.floor((height - placement.y + radius) / height);
    for (let shiftY = minShiftY; shiftY <= maxShiftY; shiftY++) {
      for (let shiftX = minShiftX; shiftX <= maxShiftX; shiftX++) {
        if (uses.length >= MAX_USES) throw new RangeError(`Repeat cell exceeds ${MAX_USES} visible uses`);
        uses.push({
          ...placement,
          x: quantize(placement.x + shiftX * width),
          y: quantize(placement.y + shiftY * height),
          shiftX,
          shiftY,
        });
      }
    }
  }
  return uses;
}

function buildTemplateCell(receipt, assets, cell) {
  const { pattern, colors } = receipt;
  const { width, height } = cell;
  const motifSize = BASE_PITCH * BASE_MOTIF_RATIO * pattern.scale / pattern.density;
  const random = seededRandom(receipt.seed ^ 0x9e3779b9);
  const sizeRandom = seededRandom(receipt.seed ^ 0x85ebca6b);
  const rotationRandom = seededRandom(receipt.seed ^ 0xc2b2ae35);
  const slots = ["hero_sparks", "flurry"].includes(pattern.template)
    ? organicSlots(receipt, cell, { random, wrap, quantize })
    : structuredSlots(receipt, cell, { random, wrap, quantize });
  if (slots.length === 0 || slots.length > MAX_PLACEMENTS) {
    throw new RangeError("Template exceeds the supported placement budget");
  }
  const placements = slots.map((slot, index) => {
    const asset = assets[slot.motifIndex];
    const [, , motifWidth, motifHeight] = asset.viewBox;
    const variation = 1 + (2 * sizeRandom() - 1) * 0.35 * (pattern.scale_jitter ?? 0);
    const sizeRatio = motifSize * slot.size * variation / Math.max(motifWidth, motifHeight);
    const drawWidth = quantize(motifWidth * sizeRatio);
    const drawHeight = quantize(motifHeight * sizeRatio);
    if (drawWidth <= 0 || drawHeight <= 0) {
      throw new RangeError(`Motif render dimensions are too small: ${asset.motif_id}`);
    }
    return {
      index,
      row: slot.row,
      column: slot.column,
      role: slot.role,
      motifIndex: slot.motifIndex,
      motif_id: asset.motif_id,
      color: colors.figures[slot.colorIndex].toUpperCase(),
      x: wrap(slot.x, width),
      y: wrap(slot.y, height),
      width: drawWidth,
      height: drawHeight,
      rotation: quantize(pattern.orientation_deg + slot.rotation + (2 * rotationRandom() - 1) * pattern.rotation_jitter_deg),
    };
  });
  return { ...cell, placements, uses: repeatUses(placements, width, height) };
}

function buildRepeatCell(receipt, assets) {
  const cell = repeatDimensions(receipt);
  if ((receipt.pattern.template ?? "grid") !== "grid") return buildTemplateCell(receipt, assets, cell);
  const { pattern, colors } = receipt;
  const { width, height, stepX, stepY, rows, columns } = cell;
  const motifSize = BASE_PITCH * BASE_MOTIF_RATIO * pattern.scale / pattern.density;
  const random = seededRandom(receipt.seed);
  const scaleRandom = seededRandom(receipt.seed ^ 0x85ebca6b);
  const distribution = pattern.distribution ?? "legacy";
  const assignments = distribution === "legacy" ? null : assignMixedPairs(distribution, pattern.layout,
    rows, columns, assets.map(asset => asset.motif_id), colors.figures, receipt.seed);
  const placements = [];

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      const motifIndex = assignments ? assignments[index].motifIndex : index % assets.length;
      const asset = assets[motifIndex];
      const [, , motifWidth, motifHeight] = asset.viewBox;
      const scaleVariation = 1 + (2 * scaleRandom() - 1) * 0.35 * (pattern.scale_jitter ?? 0);
      const sizeRatio = motifSize * scaleVariation / Math.max(motifWidth, motifHeight);
      const drawWidth = quantize(motifWidth * sizeRatio);
      const drawHeight = quantize(motifHeight * sizeRatio);
      if (drawWidth <= 0 || drawHeight <= 0) {
        throw new RangeError(`Motif render dimensions are too small: ${asset.motif_id}`);
      }
      const jitterX = (2 * random() - 1) * stepX * 0.25 * pattern.placement_jitter;
      const jitterY = (2 * random() - 1) * stepY * 0.25 * pattern.placement_jitter;
      const jitterRotation = (2 * random() - 1) * pattern.rotation_jitter_deg;
      placements.push({
        index,
        row,
        column,
        motifIndex,
        motif_id: asset.motif_id,
        color: colors.figures[assignments ? assignments[index].colorIndex : (row + column + index) % colors.figures.length].toUpperCase(),
        x: wrap((column + 0.5) * stepX + rowOffset(pattern.layout, row, stepX) + jitterX, width),
        y: wrap((row + 0.5) * stepY + jitterY, height),
        width: drawWidth,
        height: drawHeight,
        rotation: quantize(pattern.orientation_deg + jitterRotation),
      });
    }
  }
  return { ...cell, placements, uses: repeatUses(placements, width, height) };
}

/**
 * Plan a rectangular repeat tile independently of the preview/export dimensions.
 * @param {object} receipt V1 pattern receipt
 * @param {MotifAsset[]} assets Approved, normalized assets matching receipt references
 * @returns {RepeatCell}
 */
export function planRepeatCell(receipt, assets) {
  validateReceipt(receipt);
  return buildRepeatCell(receipt, selectAssets(receipt, assets));
}

function escapeXml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Compose deterministic standalone SVG from the same periodic tile used by the
 * surface preview. All artwork comes from normalized path records.
 * @param {object} receipt V1 pattern receipt
 * @param {MotifAsset[]} assets Approved, normalized assets matching receipt references
 * @param {{mode?: "surface"|"tile", idPrefix?: string, transparentBackground?: boolean, blackAndWhite?: boolean}} [options]
 * @returns {{svg: string, width: number, height: number, repeatCell: RepeatCell, placementCount: number}}
 */
export function composePatternSvg(receipt, assets, { mode = "surface", idPrefix = "sekka", transparentBackground = false, blackAndWhite = false } = {}) {
  if (mode !== "surface" && mode !== "tile") throw new TypeError(`Unsupported SVG export mode: ${mode}`);
  if (typeof blackAndWhite !== "boolean") throw new TypeError("blackAndWhite must be a boolean");
  if (typeof transparentBackground !== "boolean") throw new TypeError("transparentBackground must be a boolean");
  if (typeof idPrefix !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(idPrefix) || /\s/.test(idPrefix)) {
    throw new TypeError("Invalid SVG ID prefix");
  }
  validateReceipt(receipt);
  const selected = selectAssets(receipt, assets);
  const repeatCell = buildRepeatCell(receipt, selected);
  const { width, height } = mode === "tile" ? repeatCell : receipt.canvas;
  const symbolById = new Map();
  const symbols = [];

  for (const asset of selected) {
    if (symbolById.has(asset.motif_id)) continue;
    const symbolId = `${idPrefix}-motif-${symbols.length}`;
    symbolById.set(asset.motif_id, symbolId);
    const sourcePaths = asset.paths.map((path) => `      <path d="${path.d}" fill="currentColor" fill-rule="${path.fillRule}"/>`);
    symbols.push([
      `    <symbol id="${symbolId}" viewBox="${asset.viewBox.join(" ")}" overflow="hidden">`,
      ...sourcePaths,
      "    </symbol>",
    ].join("\n"));
  }

  const uses = repeatCell.uses.map((placement) => {
    const symbolId = symbolById.get(placement.motif_id);
    const transform = `translate(${placement.x} ${placement.y}) rotate(${placement.rotation})`;
    return `      <use href="#${symbolId}" x="${-placement.width / 2}" y="${-placement.height / 2}" width="${placement.width}" height="${placement.height}" color="${blackAndWhite ? "#000000" : placement.color}" transform="${transform}"/>`;
  });
  const attribution = receipt.attribution;
  const metadata = escapeXml([
    attribution.required_credit,
    attribution.source_url,
    `schema_version=${receipt.schema_version}`,
    `composer_version=${receipt.composer_version}`,
    `collection_release=${receipt.collection_release}`,
    ...(transparentBackground ? ["export_background=transparent"] : []),
    ...(blackAndWhite ? ["export_ink=black_and_white"] : []),
    ...receipt.motifs.map((ref) => `${ref.motif_id} sha256=${ref.artifact_sha256}`),
  ].join("\n"));
  const patternId = `${idPrefix}-repeat`;
  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <metadata>${metadata}</metadata>`,
    "  <defs>",
    ...symbols,
    `    <pattern id="${patternId}" patternUnits="userSpaceOnUse" patternContentUnits="userSpaceOnUse" width="${repeatCell.width}" height="${repeatCell.height}" overflow="hidden">`,
    ...uses,
    "    </pattern>",
    "  </defs>",
    ...(transparentBackground ? [] : [`  <rect width="${width}" height="${height}" fill="${blackAndWhite ? "#FFFFFF" : receipt.colors.background.toUpperCase()}"/>`]),
    `  <rect width="${width}" height="${height}" fill="url(#${patternId})"/>`,
    "</svg>",
  ].join("\n");
  return { svg, width, height, repeatCell, placementCount: repeatCell.placements.length };
}
