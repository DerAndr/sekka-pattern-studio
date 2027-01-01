import { mountLibrary } from './dna-library.mjs';
import { donorGeometry } from './dna-data.mjs';
import { extraDonors } from './dna-parts.mjs';

const originalNames = ['Crowned hexagons', 'Berry sprays', 'Three-point crowns', 'Scalloped eyes'];
const originalIds = Object.keys(donorGeometry);
const roles = ['Center', 'Branches', 'Tips'];
const originalKeys = ['hex', 'berry', 'crown', 'eye'];
export const donors = [
  ...originalIds.map((id,i) => ({id, key:originalKeys[i], name:originalNames[i], method:donorGeometry[id].method})),
  ...extraDonors
];
export const donorIds = donors.map(d => d.id);
const donorById = new Map(donors.map(d => [d.id,d]));
const donorByKey = new Map(donors.map(d => [d.key,d.id]));

export function encodeDNA(ids) {
  if (!Array.isArray(ids) || ids.length !== 3 || ids.some(id => !donorById.has(id))) throw new Error('Choose three available donors.');
  return ids.map(id => donorById.get(id).key).join('-');
}

export function decodeDNA(code) {
  if (typeof code !== 'string') return null;
  const keys = code.split('-');
  if (keys.length !== 3 || keys.some(key => !donorByKey.has(key))) return null;
  return keys.map(key => donorByKey.get(key));
}

export function dnaURL(href, ids) {
  const url = new URL(href);
  url.searchParams.set('parts', encodeDNA(ids));
  url.hash = 'dna';
  return url.href;
}

export function readParts(href, available = donorIds) {
  const parts = new URL(href).searchParams.getAll('parts');
  const selected = parts.length === 1 ? decodeDNA(parts[0]) : null;
  if (selected && selected.every(id => available.includes(id))) return selected;
  return roles.map((_, i) => available[i % available.length]);
}

export function studioURL(href, ids) {
  const url = new URL('../pattern-studio/', href);
  url.searchParams.set('dna', encodeDNA(ids));
  return url.href;
}
const colors = ['#205c58', '#297571', '#387f78'];
const escapeXML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const six = piece => Array.from({length:6}, (_,i) => `<g transform="rotate(${i*60})">${piece}</g>`).join('');
const outline = d => `<path d="${d}" fill-rule="evenodd"/>`;
const paths = (donor, indexes) => indexes.map(i => outline(donorGeometry[donorIds[donor]].paths[i])).join('');
const transform = (value, content) => `<g transform="${value}">${content}</g>`;
// Source paths are in the donor's upward-facing sector. Adapt their scale
// and position to meet at the medallion and terminal junctions.
const centers = [
  transform('scale(.45)', paths(0,[0,1,2])),
  six(transform('scale(.43)', paths(1,[12,13,14]))) + six(outline('M-1 -12 L-1 -34 L1 -34 L1 -12 Z')),
  six(outline('M-10 -40 L0 -19 L10 -40 L8 -41 L0 -24 L-8 -41 Z M-1 -20 L-1 -15 L1 -15 L1 -20 Z')),
  six(outline('M-10 -32 C-15 -29 -14 -24 -10 -22 C-12 -17 -7 -12 0 -12 C7 -12 12 -17 10 -22 C14 -24 15 -29 10 -32 L8 -30 C12 -27 11 -25 7 -23 C9 -19 5 -15 0 -15 C-5 -15 -9 -19 -7 -23 C-11 -25 -12 -27 -8 -30 Z M-1 -31 L-1 -35 L1 -35 L1 -31 Z'))
];
const branches = [
  six(transform('translate(0 113.4) scale(.72 2.05)', paths(0,[3,4]))) + six(outline('M-12 -111 L0 -106 L12 -111 L12 -108 L0 -103 L-12 -108 Z')),
  six(transform('translate(0 -30) scale(.72 .82)', paths(1,[0,13]))),
  six(outline('M-1 -30 L-1 -48 L-9 -60 L1 -74 L-7 -86 L-1 -99 L-1 -108 L2 -108 L2 -98 L-4 -86 L5 -74 L-5 -60 L2 -49 L2 -30 Z')),
  six(outline('M-2 -28 C-8 -38 4 -44 -2 -54 C-8 -64 4 -70 -2 -80 C-8 -90 4 -97 -2 -112 L1 -112 C7 -97 -5 -90 1 -80 C7 -70 -5 -64 1 -54 C7 -44 -5 -38 1 -28 Z'))
];
const tips = [
  six(transform('translate(0 78.2) scale(.8 1.74)', paths(0,[5]))),
  six(transform('translate(0 -25) scale(.9)', paths(1,[1,2,3,4,5,6,7,8,9,10,11]))),
  six(outline('M0 -103 L-16 -110 L-27 -152 L-11 -141 L0 -157 L11 -141 L27 -152 L16 -110 Z M0 -107 L-13 -113 L-22 -146 L-10 -136 L0 -151 L10 -136 L22 -146 L13 -113 Z')),
  six(outline('M0 -105 C-5 -109 -8 -107 -10 -113 C-19 -113 -22 -121 -18 -127 C-22 -135 -15 -143 -8 -142 C-4 -151 5 -151 9 -142 C18 -143 22 -135 18 -128 C22 -120 18 -112 10 -112 C7 -107 4 -109 0 -105 Z M0 -110 C-5 -114 -8 -111 -10 -117 C-17 -117 -18 -122 -15 -127 C-19 -133 -13 -140 -7 -138 C-3 -146 4 -146 8 -138 C15 -139 18 -134 15 -128 C18 -122 16 -116 9 -116 C7 -111 3 -114 0 -110 Z') + transform('translate(0 -7)', paths(3,[1,2])))
];

function donorPiece(role, id) {
  const index = donorIds.indexOf(id);
  if (index >= originalIds.length) return donorById.get(id)[['center','branches','tips'][role]];
  const piece = [centers, branches, tips][role][index];
  const tipJunction = role === 2 && id !== donorIds[2]
    ? six(outline('M-1 -103 L-1 -114 L1 -114 L1 -103 Z')) : '';
  return piece + tipJunction;
}

export function composeDNA(ids, credits = {}) {
  if (!Array.isArray(ids) || ids.length !== 3 || ids.some(id => !donorById.has(id))) throw new Error('Choose three available donors.');
  const layers = ids.map((id,i) => {
    let piece = donorPiece(i, id);
    // The hex branch has two parallel stalks. Join them to the new center's spoke.
    if (i === 1 && id === donorIds[0] && donorIds.indexOf(ids[0]) >= originalIds.length) {
      piece += six(outline('M-9 -26 L-1 -31 L1 -31 L9 -26 L8 -24 L0 -28 L-8 -24 Z'));
    }
    return `<g data-piece="${roles[i].toLowerCase()}" data-donor="${id}" fill="${colors[i]}">${piece}</g>`;
  }).join('');
  const metadata = roles.map((role,i) => `${role}: ${ids[i]} — ${credits[ids[i]] || donorById.get(ids[i]).method}`).join(' | ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="-180 -180 360 360"><title>Crystal DNA — modern composition</title><metadata>${escapeXML(metadata)}. Adapted sixfold pieces; modern composition.</metadata>${layers}</svg>`;
}

export function mountDNA(section, motifs, indexURL) {
  if (!section) return;
  const byId = new Map(motifs.map(m => [m.id,m]));
  const available = donorIds.filter(id => byId.get(id)?.variants?.symmetric?.rotation_order === 6);
  if (!available.length) { section.textContent = 'No sixfold donors are available in this collection.'; return; }
  let chosen = readParts(location.href, available);
  const parts = new URL(location.href).searchParams.getAll('parts');
  const invalidParts = parts.length > 0 && (parts.length !== 1 ||
    !decodeDNA(parts[0])?.every(id => available.includes(id)));
  if (invalidParts) {
    const url = new URL(location.href);
    url.searchParams.set('parts', encodeDNA(chosen));
    history.replaceState(history.state, '', url.href);
  }
  let libraryUI;
  let active = 0;
  const credits = Object.fromEntries(available.map(id => [id,byId.get(id).source.credit]));
  const asset = id => new URL(byId.get(id).variants.symmetric.thumb.path,indexURL || document.baseURI).href;
  const label = id => donorById.get(id).name;
  section.classList.add('dna-studio');
  section.innerHTML = `<header class="dna-heading"><p class="dna-kicker">Creative laboratory · 01</p><h2>Crystal DNA</h2><p>Compose a new sixfold crystal from the centers, branches and tips of historical motifs. Each piece is an adaptation of the selected redraw.</p></header>
  <div class="dna-layout"><div class="dna-stage"><div class="dna-art"></div><div class="dna-caption"><span>Modern composition</span><span>Sixfold symmetry</span></div></div>
  <div class="dna-controls"><p class="dna-kicker">Composition</p><h3>Choose the pieces</h3><div class="dna-actions"><a class="dna-studio-link">Open in Studio ↗</a><button type="button" class="dna-remix">Surprise me</button><button type="button" class="dna-download">Download SVG</button></div><div class="dna-roles" role="group" aria-label="Piece to edit"></div><p class="dna-help"></p><div class="dna-donors" role="group" aria-label="Available donors"></div><p class="dna-status" role="status" aria-live="polite"></p></div></div>
  <div class="dna-provenance"><p class="dna-kicker">Collection records</p><h3>Source credits</h3><div class="dna-records"></div></div>`;
  const q = s => section.querySelector(s);
  const share = document.createElement('button');
  share.type = 'button';
  share.textContent = 'Copy link';
  q('.dna-actions').append(share);
  function remember() {
    history.replaceState(history.state, '', dnaURL(location.href, chosen));
    render();
  }
  window.addEventListener('popstate', () => {
    chosen = readParts(location.href, available);
    render();
  });
  function render() {
    libraryUI?.render();
    q('.dna-art').innerHTML = composeDNA(chosen,credits);
    q('.dna-roles').innerHTML = roles.map((role,i) => `<button type="button" data-role="${i}" aria-pressed="${i===active}"><span class="dna-role-number">0${i+1}</span><strong>${role}</strong><small>${escapeXML(label(chosen[i]))}</small></button>`).join('');
    q('.dna-help').textContent = `Select a donor for the ${roles[active].toLowerCase()}.`;
    q('.dna-donors').innerHTML = available.map(id => `<button type="button" class="dna-donor" data-id="${id}" aria-pressed="${chosen[active]===id}" title="${escapeXML(label(id))}"><img src="${escapeXML(asset(id))}" alt="" loading="lazy"><span>${escapeXML(label(id))}</span></button>`).join('');
    q('.dna-studio-link').href = studioURL(location.href, chosen);
    q('.dna-records').innerHTML = chosen.map((id,i) => `<article><p class="dna-kicker">${roles[i]}</p><a href="./?motif=${encodeURIComponent(id)}">${label(id)}</a><small>${id}</small><p>${escapeXML(credits[id])}</p></article>`).join('');
  }
  section.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || !section.contains(button)) return;
    if (button.dataset.role !== undefined) {
      active = Number(button.dataset.role); render();
      q(`[data-role="${active}"]`).focus();
    } else if (button.dataset.id) {
      chosen[active] = button.dataset.id; remember();
      q(`[data-id="${chosen[active]}"]`).focus();
      q('.dna-status').textContent = `${roles[active]} updated.`;
    } else if (button.classList.contains('dna-remix')) {
      const previous = chosen.join();
      do { chosen = roles.map(() => available[Math.floor(Math.random()*available.length)]); } while (available.length > 1 && chosen.join() === previous);
      remember(); q('.dna-status').textContent = 'New composition created.';
    } else if (button === share) {
      remember();
      const status = q('.dna-status');
      try {
        await navigator.clipboard.writeText(location.href);
        status.textContent = 'Crystal link copied.';
      } catch {
        status.textContent = 'Copy the link from your address bar.';
      }
    } else if (button.classList.contains('dna-download')) {
      const url = URL.createObjectURL(new Blob([composeDNA(chosen,credits)],{type:'image/svg+xml'}));
      const link = document.createElement('a'); link.href=url; link.download='crystal-dna.svg'; link.click();
      setTimeout(() => URL.revokeObjectURL(url),1000);
      q('.dna-status').textContent = 'SVG prepared for download.';
    }
  });
  libraryUI = mountLibrary(section, { getChosen: () => chosen, openChosen: ids => {
    chosen = [...ids];
    history.pushState(history.state, '', dnaURL(location.href, chosen));
    render();
    q('.dna-status').textContent = 'Saved composition opened. Source credits are below.';
  }, credits, available, codec: { decodeDNA, encodeDNA, dnaURL, studioURL, composeDNA, donors } });
  render();
  if (invalidParts) q('.dna-status').textContent = 'Invalid Crystal DNA link. Showing the default pieces.';
}
