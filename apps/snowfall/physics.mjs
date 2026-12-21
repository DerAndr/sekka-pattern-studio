const DT = 1 / 60;
const MAX_FRAME_SECONDS = 0.25;
const BANK_CAP = 0.14;
const MAX_SLOPE = 0.48;
const TAU = Math.PI * 2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const dimension = value => clamp(finite(value, 1), 1, 32768);
const wrap = (value, period) => ((value % period) + period) % period;

/** A bounded snowfall in CSS pixels. Time is integrated in fixed 60 Hz ticks. */
export class SnowfallSimulation {
  constructor({ width, height, seed = 1, density = 0.55, wind = 0.15, motifCount = 16 } = {}) {
    this.width = dimension(width);
    this.height = dimension(height);
    this.density = clamp(finite(density, 0.55), 0, 1);
    this.wind = clamp(finite(wind, 0.15), -1, 1);
    this.motifCount = clamp(Math.floor(finite(motifCount, 16)), 1, 256);
    this.reset(seed);
  }

  reset(seed = this.seed) {
    this.seed = Math.floor(finite(seed, 1)) >>> 0;
    this.randomState = this.seed;
    this.accumulator = 0;
    this.ticks = 0;
    this.particles = [];
    this.settled = [];
    this.bank = this.createBank();
    this.nextBank = new Float32Array(this.bank.length);
    this.adjustPopulation(true);
  }

  random() {
    // Mulberry32: a deterministic unsigned 32-bit stream, local to the simulation.
    this.randomState = (this.randomState + 0x6d2b79f5) >>> 0;
    let value = this.randomState;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  }

  createBank() {
    // Include both screen edges so the renderer can use i/(length-1) as x.
    return new Float32Array(clamp(Math.ceil(this.width / 12) + 1, 8, 257));
  }

  visibleBudget() {
    return this.width < 700 ? 92 : 200;
  }

  targetCount() {
    const budget = Math.floor(this.visibleBudget() * 0.75);
    const capacity = clamp(Math.round(this.width * this.height / 6400), 12, budget);
    return Math.round(capacity * this.density);
  }

  radiusLimit() {
    return Math.min(this.width * 0.09, this.height * 0.07, 24);
  }

  createParticle(distributed) {
    const depth = this.random();
    // Perspective reserves the largest silhouettes for the near-camera layer.
    const radius = Math.min(this.radiusLimit(), (3.2 + 17.4 * depth ** 1.85) * (0.78 + this.random() * 0.45));
    const x = this.random() * this.width;
    const ceiling = Math.max(radius, this.height - radius * 2);
    const y = distributed ? -radius + this.random() * ceiling : -radius - this.random() * Math.min(this.height * 0.08, 100);
    return {
      x,
      y,
      vx: this.wind * (25 + depth * 45) + (this.random() - 0.5) * 12,
      vy: 4 + this.random() * 10,
      radius,
      angle: this.random() * TAU,
      spin: (this.random() - 0.5) * (0.9 + depth * 0.6),
      depth,
      motif: Math.floor(this.random() * this.motifCount),
      phase: this.random() * TAU,
    };
  }

  adjustPopulation(distributed = false) {
    const target = this.targetCount();
    if (this.particles.length > target) this.particles.length = target;
    while (this.particles.length < target) this.particles.push(this.createParticle(distributed));
    this.trimSettled();
  }

  trimSettled() {
    const capacity = Math.min(Math.floor(this.visibleBudget() * 0.25), this.visibleBudget() - this.particles.length);
    if (this.settled.length > capacity) this.settled.splice(0, this.settled.length - capacity);
  }

  setDensity(value) {
    this.density = clamp(finite(value, this.density), 0, 1);
    this.adjustPopulation();
  }

  setWind(value) {
    this.wind = clamp(finite(value, this.wind), -1, 1);
  }

  setMotifCount(count) {
    this.motifCount = clamp(Math.floor(finite(count, this.motifCount)), 1, 256);
    for (const particle of [...this.particles, ...this.settled]) {
      particle.motif %= this.motifCount;
    }
  }

  /** A shake transfers a bounded impulse into the existing physical state. */
  shake({ x = 0, y = 0, strength = 0.8 } = {}) {
    const power = clamp(finite(strength, 0), 0, 1);
    if (!power) return;
    const dx = clamp(finite(x, 0), -1, 1);
    const dy = clamp(finite(y, 0), -1, 1);
    for (const p of this.particles) {
      p.vx = clamp(p.vx + power * (dx * 125 + (this.random() - 0.5) * 260), -230, 230);
      p.vy = clamp(p.vy + power * (dy * 85 - 75 + (this.random() - 0.5) * 140), -220, 180);
      p.spin = clamp(p.spin + power * (this.random() - 0.5) * 3, -3, 3);
    }
    const lift = Math.min(this.settled.length, this.visibleBudget() - this.particles.length, Math.ceil(power * 14));
    for (let i = 0; i < lift; i++) {
      const p = this.settled.pop();
      this.changeBank(p, -1);
      this.particles.push({
        x: p.x, y: this.groundAt(p.x) - p.radius,
        vx: power * (dx * 110 + (this.random() - 0.5) * 180),
        vy: -power * (95 + this.random() * 100),
        radius: p.radius, angle: p.angle, spin: (this.random() - 0.5) * 3,
        depth: p.depth, motif: p.motif, phase: this.random() * TAU, lofted: true,
      });
    }
    this.trimSettled();
  }

  groundAt(x) {
    const position = clamp(finite(x, 0) / this.width, 0, 1) * (this.bank.length - 1);
    const index = Math.floor(position);
    const next = Math.min(index + 1, this.bank.length - 1);
    return this.height - this.bank[index] - (this.bank[next] - this.bank[index]) * (position - index);
  }

  resize(width, height) {
    const nextWidth = dimension(width);
    const nextHeight = dimension(height);
    if (nextWidth === this.width && nextHeight === this.height) return;
    const widthRatio = nextWidth / this.width;
    const heightRatio = nextHeight / this.height;
    const previousBank = this.bank;
    this.width = nextWidth;
    this.height = nextHeight;
    this.bank = this.createBank();
    this.nextBank = new Float32Array(this.bank.length);
    for (let i = 0; i < this.bank.length; i++) {
      const position = i / (this.bank.length - 1) * (previousBank.length - 1);
      const left = Math.floor(position);
      const right = Math.min(left + 1, previousBank.length - 1);
      const previousHeight = previousBank[left] + (previousBank[right] - previousBank[left]) * (position - left);
      this.bank[i] = Math.min(previousHeight * heightRatio, this.height * BANK_CAP);
    }
    this.limitSlope();
    for (const particle of this.particles) {
      particle.x = wrap(particle.x * widthRatio, this.width);
      particle.y *= heightRatio;
      particle.radius = Math.min(particle.radius, this.radiusLimit());
      particle.y = Math.min(particle.y, this.groundAt(particle.x) - particle.radius);
    }
    for (const particle of this.settled) {
      particle.x = wrap(particle.x * widthRatio, this.width);
      particle.radius = Math.min(particle.radius, this.radiusLimit());
      particle.y = this.groundAt(particle.x) - particle.radius * 0.45;
    }
    this.adjustPopulation(true);
  }

  step(seconds) {
    this.accumulator += clamp(finite(seconds, 0), 0, MAX_FRAME_SECONDS);
    const ticks = Math.floor((this.accumulator + 1e-10) / DT);
    this.accumulator = Math.max(0, this.accumulator - ticks * DT);
    for (let i = 0; i < ticks; i++) this.integrate();
  }

  integrate() {
    this.ticks++;
    const time = this.ticks * DT;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      // Depth-dependent gravity and linear drag converge to a finite terminal
      // velocity. The horizontal wind is a moving air field, not a position jump.
      const gravity = 45 + 75 * p.depth;
      const verticalDrag = 1.7 - 0.4 * p.depth;
      const gust = Math.sin(time * 0.75 + p.x / 170) * 7;
      const flutter = Math.sin(time * 1.55 + p.phase + p.y / 140) * (7 + 7 * p.depth);
      const airVelocity = this.wind * (35 + 50 * p.depth) + gust + flutter;
      p.vx += (airVelocity - p.vx) * 1.8 * DT;
      p.vy = Math.max(-220, p.vy + (gravity - verticalDrag * p.vy) * DT);
      p.x = wrap(p.x + p.vx * DT, this.width);
      p.y += p.vy * DT;
      p.angle = wrap(p.angle + p.spin * DT, TAU);
      if (p.y + p.radius * 0.82 >= this.groundAt(p.x)) {
        this.land(p);
        if (p.lofted) {
          this.particles.splice(i, 1);
          i--;
        } else this.particles[i] = this.createParticle(false);
      }
    }
    this.relaxBank();
    this.updateSettled();
  }

  changeBank(particle, direction) {
    const spacing = this.width / (this.bank.length - 1);
    const spread = Math.max(spacing * 1.4, particle.radius * 1.5 + spacing * 0.6);
    const peak = 0.55 + particle.radius * 0.40;
    const first = Math.max(0, Math.ceil((particle.x - spread) / spacing));
    const last = Math.min(this.bank.length - 1, Math.floor((particle.x + spread) / spacing));
    for (let i = first; i <= last; i++) {
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * (i * spacing - particle.x) / spread);
      this.bank[i] = clamp(this.bank[i] + direction * peak * weight, 0, this.height * BANK_CAP);
    }
    this.limitSlope();
  }

  land(particle) {
    this.changeBank(particle, 1);
    const { x, radius, angle, depth, motif } = particle;
    this.settled.push({ x, y: this.groundAt(x) - radius * 0.45, radius, angle, depth, motif, age: 0 });
    this.trimSettled();
  }

  relaxBank() {
    const last = this.bank.length - 1;
    const melt = (0.045 + 0.10 * (1 - this.density)) * DT;
    for (let i = 0; i <= last; i++) {
      const h = this.bank[i];
      const neighbors = (this.bank[Math.max(0, i - 1)] + this.bank[Math.min(last, i + 1)]) / 2;
      this.nextBank[i] = clamp(h + (neighbors - h) * 0.65 * DT - melt, 0, this.height * BANK_CAP);
    }
    [this.bank, this.nextBank] = [this.nextBank, this.bank];
    this.limitSlope();
  }

  limitSlope() {
    const limit = MAX_SLOPE * this.width / (this.bank.length - 1);
    for (let i = 1; i < this.bank.length; i++) this.bank[i] = Math.min(this.bank[i], this.bank[i - 1] + limit);
    for (let i = this.bank.length - 2; i >= 0; i--) this.bank[i] = Math.min(this.bank[i], this.bank[i + 1] + limit);
  }

  updateSettled() {
    let visible = 0;
    for (const p of this.settled) {
      p.age += DT;
      const surface = this.groundAt(p.x) - p.radius * 0.45;
      // A sprite can be buried by freshly fallen snow or quietly melt away.
      if (p.age >= 30 || p.y > surface + p.radius * 0.7) continue;
      p.y = Math.max(surface, p.y);
      this.settled[visible++] = p;
    }
    this.settled.length = visible;
  }
}
