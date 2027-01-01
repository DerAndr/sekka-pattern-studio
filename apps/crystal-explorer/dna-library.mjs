export const STORAGE_KEY = 'sekka.crystalDNA.v1';
export const LIMIT = 4096;
const PAGE = 12;


export function validCode(code, codec) {
  const ids = typeof code === 'string' && code.length <= 120 && codec.decodeDNA(code);
  return !!ids && codec.encodeDNA(ids) === code;
}

export function parseLibrary(raw, codec) {
  if (typeof raw !== 'string' || raw.length > 100000) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? [...new Set(data.filter(code => validCode(code, codec)))].slice(0, LIMIT) : [];
  } catch { return []; }
}

export function createLibrary(codec, getStorage = () => window.localStorage) {
  let codes = [], persistent = true;
  function refresh() {
    try {
      const raw = getStorage().getItem(STORAGE_KEY);
      codes = parseLibrary(raw, codec);
      persistent = true;
    } catch { persistent = false; }
    return [...codes];
  }
  refresh();
  function update(code, add) {
    if (!validCode(code, codec)) return {ok:false, persistent, reason:'Invalid crystal.'};
    if (persistent) refresh();
    if (add && !codes.includes(code) && codes.length >= LIMIT) return {ok:false, persistent, reason:'Collection is full.'};
    codes = add ? [code, ...codes.filter(c => c !== code)] : codes.filter(c => c !== code);
    if (persistent) {
      try { getStorage().setItem(STORAGE_KEY, JSON.stringify(codes)); }
      catch { persistent = false; }
    }
    return {ok:true, persistent};
  }
  return {refresh, update, list:() => [...codes], isPersistent:() => persistent};
}

export function mountLibrary(section, { getChosen, openChosen, credits, available, codec }) {
  const { decodeDNA, encodeDNA, dnaURL, studioURL, composeDNA, donors } = codec;
  const names = new Map(donors.map(d => [d.id, d.name]));
  const library = createLibrary(codec);
  const allowed = code => validCode(code, codec) && decodeDNA(code).every(id => available.includes(id));
  const actions = section.querySelector('.dna-actions');
  const save = document.createElement('button');
  save.type = 'button'; save.className = 'dna-save';
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'dna-library-toggle';
  toggle.setAttribute('aria-controls', 'dna-library-panel');
  actions.append(save, toggle);
  const panel = document.createElement('section');
  panel.className = 'dna-library'; panel.id = 'dna-library-panel'; panel.hidden = true;
  panel.innerHTML = '<div class="dna-library-heading"><h3 tabindex="-1">My crystals</h3><button type="button" class="dna-library-close">Back to picker</button></div><p class="dna-library-note"></p><div class="dna-library-grid"></div><div class="dna-library-pages"></div>';
  section.querySelector('.dna-provenance').before(panel);
  const feedback = document.createElement('div');
  feedback.className = 'dna-library-feedback';
  const status = document.createElement('span');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
  const undo = document.createElement('button');
  undo.type = 'button'; undo.textContent = 'Undo'; undo.hidden = true;
  feedback.append(status, undo);
  actions.after(feedback);
  let page = 0, removed = null, lastCode = encodeDNA(getChosen());
  function closePanel() {
    panel.hidden = true;
    actions.after(feedback);
    render();
    const heading = section.querySelector('.dna-controls h3');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'start'});
  }
  panel.querySelector('.dna-library-close').addEventListener('click', closePanel);
  const list = () => library.list().filter(allowed);
  function message(text) { status.textContent = text; }
  function change(code, add) {
    const result = library.update(code, add);
    if (!result.ok) { message(result.reason); return false; }
    const where = result.persistent ? ' in this browser.' : ' for this session only. Browser storage is unavailable.';
    message((add ? 'Crystal saved' : 'Crystal removed') + where);
    return true;
  }
  function render() {
    const codes = list();
    const current = encodeDNA(getChosen());
    if (current !== lastCode) {
      lastCode = current;
      status.textContent = ''; undo.hidden = true; removed = null;
    }
    panel.querySelector('.dna-library-note').textContent = library.isPersistent()
      ? 'Saved in this browser only. No account or sync.'
      : 'Browser storage is unavailable. Changes last for this session only.';
    const saved = codes.includes(current);
    save.textContent = saved ? 'Unsave crystal' : 'Save crystal';
    save.setAttribute('aria-pressed', String(saved));
    toggle.textContent = 'My crystals (' + codes.length + ')';
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    page = Math.min(page, Math.max(0, Math.ceil(codes.length / PAGE) - 1));
    if (panel.hidden) return;
    const grid = panel.querySelector('.dna-library-grid');
    grid.replaceChildren();
    if (!codes.length) {
      const empty = document.createElement('p'); empty.textContent = 'No saved crystals yet.'; grid.append(empty);
    }
    for (const code of codes.slice(page * PAGE, (page + 1) * PAGE)) {
      const ids = decodeDNA(code);
      const card = document.createElement('article'); card.className = 'dna-library-card';
      const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy';
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(composeDNA(ids, credits));
      const title = document.createElement('h4'); title.textContent = names.get(ids[0]) + ' / ' + names.get(ids[1]) + ' / ' + names.get(ids[2]);
      const links = document.createElement('div'); links.className = 'dna-library-links';
      const reopen = document.createElement('a'); reopen.textContent = 'Open in picker'; reopen.href = dnaURL(location.href, ids);
      reopen.addEventListener('click', e => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); openChosen(ids); closePanel();
      });
      const studio = document.createElement('a'); studio.textContent = 'Open in Studio'; studio.href = studioURL(location.href, ids);
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        if (change(code, false)) { removed = code; undo.hidden = false; panel.querySelector('h3').after(feedback); render(); (panel.hidden ? save : panel.querySelector('h3')).focus(); }
      });
      links.append(reopen, studio, remove); card.append(img, title, links); grid.append(card);
    }
    const pages = panel.querySelector('.dna-library-pages'); pages.replaceChildren();
    if (codes.length > PAGE) {
      for (const [label, delta] of [['Previous',-1],['Next',1]]) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
        button.disabled = page + delta < 0 || (page + delta) * PAGE >= codes.length;
        button.addEventListener('click', () => {
          page += delta; render();
          const heading = panel.querySelector('h3');
          heading.focus({preventScroll:true}); heading.scrollIntoView({block:'start'});
        });
        pages.append(button);
      }
    }
  }
  save.addEventListener('click', () => {
    actions.after(feedback);
    const code = encodeDNA(getChosen());
    const wasSaved = list().includes(code);
    if (change(code, !wasSaved)) { removed = wasSaved ? code : null; undo.hidden = !removed; render(); }
  });
  toggle.addEventListener('click', () => {
    if (!panel.hidden) { closePanel(); return; }
    panel.hidden = false; page = 0; render();
    if (!panel.hidden) {
      panel.querySelector('h3').focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    }
  });
  undo.addEventListener('click', () => {
    if (removed && change(removed, true)) { removed = null; undo.hidden = true; render(); (panel.hidden ? save : panel.querySelector('h3')).focus(); }
  });
  window.addEventListener('storage', e => {
    if (library.isPersistent() && (e.key === STORAGE_KEY || e.key === null)) { library.refresh(); render(); }
  });
  render();
  return {render};
}
