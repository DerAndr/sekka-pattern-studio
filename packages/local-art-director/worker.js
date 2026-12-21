// Model loading adapted from Celestial Engine Mk.V, MIT, Copyright (c) 2026 Andrey Holz.
// Upstream: https://github.com/DerAndr/celestial_engine_project/blob/822b6d30131041960db33b1bbe520b03357d4a83/docs/twin/oracle/worker.js
import { localModel, validateSelection, continuationTokens, meanContinuationLogProbability, bestCandidate } from "./selection.js?v=20261221b";

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
let generator = null;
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

async function loadModel(modelId, report) {
  const modelInfo = localModel(modelId);
  report("PROGRESS", { progress: 2, status: "Checking browser acceleration…" });
  let device = await useWebGpu() ? "webgpu" : "wasm";
  let dtype = device === "webgpu" ? "q4f16" : "q4";

  report("PROGRESS", { progress: 5, status: `Loading ${modelInfo.label} (${device}, ${dtype})…` });
  const { pipeline, env } = await import(TRANSFORMERS_CDN);
  env.allowLocalModels = false;
  if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.simd = true;

  const initialize = async () => {
    const files = new Map();
    return pipeline("text-generation", modelInfo.repo, {
      revision: modelInfo.revision,
      device,
      dtype,
      progress_callback: (event) => {
        if (event.status === "progress" && event.file) {
          files.set(event.file, { loaded: event.loaded || 0, total: event.total || 0 });
          let loaded = 0;
          let total = 0;
          for (const file of files.values()) { loaded += file.loaded; total += file.total; }
          const progress = total ? Math.min(99, Math.round(100 * loaded / total)) : 5;
          report("PROGRESS", { progress, status: `Downloading ${modelInfo.label} ${device} files (${(loaded / 1000000).toFixed(1)} MB loaded)…` });
        } else if (event.status === "ready") {
          report("PROGRESS", { progress: 99, status: `Preparing ${device} execution graph…` });
        }
      },
    });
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
  report("PROGRESS", { progress: 100, status: `${modelInfo.label} ready` });
  report("READY", { modelId: modelInfo.id, device, dtype });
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
  if (!Number.isSafeInteger(requestId) || !["INIT", "SELECT"].includes(type)) return;
  const report = (type, payload) => self.postMessage({ type, requestId, ...payload });
  if (busy) {
    report("ERROR", { error: "Local model is busy" });
    return;
  }
  busy = true;
  try {
    if (type === "INIT" && !generator) await loadModel(data.modelId, report);
    else if (type === "SELECT") await selectCandidate(data, report);
    else throw new Error("Local model is already loaded");
  } catch (error) {
    report("ERROR", { error: String(error?.message || "Local worker failed").slice(0, 400) });
  } finally {
    busy = false;
  }
});
