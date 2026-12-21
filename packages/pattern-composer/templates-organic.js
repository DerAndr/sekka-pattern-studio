/** Periodic role-based and freeform placement strategies for the SVG composer. */

const BASE_DIAMETER = 160 * 0.72;

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function torusDistance(a, b, period) {
  const delta = Math.abs(a - b);
  return Math.min(delta, period - delta);
}

/** A conservative circumscribed circle accounts for the supported aspect ratios,
 * rotation and the independent size jitter which the composer applies later. */
function packing(receipt, cell, { wrap, quantize }) {
  const pattern = receipt.pattern;
  const step = Math.min(cell.stepX, cell.stepY);
  const radiusPerSize = BASE_DIAMETER * pattern.scale / pattern.density * Math.SQRT1_2 *
    (1 + 0.35 * (pattern.scale_jitter ?? 0));
  const slots = [];

  function add(x, y, size, minimumSize, gap, role) {
    x = wrap(x, cell.width);
    y = wrap(y, cell.height);
    let radius = size * radiusPerSize;
    for (const point of slots) {
      const dx = torusDistance(x, point.x, cell.width);
      const dy = torusDistance(y, point.y, cell.height);
      radius = Math.min(radius, Math.hypot(dx, dy) - point.radius - gap);
      if (radius < minimumSize * radiusPerSize) return false;
    }
    if (radius < minimumSize * radiusPerSize) return false;
    slots.push({
      x, y, size: quantize(radius / radiusPerSize), radius, rotation: 0,
      row: Math.min(cell.rows - 1, Math.floor(y / cell.stepY)),
      column: Math.min(cell.columns - 1, Math.floor(x / cell.stepX)), role,
    });
    return true;
  }
  return { slots, radiusPerSize, step, add };
}

/** Role-specific decks give every selected motif a turn and cycle through every
 * color for each motif when the role has enough slots. */
function assignLabels(slots, motifIndices, receipt, random) {
  const mode = receipt.pattern.distribution ?? "balanced";
  const motifs = [...motifIndices];
  const colors = receipt.colors.figures.map((_, i) => i);
  if (mode === "balanced") {
    shuffle(motifs, random);
    shuffle(colors, random);
  }
  const pairs = slots.map((_, index) => {
    const cycle = Math.floor(index / motifs.length);
    const offset = index % motifs.length;
    const motifPosition = mode === "interleaved" ? (offset + cycle) % motifs.length : offset;
    const motifIndex = motifs[motifPosition];
    const colorIndex = colors[(motifPosition + cycle) % colors.length];
    return { motifIndex, colorIndex };
  });
  // Shuffle the balanced deck over actual positions, including repeated primary
  // anchors of one motif. This avoids color lanes in the coarser hero lattice.
  if (mode === "balanced") shuffle(pairs, random);
  return slots.map(({ radius, ...slot }, index) => ({ ...slot, ...pairs[index] }));
}

function heroRowPhase(layout, row) {
  if (layout === "square") return 0;
  if (layout === "diagonal") return (row % 4) / 4;
  return (row % 2) / 2;
}

function heroSparks(receipt, cell, helpers) {
  const { random } = helpers;
  const pattern = receipt.pattern;
  const intensity = pattern.template_intensity ?? 0.5;
  const field = packing(receipt, cell, helpers);
  // Half-frequency primary lattice creates space around the large anchor motifs.
  const rows = Math.max(1, Math.floor(cell.rows / 2));
  const columns = Math.max(1, Math.floor(cell.columns / 2));
  const pitchX = cell.width / columns;
  const pitchY = cell.height / rows;
  const jitter = 0.12 * pattern.placement_jitter;
  const stagger = (row) => heroRowPhase(pattern.layout, row);
  const safeHeroSize = 0.44 * Math.min(pitchX, pitchY) * (1 - 2 * jitter) / field.radiusPerSize;
  const heroSize = Math.min(1.48 + 0.12 * intensity, safeHeroSize);
  const heroGap = field.step * 0.025;

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column + 0.5 + stagger(row) + (2 * random() - 1) * jitter) * pitchX;
      const y = (row + 0.5 + (2 * random() - 1) * jitter) * pitchY;
      field.add(x, y, heroSize, heroSize * 0.99, heroGap, "hero");
    }
  }
  const heroes = field.slots.slice();
  const accents = receipt.motifs.length > 1 ? receipt.motifs.slice(1).map((_, i) => i + 1) : [0];
  const target = Math.min(2048 - heroes.length,
    Math.max(accents.length, Math.round(heroes.length * (1 + 1.8 * intensity))));
  const candidates = [];
  // Midpoints and interstices have an immediate geometric relationship to the
  // hero lattice, while seed-varying occupancy keeps accents out of rigid rows.
  for (const hero of heroes) {
    for (const [dx, dy] of [[0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      const variation = 0.06 + 0.12 * pattern.placement_jitter;
      candidates.push([
        hero.x + (dx + (2 * random() - 1) * variation) * pitchX,
        hero.y + (dy + (2 * random() - 1) * variation) * pitchY,
      ]);
    }
  }
  shuffle(candidates, random);
  const enoughSparks = () => field.slots.length - heroes.length >= target;
  function addSpark(x, y, minimum) {
    const wanted = (0.49 + 0.14 * intensity) * (0.85 + 0.30 * random());
    const size = Math.min(wanted, heroSize * 0.48);
    field.add(x, y, size, Math.min(size, minimum), heroGap, "spark");
  }
  for (const [x, y] of candidates) {
    if (enoughSparks()) break;
    addSpark(x, y, heroSize * 0.22);
  }
  // Larger motif sets can require more distinct accents than the first set of
  // interstices supplies. Bounded fallbacks choose additional clear pockets.
  for (let attempt = 0; attempt < target * 16 && !enoughSparks(); attempt++) {
    addSpark(random() * cell.width, random() * cell.height, heroSize * 0.18);
  }
  return [
    ...assignLabels(heroes, [0], receipt, random),
    ...assignLabels(field.slots.slice(heroes.length), accents, receipt, random),
  ];
}

function flurry(receipt, cell, helpers) {
  const { random } = helpers;
  const pattern = receipt.pattern;
  const intensity = pattern.template_intensity ?? 0.5;
  const field = packing(receipt, cell, helpers);
  const target = Math.min(2048, Math.max(receipt.motifs.length,
    Math.round(cell.columns * cell.rows * (0.50 + 0.54 * intensity))));
  const gap = field.step * (0.11 - 0.075 * pattern.placement_jitter);
  // A soft, periodically wrapped void allows the composition to breathe. Its
  // axis changes with layout, suggesting the direction of drifting snowfall.
  const voidX = random() * cell.width;
  const voidY = random() * cell.height;
  const angle = ({ square: 0, halfdrop: -15, diagonal: 35, hex: -60 }[pattern.layout] ?? 0) * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const voidWidth = field.step * (2.1 - 0.7 * intensity);
  const voidHeight = field.step * (1.35 - 0.45 * intensity);
  const signedDistance = (x, center, period) => ((x - center + 1.5 * period) % period) - period / 2;

  function voidWeight(x, y) {
    const dx = signedDistance(x, voidX, cell.width);
    const dy = signedDistance(y, voidY, cell.height);
    const u = (cos * dx + sin * dy) / voidWidth;
    const v = (-sin * dx + cos * dy) / voidHeight;
    return Math.max(0, 1 - u * u - v * v) * (0.9 - 0.55 * intensity);
  }

  function place(relaxed) {
    const x = random() * cell.width;
    const y = random() * cell.height;
    if (!relaxed && random() < voidWeight(x, y)) return;
    // Three overlapping scale bands emulate primary flakes, regular snow, and
    // tiny drifting crystals, with no row/column center quantization.
    const tier = random();
    const wanted = tier < 0.30 ? 0.35 + 0.35 * random() : tier < 0.78
      ? 0.78 + 0.36 * random() : 1.12 + 0.40 * random();
    const size = Math.min(wanted, 0.58 * field.step / field.radiusPerSize);
    const minimum = Math.min(size, Math.max((relaxed ? 0.07 : 0.15) * field.step / field.radiusPerSize,
      size * (relaxed ? 0.45 : 0.74)));
    field.add(x, y, size, minimum, relaxed ? gap * 0.45 : gap, "flake");
  }

  for (let attempt = 0; attempt < target * 24 && field.slots.length < target; attempt++) place(false);
  for (let attempt = 0; attempt < target * 12 && field.slots.length < receipt.motifs.length; attempt++) place(true);
  return assignLabels(field.slots, receipt.motifs.map((_, i) => i), receipt, random);
}

export function organicSlots(receipt, cell, helpers) {
  if (receipt.pattern.template === "hero_sparks") return heroSparks(receipt, cell, helpers);
  if (receipt.pattern.template === "flurry") return flurry(receipt, cell, helpers);
  throw new TypeError(`Unsupported organic template: ${receipt.pattern.template}`);
}
