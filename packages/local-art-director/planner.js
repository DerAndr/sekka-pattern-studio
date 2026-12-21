// The compact plan vocabulary is shared with the supervised Sekka planner.
export const PLAN_FIELDS = Object.freeze({
  shape: ['branching', 'floral', 'star', 'geometric', 'rings', 'ornamental', 'outline', 'spokes'],
  template: ['grid', 'hero', 'flurry', 'garden', 'pair'],
  palette: ['navy', 'ice', 'sage', 'gold', 'indigo', 'ivory', 'rose', 'mint'],
  size: ['small', 'medium', 'large'],
  spacing: ['dense', 'balanced', 'airy'],
  variation: ['regular', 'gentle', 'playful'],
});

export const PLAN_SYSTEM = 'Design a seamless pattern with restored historical snow crystal motifs. ' +
  'Return exactly six lowercase words in this order: shape template palette size spacing variation. ' +
  'Shapes: branching floral star geometric rings ornamental outline spokes. ' +
  'Templates: grid hero flurry garden pair. ' +
  'Palettes: navy ice sage gold indigo ivory rose mint. ' +
  'Sizes: small medium large. Spacing: dense balanced airy. ' +
  'Variation: regular gentle playful. Choose the closest creative plan. Output only the six words.';

export function parsePlan(text) {
  if (typeof text !== 'string' || text.length > 200) return null;
  const words = text.trim().toLowerCase().split(/\s+/);
  const fields = Object.keys(PLAN_FIELDS);
  if (words.length !== fields.length || !fields.every((field, index) => PLAN_FIELDS[field].includes(words[index]))) return null;
  return Object.fromEntries(fields.map((field, index) => [field, words[index]]));
}

const REQUIRED_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_q4.onnx'];
const ALLOWED_FILES = new Set([...REQUIRED_FILES, 'generation_config.json', 'special_tokens_map.json', 'merges.txt', 'vocab.json',
  'onnx/model_q4.onnx_data', 'onnx/model_q4.onnx.data']);

export function selectedPlannerFiles(fileList) {
  return Array.from(fileList, file => ({
    path: file.webkitRelativePath.split('/').slice(1).join('/'),
    file,
  })).filter(item => ALLOWED_FILES.has(item.path));
}

/** Accept only genuine browser-selected files from the documented ONNX bundle. */
export function validatePlannerFiles(files) {
  if (!Array.isArray(files) || files.length > ALLOWED_FILES.size) throw new TypeError('Choose the ONNX planner model folder.');
  const seen = new Set();
  for (const { path, file } of files) {
    if (!ALLOWED_FILES.has(path) || seen.has(path) || !(file instanceof Blob) || file.size < 1 ||
        file.size > (path.startsWith('onnx/') ? 500 * 1024 ** 2 : 20 * 1024 ** 2)) {
      throw new TypeError('The selected planner bundle is invalid.');
    }
    seen.add(path);
  }
  if (REQUIRED_FILES.some(path => !seen.has(path))) throw new TypeError('The planner folder must contain config.json, tokenizer files and onnx/model_q4.onnx.');
  return files;
}

export function validatePlanBrief(brief) {
  if (typeof brief !== 'string' || !brief.trim() || brief.length > 500) throw new TypeError('Brief must contain 1–500 characters.');
  return brief.trim();
}
