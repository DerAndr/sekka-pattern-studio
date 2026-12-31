import { MORPHOLOGY_FACETS, motifFacets, motifMatchesSearch } from '../pattern-studio/motif-morphology.mjs';

export function spotlightStyle(motif, preferred) {
  const styles = ['historical', 'clean', 'geometry', 'symmetric'];
  return styles.slice(0, styles.indexOf(preferred) + 1).reverse()
    .find(style => motif?.variants?.[style]) ?? 'historical';
}

export function crystalCode(id) {
  return id.replace('sekka.page-', '').replace('.row-', '-r').replace('.column-', '-c');
}

export function matchesCrystal(motif, title, query) {
  const text = query.trim().toLowerCase();
  return crystalCode(motif.id).includes(text) || title.toLowerCase().includes(text) || motifMatchesSearch(motif, text);
}

// Editorial cards describe the historical artwork. Other motifs use the
// catalogue's descriptive tags, without inferring an individual interpretation.
export function spotlightCard(motif, cards = {}) {
  const facets = motifFacets(motif.id)
    .map(id => MORPHOLOGY_FACETS.find(facet => facet.id === id)).filter(Boolean);
  const card = Object.hasOwn(cards, motif.id) ? cards[motif.id] : null;
  const shape = facets[0]?.label.split(' / ')[0] || 'Snow crystal';
  return {
    title: card?.title || shape + (facets.length ? ' crystal' : ''),
    geometry: card?.geometry || (facets.length
      ? 'Catalogue shape tags include ' + facets.map(facet => facet.label).join(', ') + '.'
      : 'Historical snow crystal drawing.'),
    impression: card?.impression || null,
    suggestion: card?.suggestion || 'Try a spacious repeat on paper to give the outline room to stand out.',
    facet: facets[0],
  };
}

export function spotlightOrder(motifs, cards = {}) {
  const byId = new Map(motifs.map(motif => [motif.id, motif]));
  const curated = Object.keys(cards).filter(id => byId.has(id));
  return curated.length ? curated : motifs.map(motif => motif.id);
}

export function spotlightStep(order, current, direction) {
  if (!order.length) return null;
  const index = order.indexOf(current);
  if (index < 0) return direction < 0 ? order.at(-1) : order[0];
  return order[(index + direction + order.length) % order.length];
}

export function spotlightPicks(saved, motifs) {
  const ids = Array.isArray(saved?.ids) ? saved.ids : [];
  const picks = [...new Set(ids.filter(id => motifs.has(id)))];
  return { ids: picks, active: saved?.active === true && picks.length > 0 };
}

export function spotlightCycle(order, motifs, style, picks) {
  // Each pick uses the same edition fallback as its gallery preview.
  if (picks?.active && picks.ids.length) return picks.ids;
  // The single geometric study keeps its editorial tour.
  if (style === 'geometry') return order;
  return [...new Set([...order, ...motifs.keys()])].filter(id =>
    style === 'historical' ? motifs.has(id) : motifs.get(id)?.variants?.[style]);
}

export function spotlightSeconds(value, deepLink) {
  const seconds = value == null ? NaN : Number(value);
  return [0, 20, 40, 60, 120].includes(seconds) ? seconds : deepLink ? 0 : 40;
}

export function spotlightUrl(base, id, style = 'historical') {
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  if (id) url.searchParams.set('motif', id);
  if (id && ['historical', 'clean', 'geometry', 'symmetric'].includes(style)) url.searchParams.set('style', style);
  return url;
}
