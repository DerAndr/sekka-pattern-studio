// Worker lifecycle adapted from Celestial Engine Mk.V, MIT, Copyright (c) 2026 Andrey Holz.
// Upstream: https://github.com/DerAndr/celestial_engine_project/blob/822b6d30131041960db33b1bbe520b03357d4a83/docs/twin/oracle/llm.js
import { DEFAULT_MODEL_ID, LOCAL_MODELS, MODEL_INFO, localModel, validateSelection } from "./selection.js?v=20261222d";
import { parsePlan, validatePlannerFiles, validatePlanBrief } from "./planner.js?v=20261222d";

export { DEFAULT_MODEL_ID, LOCAL_MODELS, MODEL_INFO };

const SELECTION_TIMEOUT_MS = 60000;

/** Opt-in browser worker client. Candidate receipt validation remains with the caller. */
export class LocalArtDirector {
  #worker = null;
  #pending = null;
  #nextRequestId = 0;
  #model = null;
  #status = "idle";

  constructor({ onStatus = () => {}, onProgress = () => {}, onError = () => {},
    workerFactory = () => new Worker(new URL("./worker.js?v=20261222d", import.meta.url), { type: "module" }) } = {}) {
    this.onStatus = onStatus;
    this.onProgress = onProgress;
    this.onError = onError;
    this.workerFactory = workerFactory;
  }

  get isReady() { return this.#model !== null && this.#worker !== null; }
  get status() { return this.#status; }
  get modelId() { return this.#model?.modelId ?? null; }

  #setStatus(status, reason) {
    this.#status = status;
    this.onStatus(reason ? { status, reason } : { status });
  }

  #ensureWorker() {
    if (this.#worker) return;
    const worker = this.workerFactory();
    this.#worker = worker;
    worker.addEventListener("message", (event) => {
      if (this.#worker === worker) this.#receive(event.data);
    });
    worker.addEventListener("error", (event) => {
      if (this.#worker === worker) this.#fail(event.message || "Local worker failed");
    });
    worker.addEventListener("messageerror", () => {
      if (this.#worker === worker) this.#fail("Invalid local worker message");
    });
  }

  #takePending() {
    const pending = this.#pending;
    this.#pending = null;
    if (pending?.timer) clearTimeout(pending.timer);
    return pending;
  }

  #terminateWorker() {
    const worker = this.#worker;
    this.#worker = null;
    this.#model = null;
    worker?.terminate();
  }

  #fallback(selection, reason) {
    return { id: selection.fallbackId, mode: "rules", reason };
  }

  #fail(message, reason = "worker-error") {
    const pending = this.#takePending();
    this.#terminateWorker();
    if (pending?.kind === "load") pending.reject(new Error(message));
    if (pending?.kind === "select") pending.resolve(this.#fallback(pending.selection, reason));
    if (pending?.kind === "plan") pending.resolve({ plan: null, mode: "rules", reason });
    this.#setStatus("rules", reason);
    this.onError(message);
  }

  #receive(message) {
    const pending = this.#pending;
    if (!pending || message?.requestId !== pending.id) return;
    if (message.type === "PROGRESS" && pending.kind === "load") {
      if (Number.isFinite(message.progress) && typeof message.status === "string") {
        this.onProgress(Math.max(0, Math.min(100, message.progress)), message.status.slice(0, 400));
      }
      return;
    }
    if (message.type === "ERROR") {
      this.#fail(typeof message.error === "string" ? message.error.slice(0, 400) : "Local worker failed");
      return;
    }
    if (message.type === "READY" && pending.kind === "load") {
      const { device, dtype } = message;
      if ((message.modelId ?? DEFAULT_MODEL_ID) !== pending.modelId || !((device === "webgpu" && dtype === "q4f16") || (device === "wasm" && dtype === "q4"))) {
        this.#fail("Unexpected local model configuration");
        return;
      }
      this.#model = { modelId: pending.modelId, device, dtype };
      this.#takePending().resolve({ device, dtype });
      this.#setStatus("ready");
      return;
    }
    if (message.type === "DONE" && pending.kind === "select") {
      const id = typeof message.text === "string" && message.text.length <= 16 ? message.text.trim() : "";
      const valid = pending.selection.candidates.some((candidate) => candidate.id === id);
      this.#takePending();
      const reason = message.reason === "ambiguous" ? "ambiguous" : "invalid-response";
      pending.resolve(valid ? { id, mode: "local-ai" } : this.#fallback(pending.selection, reason));
      this.#setStatus(valid ? "ready" : "rules", valid ? undefined : reason);
    }
    if (message.type === "DONE" && pending.kind === "plan") {
      const plan = parsePlan(message.text);
      this.#takePending();
      pending.resolve(plan ? { plan, mode: "local-ai" } : { plan: null, mode: "rules", reason: "invalid-response" });
      this.#setStatus(plan ? "ready" : "rules", plan ? undefined : "invalid-response");
    }
  }

  #start(kind, selection, modelId, files = null) {
    const id = ++this.#nextRequestId;
    let resolve;
    let reject;
    const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
    const pending = { id, kind, resolve, reject, promise, selection, modelId };
    this.#pending = pending;
    this.#setStatus(kind === "load" ? "loading" : "selecting");
    if (this.#pending !== pending) return promise;
    try {
      this.#ensureWorker();
      this.#worker.postMessage(kind === "load"
        ? { type: "INIT", requestId: id, modelId, ...(files ? { files } : {}) }
        : kind === "plan" ? { type: "PLAN", requestId: id, brief: selection.brief }
          : { type: "SELECT", requestId: id, brief: selection.brief, candidates: selection.candidates });
      if (kind !== "load" && this.#pending === pending) {
        pending.timer = setTimeout(() => {
          if (this.#pending === pending) this.#fail("Local selection timed out", "timeout");
        }, SELECTION_TIMEOUT_MS);
      }
    } catch (error) {
      this.#fail(error?.message || "Local worker unavailable");
    }
    return promise;
  }

  async load(modelId = DEFAULT_MODEL_ID, files = null) {
    const model = localModel(modelId);
    if (model.localFiles) validatePlannerFiles(files);
    if (this.isReady && this.#model.modelId === modelId) {
      const { device, dtype } = this.#model;
      return { device, dtype };
    }
    if (this.#pending?.kind === "load" && this.#pending.modelId === modelId) return this.#pending.promise;
    if (this.#worker || this.#pending) this.#abort("idle");
    return this.#start("load", undefined, modelId, model.localFiles ? files : null);
  }

  async select(options) {
    const selection = validateSelection(options);
    if (this.#pending) return this.#fallback(selection, "busy");
    if (!this.isReady) {
      this.#setStatus("rules", "not-ready");
      return this.#fallback(selection, "not-ready");
    }
    return this.#start("select", selection);
  }

  async plan(brief) {
    const request = { brief: validatePlanBrief(brief) };
    if (this.#pending) return { plan: null, mode: "rules", reason: "busy" };
    if (!this.isReady || !localModel(this.modelId).planner) return { plan: null, mode: "rules", reason: "not-ready" };
    return this.#start("plan", request);
  }

  #abort(status, reason) {
    const pending = this.#takePending();
    this.#terminateWorker();
    pending?.reject(new DOMException("Local operation cancelled", "AbortError"));
    this.#setStatus(status, reason);
  }

  cancel() {
    if (this.#pending) this.#abort("rules", "cancelled");
  }

  unload() {
    this.#abort("idle");
  }
}
