/** Small, periodic motif groups. The core applies the ordinary scale/rotation controls. */
const TAU = Math.PI * 2;
const toRadians = degrees => degrees * Math.PI / 180;

// A fresh permutation per cycle preserves coverage even when the tile has fewer
// slots than motif/color combinations. Adjacent cycle edges avoid repeated labels.
function labels(count, capacity, distribution, random) {
  const result = [];
  for (let start = 0; start < capacity; start += count) {
    const cycle = Array.from({ length: count }, (_, index) => index);
    if (distribution === "balanced") {
      for (let i = cycle.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [cycle[i], cycle[j]] = [cycle[j], cycle[i]];
      }
      if (count > 1 && cycle[0] === result.at(-1)) [cycle[0], cycle[1]] = [cycle[1], cycle[0]];
    } else if (distribution === "interleaved") {
      const shift = Math.floor(start / count) % count;
      cycle.push(...cycle.splice(0, shift));
    }
    result.push(...cycle);
  }
  return result.slice(0, capacity);
}

function phaseFor(layout, row) {
  if (layout === "square") return 0;
  if (layout === "diagonal") return (row % 4) / 4;
  return (row % 2) / 2;
}

/** Each 2 × 2 logical block receives one group, including staggered layouts. */
export function structuredSlots(receipt, cell, {random, wrap, quantize}) {
  const { pattern } = receipt;
  const { width, height, rows, columns } = cell;
  const groupRows = Math.max(1, Math.floor(rows / 2));
  const groupColumns = Math.max(1, Math.floor(columns / 2));
  const groupWidth = width / groupColumns;
  const groupHeight = height / groupRows;
  const unit = Math.min(groupWidth, groupHeight) / 2;
  const intensity = pattern.template_intensity ?? 0.5;
  const placementJitter = pattern.placement_jitter ?? 0;
  const garden = pattern.template === "ice_garden";
  if (!garden && pattern.template !== "kaleidoscope") throw new TypeError("Unknown structured template");
  const perGroup = garden ? 3 : 2;
  const count = groupRows * groupColumns * perGroup;
  const distribution = pattern.distribution ?? "balanced";
  const motifLabels = labels(receipt.motifs.length, count, distribution, random);
  // Garden clusters share one ink, letting the group read as a small bouquet.
  // Mix the cluster colors independently of the selected motif sequence.
  const colorLabels = garden || distribution === "balanced"
    ? labels(receipt.colors.figures.length, garden ? groupRows * groupColumns : count, distribution, random) : null;
  const baseDiameter = 160 * 0.72 * pattern.scale / pattern.density;
  const maximumJitter = 1 + (pattern.scale_jitter ?? 0) * 0.35;
  const radiusPerSize = baseDiameter * Math.SQRT1_2 * maximumJitter;
  const minimumGap = unit * 0.035;
  const seedPhase = TAU * random();
  const slots = [];

  function place(row, column, centerX, centerY, angle, radius, size, rotation, role) {
    const index = slots.length;
    const colorIndex = garden
      ? colorLabels[row * groupColumns + column]
      : distribution === "balanced" ? colorLabels[index]
        : (motifLabels[index] + Math.floor(index / receipt.motifs.length)) % receipt.colors.figures.length;
    slots.push({
      x: wrap(centerX + radius * Math.cos(angle), width),
      y: wrap(centerY + radius * Math.sin(angle), height),
      motifIndex: motifLabels[index], colorIndex,
      size: quantize(size), rotation: quantize(rotation), row, column, role,
    });
  }

  for (let row = 0; row < groupRows; row++) {
    for (let column = 0; column < groupColumns; column++) {
      const centerX = (column + 0.5 + phaseFor(pattern.layout, row)) * groupWidth
        + (2 * random() - 1) * 0.1 * unit * placementJitter;
      const centerY = (row + 0.5) * groupHeight
        + (2 * random() - 1) * 0.1 * unit * placementJitter;
      const direction = (row + column) % 2;
      if (garden) {
        // A three-motif cluster with no dominant center. Compactness changes
        // the radius, and seeded angles retain a visibly botanical arrangement.
        const angle = seedPhase + (row + column) * TAU / 3
          + (random() - 0.5) * TAU * (0.25 + 0.55 * intensity);
        const radius = unit * (0.58 - 0.085 * intensity)
          * (1 + (2 * random() - 1) * 0.035 * placementJitter);
        for (let petal = 0; petal < perGroup; petal++) {
          const petalAngle = angle + toRadians([0, 112, 237][petal]);
          const main = petal === 0;
          place(row, column, centerX, centerY, petalAngle, radius,
            main ? 1.05 : 0.94,
            petalAngle * 180 / Math.PI + 90, main ? "bloom" : "sprig");
        }
      } else {
        // Two clearly separated motif roles. Paired axes alternate, giving the
        // pattern a geometric rhythm with complementary motif orientations.
        const baseAngle = pattern.layout === "diagonal" ? toRadians(45) : pattern.layout === "hex" ? toRadians(30) : 0;
        const angle = baseAngle + direction * Math.PI / 2 + (seedPhase < Math.PI ? 0 : Math.PI / 2)
          + (seedPhase % Math.PI / Math.PI - 0.5) * toRadians(10)
          + (random() - 0.5) * toRadians(18) * placementJitter;
        const radius = unit * (0.385 + 0.025 * intensity);
        const turn = 10 + 35 * intensity;
        place(row, column, centerX, centerY, angle + Math.PI, radius,
          1.15 + 0.15 * intensity, angle * 180 / Math.PI - turn, "panel");
        place(row, column, centerX, centerY, angle, radius,
          0.88 - 0.20 * intensity,
          angle * 180 / Math.PI + 60 + turn, "inset");
      }
    }
  }
  // Where desired motifs would intersect, shrink both in the same proportion.
  // The maximum 48 slots keep this finite pass inexpensive. Earlier clearance
  // constraints remain satisfied because a later pair can only reduce sizes.
  for (let i = 0; i < slots.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = slots[i];
      const b = slots[j];
      const dx = Math.abs(a.x - b.x);
      const dy = Math.abs(a.y - b.y);
      const distance = Math.hypot(Math.min(dx, width - dx), Math.min(dy, height - dy));
      const ratio = (distance - minimumGap) / ((a.size + b.size) * radiusPerSize);
      if (ratio < 1) {
        a.size *= ratio;
        b.size *= ratio;
      }
    }
  }
  for (const slot of slots) slot.size = quantize(slot.size);
  return slots;
}
