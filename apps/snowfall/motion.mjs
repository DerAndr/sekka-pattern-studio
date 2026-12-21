/** Convert local device acceleration into a normalized, debounced shake impulse. */
export class ShakeDetector {
  constructor({ threshold = 10, cooldown = 550 } = {}) {
    this.threshold = threshold;
    this.cooldown = cooldown;
    this.lastShake = -Infinity;
    this.gravity = null;
    this.lastTime = 0;
  }

  update(event, time, orientation = 0) {
    const vector = value => {
      if (!value || ![value.x, value.y, value.z].some(Number.isFinite)) return null;
      return [value.x, value.y, value.z].map(n => Number.isFinite(n) ? n : 0);
    };
    let motion = vector(event.acceleration);
    if (!motion) {
      const raw = vector(event.accelerationIncludingGravity);
      if (!raw) return null;
      if (!this.gravity) {
        this.gravity = raw;
        this.lastTime = time;
        return null;
      }
      const elapsed = Math.max(0, Math.min(300, time - this.lastTime));
      this.lastTime = time;
      const blend = 1 - Math.exp(-elapsed / 350);
      this.gravity = this.gravity.map((g, i) => g + blend * (raw[i] - g));
      motion = raw.map((n, i) => n - this.gravity[i]);
    }
    const magnitude = Math.hypot(...motion);
    if (magnitude < this.threshold || time - this.lastShake < this.cooldown) return null;
    this.lastShake = time;
    const [x, y] = motion;
    const angle = orientation * Math.PI / 180;
    return {
      x: (x * Math.cos(angle) + y * Math.sin(angle)) / magnitude,
      y: (x * Math.sin(angle) - y * Math.cos(angle)) / magnitude,
      strength: Math.min(1, .45 + (magnitude - this.threshold) / 30),
    };
  }
}
