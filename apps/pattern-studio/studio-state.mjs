/** Run editing intents in order, even when one must fetch artwork first. */
export class EditQueue {
  #tail = Promise.resolve();

  run(action) {
    const result = this.#tail.then(action);
    this.#tail = result.catch(() => {});
    return result;
  }
}

/** Batch range input within a frame, retaining one undo transaction per gesture. */
export function rangeTransactions({ enqueue, apply, waitForFrame }) {
  const active = new Map();
  return {
    input(key, value) {
      let transaction = active.get(key);
      if (!transaction) {
        transaction = { key, value, pending: false, undoRecorded: false };
        active.set(key, transaction);
      }
      transaction.value = value;
      if (transaction.pending) return transaction.result;
      transaction.pending = true;
      transaction.result = enqueue(async () => {
        await waitForFrame();
        transaction.pending = false;
        return apply(transaction, transaction.value);
      });
      return transaction.result;
    },
    finish(key) { active.delete(key); },
    finishAll() { active.clear(); },
  };
}

export function readDraft(storage, keys, validate) {
  for (const key of keys) {
    try {
      const saved = storage?.getItem(key);
      if (saved !== null && saved !== undefined) return { receipt: validate(JSON.parse(saved)), key };
    } catch { /* An invalid or inaccessible draft does not block the Studio. */ }
  }
  return null;
}

export function writeDraft(storage, key, receipt) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(receipt));
    return true;
  } catch { return false; }
}

/** A valid explicit design takes priority over a draft; Remix still opens first. */
export function requestedDesign(search, presets, motifs, hasValidRemix = false) {
  if (hasValidRemix) return null;
  const params = new URLSearchParams(search);
  let invalid = null;
  for (const [kind, find] of [['preset', id => presets.find(preset => preset.id === id)], ['motif', id => motifs.get(id)]]) {
    if (!params.has(kind)) continue;
    if (kind === 'motif') {
      const ids = params.getAll(kind);
      if (ids.length > 1) {
        const valid = ids.length <= 32 && new Set(ids).size === ids.length && ids.every(id => motifs.has(id));
        return { kind: 'selection', item: valid ? ids.map(id => motifs.get(id)) : null, style: params.get('style') };
      }
    }
    const id = params.get(kind);
    const item = find(id);
    if (item) return kind === 'motif' && params.has('style') ? { kind, id, item, style: params.get('style') } : { kind, id, item };
    invalid ??= { kind, id, item: null };
  }
  return invalid;
}

/** Consume recognized design requests together so a lower-priority request cannot reapply on reload. */
export function consumeDesignRequest(url) {
  const resolved = new URL(url);
  if (resolved.searchParams.has('motif')) resolved.searchParams.delete('style');
  resolved.searchParams.delete('preset');
  resolved.searchParams.delete('motif');
  return resolved;
}
