export const COMPOSER_VERSION = "1.2.0";
export const SUPPORTED_DISTRIBUTIONS = Object.freeze(["legacy", "interleaved", "balanced"]);
export const SUPPORTED_TEMPLATES = Object.freeze(["grid", "hero_sparks", "flurry", "ice_garden", "kaleidoscope"]);
export const SUPPORTED_LAYOUTS = Object.freeze(["square", "halfdrop", "diagonal", "hex"]);

const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const MOTIF_ID = /^sekka\.page-(?:00[1-9]|0[1-9][0-9]|[1-9][0-9]{2})\.row-[1-9][0-9]*\.column-[1-9][0-9]*$/;
const DNA_KEYS = new Set(["hex", "berry", "crown", "eye", "tooth", "feather", "plume", "frond", "clover", "bud", "trefoil", "flare", "loop", "anchor", "maple", "circle"]);
function isDNAId(id) {
  if (typeof id !== "string" || !id.startsWith("sekka.dna-")) return false;
  const keys = id.slice("sekka.dna-".length).split("-");
  return keys.length === 3 && keys.every(key => DNA_KEYS.has(key));
}
const SHA256 = /^[0-9a-f]{64}$/;
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const ATTRIBUTION_FIELDS = ["project", "original_work", "original_author", "source_institution", "source_url", "required_credit"];
const MAX_REQUIRED_CREDIT_LENGTH = 16_384;
const PATH_ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const PATH_TOKEN = /[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g;
const XML_TEXT = /^[\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]+$/u;

function requireValue(condition, message) {
  if (!condition) throw new TypeError(message);
}

function validateRecord(value, fields, label, optional = []) {
  requireValue(value !== null && typeof value === "object" && !Array.isArray(value), `${label} must be an object`);
  for (const field of fields) {
    requireValue(Object.hasOwn(value, field), `${label}.${field} is required`);
  }
  for (const key of Object.keys(value)) {
    requireValue(fields.includes(key) || optional.includes(key), `${label}.${key} is not supported`);
  }
}

function validateNumber(value, min, max, label, integer = false) {
  requireValue(Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)),
    `${label} must be ${integer ? "an integer" : "a number"} between ${min} and ${max}`);
}

function validateReference(ref, label) {
  requireValue(typeof ref.motif_id === "string" && ref.motif_id.length <= 128 && (MOTIF_ID.test(ref.motif_id) || isDNAId(ref.motif_id)) && !/\s/.test(ref.motif_id), `${label}.motif_id is invalid`);
  requireValue(typeof ref.artifact_sha256 === "string" && ref.artifact_sha256.length === 64 && SHA256.test(ref.artifact_sha256), `${label}.artifact_sha256 is invalid`);
}

function validateAttribution(attribution) {
  validateRecord(attribution, ATTRIBUTION_FIELDS, "receipt.attribution");
  for (const key of ATTRIBUTION_FIELDS) {
    const value = attribution[key];
    const maxLength = key === "required_credit" ? MAX_REQUIRED_CREDIT_LENGTH : 4096;
    requireValue(typeof value === "string" && value.length <= maxLength && value.trim() && XML_TEXT.test(value),
      `receipt.attribution.${key} must be nonempty XML text`);
  }
  const sourceUrl = attribution.source_url;
  const urlError = "receipt.attribution.source_url must be an absolute HTTP URL";
  requireValue(/^https?:\/\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+$/i.test(sourceUrl)
    && !/\s|%(?![0-9A-Fa-f]{2})/.test(sourceUrl), urlError);
  try {
    const url = new URL(sourceUrl);
    const authority = sourceUrl.match(/^https?:\/\/([^/?#]+)/i)?.[1];
    const hostAndPort = authority?.split("@").at(-1);
    requireValue(hostAndPort && !hostAndPort.endsWith(":") && url.port !== "0", urlError);
    if (!hostAndPort.startsWith("[")) {
      const hostname = hostAndPort.split(":")[0].replace(/\.+$/, "");
      const labels = hostname.split(".");
      requireValue(hostname.length <= 253 && labels.every((label) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label)), urlError);
      if (labels.length === 4 && labels.every((label) => /^\d+$/.test(label))) {
        requireValue(url.hostname === hostname, urlError);
      }
    }
  } catch {
    throw new TypeError(urlError);
  }
}

/** Validate the public V1 receipt and this composer's bounded input limits. */
export function validateReceipt(receipt) {
  validateRecord(receipt, ["schema_version", "composer_version", "collection_release", "motifs", "canvas", "pattern", "colors", "seed", "attribution"], "receipt");
  requireValue(receipt.schema_version === "1.0.0", "Unsupported receipt schema_version");
  requireValue(["1.0.0", "1.1.0", COMPOSER_VERSION].includes(receipt.composer_version), "Unsupported receipt composer_version");
  requireValue(typeof receipt.collection_release === "string" && receipt.collection_release.length <= 128 && VERSION.test(receipt.collection_release) && !/\s/.test(receipt.collection_release), "Invalid collection_release");

  requireValue(Array.isArray(receipt.motifs) && receipt.motifs.length >= 1 && receipt.motifs.length <= 32,
    "receipt.motifs must contain between 1 and 32 references");
  for (const ref of receipt.motifs) {
    validateRecord(ref, ["motif_id", "artifact_sha256"], "motif reference");
    validateReference(ref, "motif reference");
  }
  if (receipt.motifs.some(ref => isDNAId(ref.motif_id))) {
    requireValue(receipt.collection_release === "1.0.0-dna" && receipt.motifs.length === 1,
      "DNA compositions require the dedicated DNA release and one derived reference");
  } else {
    requireValue(receipt.collection_release !== "1.0.0-dna", "DNA release requires a derived reference");
  }

  validateRecord(receipt.canvas, ["width", "height"], "receipt.canvas");
  validateNumber(receipt.canvas.width, 64, 8192, "canvas.width", true);
  validateNumber(receipt.canvas.height, 64, 8192, "canvas.height", true);
  validateRecord(receipt.pattern, ["layout", "scale", "density", "spacing", "orientation_deg", "placement_jitter", "rotation_jitter_deg"],
    "receipt.pattern", receipt.composer_version === "1.0.0" ? [] :
      receipt.composer_version === "1.1.0" ? ["distribution", "scale_jitter"] : ["distribution", "scale_jitter", "template", "template_intensity"]);
  const pattern = receipt.pattern;
  requireValue(SUPPORTED_LAYOUTS.includes(pattern.layout), `Unsupported pattern layout: ${pattern.layout}`);
  validateNumber(pattern.scale, 0.1, 2, "pattern.scale");
  validateNumber(pattern.density, 0.1, 4, "pattern.density");
  validateNumber(pattern.spacing, 0, 1024, "pattern.spacing");
  validateNumber(pattern.orientation_deg, -360, 360, "pattern.orientation_deg");
  validateNumber(pattern.placement_jitter, 0, 1, "pattern.placement_jitter");
  validateNumber(pattern.rotation_jitter_deg, 0, 180, "pattern.rotation_jitter_deg");
  if (Object.hasOwn(pattern, "distribution")) {
    requireValue(SUPPORTED_DISTRIBUTIONS.includes(pattern.distribution), "Unsupported pattern distribution");
  }
  if (Object.hasOwn(pattern, "scale_jitter")) validateNumber(pattern.scale_jitter, 0, 1, "pattern.scale_jitter");

  if (Object.hasOwn(pattern, "template")) requireValue(SUPPORTED_TEMPLATES.includes(pattern.template), "Unsupported pattern template");
  if (Object.hasOwn(pattern, "template_intensity")) validateNumber(pattern.template_intensity, 0, 1, "pattern.template_intensity");

  validateRecord(receipt.colors, ["background", "figures"], "receipt.colors");
  requireValue(typeof receipt.colors.background === "string" && receipt.colors.background.length === 7 && HEX_COLOR.test(receipt.colors.background), "Invalid background color");
  requireValue(Array.isArray(receipt.colors.figures) && receipt.colors.figures.length >= 1 && receipt.colors.figures.length <= 8,
    "receipt.colors.figures must contain between 1 and 8 colors");
  for (const color of receipt.colors.figures) {
    requireValue(typeof color === "string" && color.length === 7 && HEX_COLOR.test(color), "Invalid figure color");
  }
  validateNumber(receipt.seed, 0, 4294967295, "receipt.seed", true);
  validateAttribution(receipt.attribution);
}

/** Parse normalized path command groups. Only safe, finite path tokens are serialized. */
function normalizePathData(data) {
  requireValue(typeof data === "string" && data.length > 0 && data.length <= 100000, "Invalid or oversized path data");
  const tokens = [];
  let end = 0;
  for (const match of data.matchAll(PATH_TOKEN)) {
    requireValue(/^[\s,]*$/.test(data.slice(end, match.index)), "Path data contains invalid characters");
    tokens.push(match[0]);
    end = match.index + match[0].length;
  }
  requireValue(/^[\s,]*$/.test(data.slice(end)) && /^[Mm]$/.test(tokens[0]), "Path data must begin with a move command");
  let index = 0;
  while (index < tokens.length) {
    const command = tokens[index++].toUpperCase();
    const arity = PATH_ARITY[command];
    requireValue(arity !== undefined, "Invalid path command");
    const start = index;
    while (index < tokens.length && !/^[A-Za-z]$/.test(tokens[index])) {
      const value = Number(tokens[index]);
      validateNumber(value, -1000000, 1000000, "path coordinate");
      if (command === "A") {
        const parameter = (index - start) % arity;
        requireValue(parameter >= 2 || value >= 0, "Path arc radius must be positive or zero");
        requireValue(![3, 4].includes(parameter) || value === 0 || value === 1, "Invalid path arc flag");
      }
      tokens[index++] = String(value);
    }
    const count = index - start;
    requireValue(arity === 0 ? count === 0 : count >= arity && count % arity === 0, "Incorrect path command arguments");
  }
  return tokens.join(" ");
}

/**
 * Match trusted normalized path-only assets against receipt references. Artifact
 * digests identify the source SVG bytes, which callers verify before extraction.
 */
export function selectAssets(receipt, assets) {
  requireValue(Array.isArray(assets) && assets.length <= 256, "assets must be an array of at most 256 normalized motifs");
  const byId = new Map();
  let totalPathLength = 0;
  for (const asset of assets) {
    validateRecord(asset, ["motif_id", "artifact_sha256", "viewBox", "paths"], "motif asset");
    validateReference(asset, "motif asset");
    requireValue(!byId.has(asset.motif_id), `Duplicate motif asset: ${asset.motif_id}`);
    requireValue(Array.isArray(asset.viewBox) && asset.viewBox.length === 4, "Motif viewBox must be a four-number array");
    for (const coordinate of asset.viewBox.slice(0, 2)) validateNumber(coordinate, -1000000, 1000000, "viewBox origin");
    for (const dimension of asset.viewBox.slice(2)) validateNumber(dimension, 0.001, 1000000, "viewBox dimension");
    requireValue(Array.isArray(asset.paths) && asset.paths.length > 0 && asset.paths.length <= 512, "Motif paths must contain between 1 and 512 paths");
    const paths = Array.from(asset.paths, (path) => {
      validateRecord(path, ["d"], "motif path", ["fillRule"]);
      const fillRule = path.fillRule ?? "nonzero";
      requireValue(fillRule === "evenodd" || fillRule === "nonzero", "Unsupported path fillRule");
      requireValue(typeof path.d === "string", "Invalid path data");
      totalPathLength += path.d.length;
      requireValue(totalPathLength <= 1000000, "Total motif path data exceeds 1000000 characters");
      return { d: normalizePathData(path.d), fillRule };
    });
    byId.set(asset.motif_id, { ...asset, paths });
  }
  return receipt.motifs.map((ref) => {
    const asset = byId.get(ref.motif_id);
    requireValue(asset, `Missing motif asset: ${ref.motif_id}`);
    requireValue(asset.artifact_sha256 === ref.artifact_sha256, `Artifact digest mismatch: ${ref.motif_id}`);
    return asset;
  });
}
