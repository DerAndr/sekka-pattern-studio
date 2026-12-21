export const DEFAULT_MODEL_ID = "light";

export const LOCAL_MODELS = Object.freeze({
  planner: Object.freeze({
    id: "planner",
    label: "Sekka Planner 135M",
    repo: "AndrHolz/sekka-planner-135m-onnx",
    revision: "df0e9813839c2185d96453d8e33cf61e0149e2a7",
    planner: true,
    modelWeightBytes: 175739793,
    license: "Apache-2.0",
    description: "Specialist model trained to compose new patterns from a brief.",
    downloadNotice: "179 MB from Hugging Face on first enable, plus runtime files; runs locally and can be reused from the browser cache.",
  }),
  light: Object.freeze({
    id: "light",
    label: "SmolLM2-135M-Instruct",
    repo: "HuggingFaceTB/SmolLM2-135M-Instruct",
    revision: "12fd25f77366fa6b3b4b768ec3050bf629380bac",
    license: "Apache-2.0",
    description: "Smallest model, lower memory use.",
    approxWebgpuDownloadMb: 120,
    approxWasmDownloadMb: 182,
    downloadNotice: "First use downloads about 120 MB (WebGPU) or 182 MB (WASM) of model weights, plus runtime files. A WebGPU fallback can download both.",
  }),
  recommended: Object.freeze({
    id: "recommended",
    label: "SmolLM2-360M-Instruct",
    repo: "HuggingFaceTB/SmolLM2-360M-Instruct",
    revision: "a10cc1512eabd3dde888204e902eca88bddb4951",
    license: "Apache-2.0",
    description: "More capable instruction-following model, larger download.",
    approxWebgpuDownloadMb: 273,
    approxWasmDownloadMb: 388,
    downloadNotice: "First use downloads about 273 MB (WebGPU) or 388 MB (WASM) of model weights, plus runtime files. A WebGPU fallback can download both.",
  }),
  "planner-local": Object.freeze({
    id: "planner-local",
    label: "Sekka Planner 135M · local folder",
    repo: "sekka-planner",
    planner: true,
    localFiles: true,
    license: "Apache-2.0 base model",
    description: "Optional specialized pattern planner.",
    downloadNotice: "Choose an exported Q4 ONNX model folder. Model weights stay on this device.",
  }),
});

// The original public export and load() default remain the lightweight model.
export const MODEL_INFO = LOCAL_MODELS[DEFAULT_MODEL_ID];

export function localModel(modelId = DEFAULT_MODEL_ID) {
  if (typeof modelId !== "string" || !Object.hasOwn(LOCAL_MODELS, modelId)) {
    throw new TypeError("Unknown local model option");
  }
  return LOCAL_MODELS[modelId];
}

/** Limit model context and keep all possible results within prevalidated candidates. */
export function validateSelection({ brief, candidates, fallbackId } = {}) {
  if (typeof brief !== "string" || !brief.trim() || brief.length > 500) {
    throw new TypeError("Brief must contain 1–500 characters");
  }
  if (!Array.isArray(candidates) || candidates.length < 2 || candidates.length > 6) {
    throw new TypeError("Local selection requires 2–6 candidates");
  }
  const ids = new Set();
  const records = Array.from(candidates, (candidate) => {
    if (!candidate || typeof candidate.id !== "string" || !/^[A-F]$/.test(candidate.id) || candidate.id.length !== 1 || ids.has(candidate.id)) {
      throw new TypeError("Each candidate requires a unique ID from A–F");
    }
    if (typeof candidate.summary !== "string" || !candidate.summary.trim() || candidate.summary.length > 200) {
      throw new TypeError("Each candidate requires a 1–200 character summary");
    }
    ids.add(candidate.id);
    return { id: candidate.id, summary: candidate.summary.trim() };
  });
  const rulesId = fallbackId ?? records[0].id;
  if (!ids.has(rulesId)) throw new TypeError("Rules fallback must identify a supplied candidate");
  return { brief: brief.trim(), candidates: records, fallbackId: rulesId };
}

/** Verify each label extends the exact prompt by one distinct token. */
export function candidateTokens(tokenizer, prompt, candidates) {
  const options = { add_special_tokens: false };
  const prefix = tokenizer.encode(prompt, options);
  const tokens = candidates.map(({ id }) => {
    const encoded = tokenizer.encode(prompt + " " + id, options);
    if (encoded.length !== prefix.length + 1 || prefix.some((token, i) => encoded[i] !== token)) {
      throw new Error("Candidate ID is not a single continuation token");
    }
    return encoded.at(-1);
  });
  if (new Set(tokens).size !== tokens.length) throw new Error("Candidate tokens must be distinct");
  return tokens;
}

/** Return -1 when the top two scores are too close for a useful preference. */
export function bestCandidate(scores, minimumMargin = 0.1) {
  if (scores.length < 2 || !scores.every(Number.isFinite)) throw new Error("Invalid candidate scores");
  const ranked = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
  // A conservative heuristic in logit units, not a calibrated probability.
  if (ranked[0].score - ranked[1].score < minimumMargin) return -1;
  return ranked[0].index;
}

/** Prepare a known continuation, checking that the token boundary is unambiguous. */
export function continuationTokens(tokenizer, prefix, brief) {
  const options = { add_special_tokens: false };
  const text = prefix + " " + brief;
  const context = tokenizer.encode(prefix, options);
  const full = tokenizer.encode(text, options);
  if (!context.length || full.length <= context.length || context.some((token, i) => token !== full[i])) {
    throw new Error("Brief is not an exact token continuation");
  }
  return { text, full, prefixLength: context.length };
}

/** Mean causal log probability of a known brief, normalized over the vocabulary. */
export function meanContinuationLogProbability(logits, prefixLength, fullTokens) {
  const [batch, rows, vocabulary] = logits.dims;
  if (logits.dims.length !== 3 || batch !== 1 || rows < fullTokens.length - 1 ||
      !Number.isSafeInteger(prefixLength) || prefixLength < 1 || prefixLength >= fullTokens.length ||
      !Number.isSafeInteger(vocabulary) || vocabulary < 1 || logits.data.length !== rows * vocabulary) {
    throw new Error("Invalid causal logits or continuation");
  }
  let total = 0;
  for (let i = prefixLength; i < fullTokens.length; i++) {
    const offset = (i - 1) * vocabulary;
    const token = Number(fullTokens[i]);
    if (!Number.isSafeInteger(token) || token < 0 || token >= vocabulary) throw new Error("Invalid token");
    let peak = -Infinity;
    for (let j = 0; j < vocabulary; j++) peak = Math.max(peak, logits.data[offset + j]);
    if (!Number.isFinite(peak)) throw new Error("Invalid logits");
    let sum = 0;
    for (let j = 0; j < vocabulary; j++) sum += Math.exp(logits.data[offset + j] - peak);
    const score = logits.data[offset + token] - peak - Math.log(sum);
    if (!Number.isFinite(score)) throw new Error("Invalid continuation score");
    total += score;
  }
  return total / (fullTokens.length - prefixLength);
}
