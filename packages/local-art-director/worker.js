// Model loading adapted from Celestial Engine Mk.V, MIT, Copyright (c) 2026 Andrey Holz.
// Upstream: https://github.com/DerAndr/celestial_engine_project/blob/822b6d30131041960db33b1bbe520b03357d4a83/docs/twin/oracle/worker.js
import { localModel, validateSelection, continuationTokens, meanContinuationLogProbability, bestCandidate } from "./selection.js?v=20261222d";
import { PLAN_FIELDS, PLAN_SYSTEM, validatePlanBrief, validatePlannerFiles } from "./planner.js?v=20261222d";

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
const STRUCTURED_OUTPUT_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers-structured-output@4.3.2/+esm";
let generator = null;
let loadedModel = null;
let busy = false;

async function useWebGpu() {
  // Celestial's small model takes the WASM path on mobile devices.
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || !navigator.gpu) return false;
  try {
    return Boolean(await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }));
  } catch {
    return false;
  }
}

async function loadModel(modelId, report, localFiles = null) {
  const modelInfo = localModel(modelId);
  report("PROGRESS", { progress: 2, status: "Checking browser acceleration…" });
  // The specialist release contains Q4 WASM weights. It has no Q4F16 graph.
  let device = !modelInfo.planner && !modelInfo.localFiles && await useWebGpu() ? "webgpu" : "wasm";
  let dtype = device === "webgpu" ? "q4f16" : "q4";

  report("PROGRESS", { progress: 5, status: `Loading ${modelInfo.label} (${device}, ${dtype})…` });
  const { pipeline, env, GPT2Tokenizer, AutoModelForCausalLM } = await import(TRANSFORMERS_CDN);
  env.allowLocalModels = false;
  if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.simd = true;
  let plannerFiles;
  if (modelInfo.localFiles) {
    plannerFiles = new Map(validatePlannerFiles(localFiles).map(({ path, file }) => [path, file]));
    const root = new URL("https://sekka-model-files.invalid/");
    const prefix = "/" + modelInfo.repo + "/";
    const fetchDefault = env.fetch;
    env.localModelPath = root.href;
    env.allowLocalModels = true;
    env.allowRemoteModels = false;
    env.useBrowserCache = false;
    env.fetch = async (input, options) => {
      const url = new URL(input, self.location.href);
      if (url.origin !== root.origin) return fetchDefault(input, options);
      const file = url.pathname.startsWith(prefix) ? plannerFiles.get(url.pathname.slice(prefix.length)) : null;
      if (!file) return new Response(null, { status: 404 });
      return new Response(file, { headers: { "Content-Length": String(file.size),
        "Content-Type": url.pathname.endsWith(".json") ? "application/json" : "application/octet-stream" } });
    };
  }

  const initialize = async () => {
    const files = new Map();
    const options = {
      ...(modelInfo.localFiles ? { local_files_only: true } : { revision: modelInfo.revision }),
      device,
      dtype,
      progress_callback: (event) => {
        if (event.status === "progress" && event.file) {
          files.set(event.file, { loaded: event.loaded || 0, total: event.total || 0 });
          let loaded = 0;
          let total = 0;
          for (const file of files.values()) { loaded += file.loaded; total += file.total; }
          const expected = Math.max(total, modelInfo.modelWeightBytes || 0);
          const progress = expected ? Math.min(99, Math.round(100 * loaded / expected)) : 5;
          report("PROGRESS", { progress, status: `${modelInfo.localFiles ? "Reading" : "Downloading"} ${modelInfo.label} ${device} files (${(loaded / 1000000).toFixed(1)} MB loaded)…` });
        } else if (event.status === "ready") {
          report("PROGRESS", { progress: 99, status: `Preparing ${device} execution graph…` });
        }
      },
    };
    if (modelInfo.planner) {
      // The specialized model retains the base GPT2 tokenizer and chat template.
      // Both the hosted release and a local bundle use the same tokenizer files.
      const readTokenizerFile = async name => {
        if (modelInfo.localFiles) return JSON.parse(await plannerFiles.get(name).text());
        const response = await fetch(`https://huggingface.co/${modelInfo.repo}/resolve/${modelInfo.revision}/${name}`);
        if (!response.ok) throw new Error(`Could not load planner ${name} (HTTP ${response.status})`);
        return response.json();
      };
      const [tokenizerConfig, tokenizerJson] = await Promise.all([
        readTokenizerFile("tokenizer_config.json"), readTokenizerFile("tokenizer.json"),
      ]);
      if (!["GPT2Tokenizer", "GPT2TokenizerFast"].includes(tokenizerConfig.tokenizer_class)) throw new Error("The Sekka planner requires its GPT2 tokenizer.");
      const tokenizer = new GPT2Tokenizer(tokenizerJson, tokenizerConfig);
      const model = await AutoModelForCausalLM.from_pretrained(modelInfo.repo, options);
      return { tokenizer, model };
    }
    return pipeline("text-generation", modelInfo.repo, options);
  };

  try {
    generator = await initialize();
  } catch (error) {
    if (device !== "webgpu") throw error;
    device = "wasm";
    dtype = "q4";
    report("PROGRESS", { progress: 5, status: `WebGPU failed. Loading ${modelInfo.label} WASM weights (about ${modelInfo.approxWasmDownloadMb} MB)…` });
    generator = await initialize();
  }
  loadedModel = modelInfo;
  report("PROGRESS", { progress: 100, status: `${modelInfo.label} ready` });
  report("READY", { modelId: modelInfo.id, device, dtype });
}

async function generatePlan(message, report) {
  if (!generator || !loadedModel?.planner) throw new Error("The specialized planner is not loaded");
  const brief = validatePlanBrief(message.brief);
  const { tokenizer, model } = generator;
  const messages = [{ role: "system", content: PLAN_SYSTEM }, { role: "user", content: brief }];
  const prefix = tokenizer.apply_chat_template(messages, { tokenize: false, add_generation_prompt: true });
  const inputs = tokenizer(prefix, { add_special_tokens: false });
  const { StructuredOutputProcessor } = await import(STRUCTURED_OUTPUT_CDN);
  const regex = "\\s*" + Object.values(PLAN_FIELDS).map(values => "(" + values.join("|") + ")").join("\\s+") + "\\s*";
  const processor = new StructuredOutputProcessor(tokenizer, { type: "regex", regex });
  const output = await model.generate({ ...inputs, max_new_tokens: 24, do_sample: false, logits_processor: [processor] });
  const sequences = output.sequences ?? output;
  try {
    const tokens = sequences.tolist()[0].slice(inputs.input_ids.dims[1]).map(Number);
    const text = tokenizer.decode(tokens, { skip_special_tokens: true }).trim();
    report("DONE", { text: text.slice(0, 200) });
  } finally { sequences.dispose?.(); }
}

async function selectCandidate(message, report) {
  if (!generator) throw new Error("Local model is not loaded");
  const { brief, candidates } = validateSelection(message);
  const { tokenizer, model } = generator;
  const scores = [];
  let targetTokens;
  for (const candidate of candidates) {
    const messages = [
      { role: "system", content: "You write concise creative briefs for textile designs. Describe the requested visual style, colors, arrangement, size, spacing and variation." },
      { role: "user", content: "Write a request that could produce this design.\nDesign: " + candidate.summary },
    ];
    const prefix = tokenizer.apply_chat_template(messages, { tokenize: false, add_generation_prompt: true }) + "Brief:";
    const { text, full, prefixLength } = continuationTokens(tokenizer, prefix, brief);
    const target = full.slice(prefixLength);
    if (targetTokens && (target.length !== targetTokens.length || target.some((token, i) => token !== targetTokens[i]))) {
      report("DONE", { text: "", reason: "ambiguous" });
      return;
    }
    targetTokens = target;
    const inputs = tokenizer(text, { add_special_tokens: false });
    const { logits } = await model(inputs);
    try { scores.push(meanContinuationLogProbability(logits, prefixLength, full)); }
    finally { logits.dispose?.(); }
  }
  // The margin is in mean log-probability units per brief token. Similar candidates can remain tied.
  const best = bestCandidate(scores, 0.25);
  report("DONE", best < 0 ? { text: "", reason: "ambiguous" } : { text: candidates[best].id });
}

self.addEventListener("message", async ({ data }) => {
  const { type, requestId } = data || {};
  if (!Number.isSafeInteger(requestId) || !["INIT", "SELECT", "PLAN"].includes(type)) return;
  const report = (type, payload) => self.postMessage({ type, requestId, ...payload });
  if (busy) {
    report("ERROR", { error: "Local model is busy" });
    return;
  }
  busy = true;
  try {
    if (type === "INIT" && !generator) await loadModel(data.modelId, report, data.files);
    else if (type === "SELECT") await selectCandidate(data, report);
    else if (type === "PLAN") await generatePlan(data, report);
    else throw new Error("Local model is already loaded");
  } catch (error) {
    report("ERROR", { error: String(error?.message || "Local worker failed").slice(0, 400) });
  } finally {
    busy = false;
  }
});
