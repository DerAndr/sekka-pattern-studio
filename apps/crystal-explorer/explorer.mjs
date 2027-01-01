import { validateIndex } from '../pattern-studio/collection.mjs';

export const INDEX_URL = new URL('../../data/processed/revival_collection/local-bundle/studio-index.json', import.meta.url);
const ATLAS_URL = new URL('./atlas.json', import.meta.url);
const VIEWS = { scan: 'Original scan', ink: 'Historical ink', clean: 'Clean vector', symmetric: 'Ideal symmetry' };
export const motifLabel = id => id.replace('sekka.page-', '').replace('.row-', ' · R').replace('.column-', ' C');
export const motifAlias = id => id.replace('sekka.page-', '').replace('.row-', '-r').replace('.column-', '-c');
export function availableViews(motif, entry) {
  return ['scan', 'ink', 'clean', 'symmetric'].filter(key =>
    key === 'scan' ? !!safeScan(entry?.scan) : key === 'ink' ? !!motif.assets?.svg : !!motif.variants?.[key]?.svg);
}
export function safeScan(path) {
  return typeof path === 'string' && /^scans\/[a-zA-Z0-9._-]+\.webp$/.test(path) && !path.includes('..') ? path : null;
}
export function rotationLines(order) {
  if (![2, 3, 6, 12].includes(order)) return [];
  return Array.from({ length: order }, (_, i) => {
    const angle = (i * 360 / order - 90) * Math.PI / 180;
    return { x: 200 + 176 * Math.cos(angle), y: 200 + 176 * Math.sin(angle) };
  });
}
export function validBounds(bounds) {
  return Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite) &&
    bounds[0] >= 0 && bounds[1] >= 0 && bounds[2] > 0 && bounds[3] > 0 &&
    bounds[0] + bounds[2] <= 1.001 && bounds[1] + bounds[3] <= 1.001;
}
export function artTransform(bounds, width, height) {
  if (!validBounds(bounds) || !width || !height) return '';
  const [x,y,w,h] = bounds;
  const ratio = width / height;
  const fw = Math.min(1, ratio), fh = Math.min(1, 1 / ratio);
  const scale = Math.min(2.5, .78 / Math.max(w * fw, h * fh));
  const dx = (.5 - (.5 + (x + w / 2 - .5) * fw)) * scale * 100;
  const dy = (.5 - (.5 + (y + h / 2 - .5) * fh)) * scale * 100;
  return `translate(${dx}%, ${dy}%) scale(${scale})`;
}
export function sortMotifs(motifs, order, atlas = {}) {
  return [...motifs].sort((a,b) => {
    if (order === 'shape') {
      const ar = atlas[a.id]?.rank, br = atlas[b.id]?.rank;
      const diff = (Number.isFinite(ar) ? ar : Infinity) - (Number.isFinite(br) ? br : Infinity);
      if (diff && !Number.isNaN(diff)) return diff;
    }
    return a.id.localeCompare(b.id, 'en', { numeric: true });
  });
}
export function filterMotifs(motifs, { search = '', group = '', order = '' }, atlas = {}) {
  const query = search.trim().toLowerCase();
  return motifs.filter(m => (!group || m.group === group) &&
    (!order || String(m.variants?.symmetric?.rotation_order ?? '') === order) &&
    (!query || [m.id, motifLabel(m.id), motifAlias(m.id), m.group, m.source?.work, m.source?.provider,
      atlas[m.id]?.page?.number, atlas[m.id]?.page?.frame].join(' ').toLowerCase().includes(query)));
}
function sourceURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch { return null; }
}
export function frameURL(source) {
  const viewer = sourceURL(source?.viewer);
  if (!viewer || !Number.isInteger(source?.frame) || source.frame < 1) return null;
  if (viewer.hostname === 'dl.ndl.go.jp' && /^\/pid\/\d+\/?$/.test(viewer.pathname)) {
    viewer.pathname = viewer.pathname.replace(/\/?$/, '/1/' + source.frame);
  }
  return viewer.href;
}
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function artURL(motif, entry, view) {
  if (view === 'scan') return new URL(safeScan(entry.scan), ATLAS_URL).href;
  const path = view === 'ink' ? motif.assets.svg.path : motif.variants[view].svg.path;
  return new URL(path, INDEX_URL).href;
}
async function start() {
  const $ = id => document.getElementById(id);
  const response = await fetch(INDEX_URL);
  if (!response.ok) throw new Error('Collection index unavailable.');
  const index = validateIndex(await response.json(), INDEX_URL);
  let atlas = {};
  try {
    const res = await fetch(ATLAS_URL);
    if (res.ok) atlas = await res.json() || {};
  } catch { /* The collection remains usable without the atlas. */ }
  const byId = new Map(index.motifs.map(m => [m.id, m]));
  let current = null;
  let left = 'scan', right = 'ink';
  const groupName = group => group === 'primary' ? 'Sekka Zusetsu' : 'Hokuetsu Seppu';
  $('total').textContent = index.motifs.length;
  const orders = [...new Set(index.motifs.map(m => m.variants?.symmetric?.rotation_order).filter(Boolean))].sort((a,b) => a-b);
  for (const order of orders) {
    const option = element('option', String(order));
    option.value = order;
    $('order-filter').append(option);
  }
  function card(m) {
    const button = element('button', undefined, 'motif-card');
    button.type = 'button';
    button.dataset.id = m.id;
    button.setAttribute('aria-label', 'Study crystal ' + motifLabel(m.id));
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = new URL(m.assets.thumb.path, INDEX_URL).href;
    const caption = element('span', motifLabel(m.id));
    button.append(image, caption);
    button.addEventListener('click', () => select(m.id, true, true));
    return button;
  }
  function gallery() {
    const list = sortMotifs(filterMotifs(index.motifs, {
      search: $('search').value, group: $('group-filter').value, order: $('order-filter').value
    }, atlas), $('sort').value, atlas);
    const fragment = document.createDocumentFragment();
    list.forEach(m => fragment.append(card(m)));
    $('gallery').replaceChildren(fragment);
    $('result-count').textContent = list.length + ' of ' + index.motifs.length + ' motifs';
    $('empty').hidden = !!list.length;
    markSelected();
  }
  function markSelected() {
    document.querySelectorAll('.motif-card').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.id === current?.id));
    });
  }
  function renderArt() {
    const entry = atlas[current.id];
    const studio = new URL('../pattern-studio/', location.href);
    studio.searchParams.set('motif', current.id);
    const studioStyle = view => view === 'ink' ? 'historical' : view === 'scan' ? null : view;
    studio.searchParams.set('style', studioStyle(right) || studioStyle(left) || 'historical');
    $('studio-deep').href = studio.href;
    $('left-art').src = artURL(current, entry, left);
    $('right-art').src = artURL(current, entry, right);
    $('left-art').alt = VIEWS[left] + ' of ' + motifLabel(current.id);
    $('right-art').alt = VIEWS[right] + ' of ' + motifLabel(current.id);
    for (const [side, view] of [['left', left], ['right', right]]) {
      const img = $(side + '-art');
      const align = () => {
        img.style.transform = artTransform(entry?.bounds?.[view], img.naturalWidth, img.naturalHeight);
      };
      img.onload = align;
      align();
    }
    $('stage').style.setProperty('--wipe', $('wipe').value + '%');
    const order = current.variants?.symmetric?.rotation_order;
    const lines = rotationLines(order);
    $('guides').replaceChildren();
    for (const point of lines) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      for (const [k,v] of Object.entries({ x1: 200, y1: 200, x2: point.x, y2: point.y })) line.setAttribute(k, v);
      $('guides').append(line);
    }
    $('guides').toggleAttribute('hidden', !$('guide-toggle').checked || !lines.length);
    $('guide-toggle').disabled = !lines.length;
  }
  function select(id, push = false, scroll = false) {
    const m = byId.get(id);
    if (!m) return;
    current = m;
    const entry = atlas[id];
    const views = availableViews(m, entry);
    if (!views.includes(left)) left = views[0];
    if (!views.includes(right)) right = views.find(v => v !== left) || left;
    for (const [key, value] of [['left', left], ['right', right]]) {
      const select = $(key + '-select');
      select.replaceChildren(...views.map(view => {
        const option = element('option', VIEWS[view]);
        option.value = view;
        return option;
      }));
      select.value = value;
    }
    const label = motifLabel(id);
    $('study-title').textContent = 'Crystal ' + label;
    $('motif-id').textContent = id;
    $('plate-number').textContent = 'No. ' + label;
    $('order').textContent = m.variants?.symmetric?.rotation_order ? m.variants.symmetric.rotation_order + '-fold' : 'Not recorded';
    $('group').textContent = groupName(m.group);
    $('source-work').textContent = m.source.work;
    $('frame-number').textContent = m.source.frame ? 'Archival frame ' + m.source.frame : '';
    $('source-credit').textContent = m.source.credit + ' · Processed motif assets by Andrey Holz.';
    $('rights').textContent = 'Rights statement · ' + (m.source.rights || 'See catalogue record');
    const page = entry?.page;
    const pageImage = typeof page?.image === 'string' && /^pages\/[a-zA-Z0-9._-]+\.webp$/.test(page.image) && !page.image.includes('..');
    const showPage = !!pageImage && validBounds(page?.rect);
    $('locate').hidden = !showPage;
    if (showPage) {
      $('page-image').src = new URL(page.image, ATLAS_URL).href;
      $('page-image').alt = 'Archival page ' + page.number;
      const [x,y,w,h] = page.rect;
      Object.assign($('page-outline').style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' });
    }
    $('source-link').href = sourceURL(m.source.record)?.href || '#';
    const frame = frameURL(m.source);
    $('frame-link').hidden = !frame || frame === $('source-link').href;
    if (frame) {
      $('frame-link').href = frame;
      $('frame-link').textContent = 'View archival frame ' + m.source.frame + ' ↗';
    }
    const related = Array.isArray(entry?.similar) ? [...new Set(entry.similar)].filter(x => x !== id && byId.has(x)).slice(0, 6) : [];
    $('similar').replaceChildren(...related.map(x => card(byId.get(x))));
    document.querySelector('.similar-section').hidden = !related.length;
    renderArt();
    markSelected();
    if (push) {
      const url = new URL(location.href);
      url.searchParams.set('motif', id);
      url.hash = '';
      history.pushState({}, '', url);
    }
    if (scroll) document.querySelector('.study').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('left-select').addEventListener('change', e => { left = e.target.value; renderArt(); });
  $('right-select').addEventListener('change', e => { right = e.target.value; renderArt(); });
  $('wipe').addEventListener('input', () => $('stage').style.setProperty('--wipe', $('wipe').value + '%'));
  $('guide-toggle').addEventListener('change', renderArt);
  $('search').addEventListener('input', gallery);
  $('group-filter').addEventListener('change', gallery);
  $('order-filter').addEventListener('change', gallery);
  $('sort').addEventListener('change', gallery);
  function showDNA(show, updateHash = false) {
    $('explore').hidden = show;
    $('dna').hidden = !show;
    $('explore-tab').setAttribute('aria-pressed', String(!show));
    $('dna-tab').setAttribute('aria-pressed', String(show));
    if (updateHash) {
      const url = new URL(location.href);
      url.hash = show ? 'dna' : '';
      history.replaceState({}, '', url);
    }
  }
  $('explore-tab').addEventListener('click', () => showDNA(false, true));
  $('dna-tab').addEventListener('click', () => showDNA(true, true));
  document.querySelector('.browse-jump').addEventListener('click', () => showDNA(false, true));
  window.addEventListener('popstate', () => {
    const id = new URL(location.href).searchParams.get('motif');
    select(byId.has(id) ? id : index.motifs[0].id);
    showDNA(location.hash === '#dna');
  });
  const requested = new URL(location.href).searchParams.get('motif');
  gallery();
  select(byId.has(requested) ? requested : index.motifs[0].id);
  $('status').hidden = true;
  $('explore').hidden = false;
  try {
    const { mountDNA } = await import('./dna.mjs?v=library1');
    mountDNA($('dna'), index.motifs, INDEX_URL);
    if (location.hash === '#dna') showDNA(true);
  } catch {
    $('dna-tab').disabled = true;
    $('dna').textContent = 'Crystal DNA is unavailable in this collection.';
  }
}
if (typeof document !== 'undefined') start().catch(error => {
  const status = document.getElementById('status');
  status.textContent = 'The collection could not be loaded. ' + error.message;
});
