/** Deterministic motif/color assignment for a finite periodic repeat cell. */

function gcd(a, b) {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Choose a compact cell that contains every motif/color pair equally often. */
export function mixedDimensions(motifCount, colorCount, rowPeriod, stepX, stepY,
  maxDimension, maxPlacements) {
  const pairCount = motifCount * colorCount;
  const maxColumns = Math.min(maxPlacements, Math.floor(maxDimension / stepX));
  const maxRows = Math.min(maxPlacements, Math.floor(maxDimension / stepY));
  const target = Math.max(pairCount, 48);

  function choose(minimumSlots, minimumAxis) {
    let best;
    const minRows = Math.ceil(minimumAxis / rowPeriod) * rowPeriod;
    for (let rows = minRows; rows <= maxRows; rows += rowPeriod) {
      // Both the number of placements and the layout row phase must repeat.
      const quantum = pairCount / gcd(pairCount, rows);
      const least = Math.ceil(Math.max(minimumAxis, minimumSlots / rows) / quantum) * quantum;
      const ideal = Math.round(rows * stepY / stepX / quantum) * quantum;
      const candidates = new Set([least, Math.max(least, ideal)]);
      for (const columns of candidates) {
        const slots = rows * columns;
        if (columns > maxColumns || slots > maxPlacements) continue;
        const aspectPenalty = Math.abs(Math.log((columns * stepX) / (rows * stepY)));
        const sizePenalty = (slots - minimumSlots) / minimumSlots * 0.35;
        const score = aspectPenalty + sizePenalty;
        if (!best || score < best.score || (score === best.score && slots < best.slots)) {
          best = { rows, columns, score, slots };
        }
      }
    }
    return best && { rows: best.rows, columns: best.columns };
  }

  return choose(target, 4) || choose(pairCount, 1);
}

function phase(layout, row) {
  if (layout === "square") return 0;
  if (layout === "diagonal") return (row % 4) / 4;
  return (row % 2) / 2;
}

/** Adjacent cells across either edge are neighbors as well as interior cells. */
function periodicNeighbors(layout, rows, columns) {
  const neighbors = Array.from({ length: rows * columns }, () => new Set());
  const index = (row, column) => ((row + rows) % rows) * columns + ((column + columns) % columns);
  function connect(a, b) {
    if (a === b) return;
    neighbors[a].add(b);
    neighbors[b].add(a);
  }
  for (let row = 0; row < rows; row++) {
    const difference = phase(layout, row) - phase(layout, row + 1);
    for (let column = 0; column < columns; column++) {
      const current = index(row, column);
      connect(current, index(row, column + 1));
      connect(current, index(row + 1, column + Math.floor(difference)));
      connect(current, index(row + 1, column + Math.ceil(difference)));
    }
  }
  return neighbors;
}

const pairForIndex = (index, motifCount, colorCount) => {
  const motif = index % motifCount;
  const color = (Math.floor(index / motifCount) + motif) % colorCount;
  return motif * colorCount + color;
};

function edgeCostFor(motifIds, colors) {
  const motifCount = motifIds.length;
  const colorCount = colors.length;
  return (a, b) => {
    const sameMotif = motifCount > 1 && motifIds[Math.floor(a / colorCount)] === motifIds[Math.floor(b / colorCount)];
    const sameColor = colorCount > 1 && colors[a % colorCount] === colors[b % colorCount];
    return (sameMotif ? 3 : 0) + (sameColor ? 2 : 0);
  };
}

function totalCost(assignment, neighbors, edgeCost) {
  let cost = 0;
  for (let i = 0; i < assignment.length; i++) {
    for (const j of neighbors[i]) if (i < j) cost += edgeCost(assignment[i], assignment[j]);
  }
  return cost;
}

function interleaved(rows, columns, motifCount, colorCount, neighbors, edgeCost) {
  const slots = rows * columns;
  let best;
  let bestCost = Infinity;
  // A small fixed set of phases avoids the fixed column/motif association
  // of row-major placement. The row rotations are bijections of the deck.
  for (let stride = 1; stride <= Math.min(7, columns); stride++) {
    const deck = Array.from({ length: slots }, (_, i) => {
      const row = Math.floor(i / columns);
      const column = i % columns;
      return pairForIndex(row * columns + (column + row * stride) % columns, motifCount, colorCount);
    });
    const cost = totalCost(deck, neighbors, edgeCost);
    if (cost < bestCost) {
      best = deck;
      bestCost = cost;
    }
  }
  return best;
}

function balanced(slots, pairCount, seed, neighbors, edgeCost) {
  // A shuffled joint deck gives exact motif, color and motif-color frequencies.
  const deck = Array.from({ length: slots }, (_, i) => i % pairCount);
  const random = randomStream(seed ^ 0x9e3779b9);
  for (let i = slots - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  // Bounded local swaps lower immediate repetitions without disturbing the
  // exact joint counts. The toroidal adjacency includes the repeat seams.
  for (let attempt = 0; attempt < slots * 8; attempt++) {
    const a = Math.floor(random() * slots);
    const b = Math.floor(random() * slots);
    if (deck[a] === deck[b]) continue;
    let delta = 0;
    for (const n of neighbors[a]) {
      if (n !== b) delta += edgeCost(deck[b], deck[n]) - edgeCost(deck[a], deck[n]);
    }
    for (const n of neighbors[b]) {
      if (n !== a) delta += edgeCost(deck[a], deck[n]) - edgeCost(deck[b], deck[n]);
    }
    if (delta < 0) [deck[a], deck[b]] = [deck[b], deck[a]];
  }
  return deck;
}

export function assignMixedPairs(mode, layout, rows, columns, motifIds, figures, seed) {
  const colors = figures.map(color => color.toUpperCase());
  const motifCount = motifIds.length;
  const colorCount = colors.length;
  const pairCount = motifCount * colorCount;
  const slots = rows * columns;
  const neighbors = periodicNeighbors(layout, rows, columns);
  const edgeCost = edgeCostFor(motifIds, colors);
  const deck = mode === "interleaved"
    ? interleaved(rows, columns, motifCount, colorCount, neighbors, edgeCost)
    : balanced(slots, pairCount, seed, neighbors, edgeCost);
  return deck.map(pair => ({ motifIndex: Math.floor(pair / colorCount), colorIndex: pair % colorCount }));
}
