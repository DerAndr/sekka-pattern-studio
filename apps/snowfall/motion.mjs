function vector(value) {
  if (!value || ![value.x, value.y, value.z].some(Number.isFinite)) return null;
  return [value.x, value.y, value.z].map(n => Number.isFinite(n) ? n : 0);
}

export function hasMotionData(event) {
  const raw = vector(event.accelerationIncludingGravity);
  const linear = vector(event.acceleration);
  return Boolean((raw && Math.hypot(...raw) > 0) || (linear && Math.hypot(...linear) > 0));
}

export function scatterPlayingSnow(simulation, paused, impulse) {
  if (!paused && simulation && impulse) simulation.shake(impulse);
}

/** Convert local device acceleration into a normalized, debounced shake impulse. */
export class ShakeDetector {
  constructor({ threshold = 7.5, cooldown = 500 } = {}) {
    this.threshold = threshold;
    this.cooldown = cooldown;
    this.lastShake = -Infinity;
    this.gravity = null;
    this.lastTime = 0;
    this.previousPeak = null;
  }

  update(event, time, orientation = 0) {
    let motion = vector(event.acceleration);
    const raw = vector(event.accelerationIncludingGravity);
    if (raw) {
      // Some browsers return an all-zero linear acceleration vector alongside usable raw data.
      // Keep tracking gravity even when the linear channel currently works.
      if (!this.gravity || time - this.lastTime > 700) {
        this.gravity = raw;
      } else {
        const elapsed = Math.max(0, Math.min(300, time - this.lastTime));
        const blend = 1 - Math.exp(-elapsed / 350);
        this.gravity = this.gravity.map((g, i) => g + blend * (raw[i] - g));
        const filtered = raw.map((n, i) => n - this.gravity[i]);
        if (!motion || (Math.hypot(...motion) < 1 && Math.hypot(...filtered) > 4)) motion = filtered;
      }
      this.lastTime = time;
    }
    if (!motion) return null;
    const magnitude = Math.hypot(...motion);
    const softThreshold = this.threshold * .6;
    const previous = this.previousPeak;
    const reversed = previous && time - previous.time <= 400 &&
      motion.reduce((sum, n, i) => sum + n * previous.motion[i], 0) < -(softThreshold ** 2);
    if (magnitude >= softThreshold) this.previousPeak = { motion, time };
    // A single strong movement or two opposing moderate movements count as a shake.
    if ((magnitude < this.threshold && !(magnitude >= softThreshold && reversed)) || time - this.lastShake < this.cooldown) return null;
    this.lastShake = time;
    this.previousPeak = null;
    const [x, y] = motion;
    const angle = orientation * Math.PI / 180;
    return {
      x: (x * Math.cos(angle) + y * Math.sin(angle)) / magnitude,
      y: (x * Math.sin(angle) - y * Math.cos(angle)) / magnitude,
      strength: Math.min(1, .45 + (magnitude - this.threshold) / 30),
    };
  }
}
