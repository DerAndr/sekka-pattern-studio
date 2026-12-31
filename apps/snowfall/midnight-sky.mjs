const tau = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const noise = i => Math.abs(Math.sin(i * 42.37) * 965.57) % 1;
let landscape;

// Draw the distant village once per viewport. Leave the foreground to the snow simulation.
function village(w, h) {
  if (landscape?.width === Math.ceil(w) && landscape.height === Math.ceil(h)) return landscape;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const c = canvas.getContext('2d');
  for (let layer = 0; layer < 3; layer++) {
    const ridge = x => h * (.81 + .064 * layer + .042 * Math.sin(x / w * 5 + layer * 3)
      + .028 * Math.cos(x / w * 11 + layer) - .055 * Math.abs(x / w - .5));
    c.fillStyle = ['#415b7b', '#203953', '#0e2039'][layer];
    c.beginPath();
    c.moveTo(0,h);
    for (let x = 0; x <= w + 3; x += 3) c.lineTo(x,ridge(x));
    c.lineTo(w,h);
    c.fill();
    for (let i = 0; i < w / 9; i++) {
      const x = i * 9 + noise(i) * 6;
      if (layer === 1 && noise(i + 8) > .71) {
        const size = Math.min(22, h * .028) * (.6 + noise(i + 17));
        const top = ridge(x) - size;
        c.fillStyle = '#172d46';
        c.fillRect(x, top, size * 1.4, size * 1.2);
        c.fillStyle = '#c9deed';
        c.beginPath();
        c.moveTo(x - size * .15, top);
        c.lineTo(x + size * .56, top - size * .58);
        c.lineTo(x + size * 1.55, top);
        c.fill();
        c.fillStyle = '#ffdb84';
        c.shadowBlur = 7;
        c.shadowColor = '#ffb859';
        for (const k of [.2,.58,1]) c.fillRect(x + size * k, top + .22 * size, size * .18, size * .3);
        c.shadowBlur = 0;
      } else {
        const height = Math.min(105, h * .14) * (.08 + noise(i + layer * 54) ** 3) * (.26 + .34 * layer);
        const top = ridge(x) - height;
        c.fillStyle = ['#324967', '#1a314d', '#0e2039'][layer];
        for (let j = 0; j < 4; j++) {
          const y = top + height * j * .21;
          const spread = height * (.08 + .042 * j);
          c.beginPath();
          c.moveTo(x,y);
          c.lineTo(x + spread, y + height * .42);
          c.lineTo(x - spread, y + height * .42);
          c.fill();
        }
      }
    }
  }
  return landscape = canvas;
}

function star(ctx, x, y, size) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? size * .24 : size;
    ctx.lineTo(x + Math.cos(i * tau / 8) * r, y + Math.sin(i * tau / 8) * r);
  }
  ctx.fill();
}

// Paint broad ribbons in a small buffer so gradients stay soft on large displays.
let curtain, lastPaint;
function aurora(ctx, width, height, time, power) {
  const w = 256, h = 104;
  if (!curtain) {
    curtain = document.createElement('canvas');
    curtain.width = w;
    curtain.height = h;
  }
  if (lastPaint !== Math.floor(time * 20)) {
    lastPaint = Math.floor(time * 20);
    paintCurtain(curtain.getContext('2d'), w, h, time);
  }
  ctx.globalAlpha = power;
  ctx.drawImage(curtain,0,0,width,height * .62);
}

function paintCurtain(ctx, w, h, time) {
  ctx.clearRect(0,0,w,h);
  for (let k = 0; k < 2; k++) {
    const gradient = ctx.createLinearGradient(0, -h * .64, 0, 0);
    const color = k ? '#ac79ff' : '#41facc';
    gradient.addColorStop(0, color + '00');
    gradient.addColorStop(.85, color + 'ac');
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    for (let x = -50; x <= w + 50; x++) {
      const a = x / w * 8 + time * .24 + k * 1.3;
      const y = h * (.43 + .18 * Math.sin(a) + .056 * Math.sin(2.4 * a + time * .35) + .12 * k);
      ctx.save();
      ctx.translate(x,y);
      ctx.transform(1,0, -.26 + .09 * Math.sin(a),1,0,0);
      ctx.globalAlpha = .15 + .19 * Math.sin(a * .7) ** 2 + .09 * noise(x);
      ctx.fillRect(0,-h * .64,1.45,h * .64);
      ctx.restore();
    }
  }
}

export function midnightSky(ctx, w, h, sprites, tinted, elapsed, time, still, festival) {
  const left = -elapsed / 1000;
  const progress = still ? 0 : clamp((120 - left) / 120) * clamp((left + 20) / 20);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (!festival || festival.theme === 'village') aurora(ctx, w, h, time, .24 + .74 * progress);
  ctx.fillStyle = '#ffe4ad';
  for (let i = 0; i < 86; i++) {
    ctx.globalAlpha = .42 + .33 * Math.sin(i + time * (1 + noise(i)));
    star(ctx, noise(i + 1) * w, noise(i + 20) * h * .74, i % 6 ? 1.6 : 4.5);
  }
  if (progress > 0) {
    // Two comets follow curved paths with a short, fading train of stardust.
    for (let i = 0; i < 2; i++) {
      const u = (time / 8 + i * .53) % 1;
      for (let j = 0; j < 62; j++) {
        const t = u - j * .0025;
        ctx.globalAlpha = clamp(progress * 5) * clamp((1 - u) * 5) * (1 - j / 62);
        const x = w * ((i ? t : 1 - t) * 1.5 - .25);
        const y = h * (.41 - .31 * Math.sin(t * Math.PI) + .09 * i) + (noise(j) - .5) * j * .4;
        star(ctx,x,y,j ? 1 + noise(j) * 2 : 12);
      }
    }
  }
  if (progress > 0 && left > -1) {
    const center = h * .36;
    const radius = Math.min(w * .335, h * .19, 188);
    for (let i = 0; i < 12; i++) {
      const approach = clamp((120 - left - 6 * i) / 22);
      if (!approach) continue;
      const d = 1 - approach;
      const angle = tau * i / 12 - Math.PI / 2 + d * d * 1.8;
      const r = radius + d * d * Math.hypot(w,h) * .6 + clamp(1 - left) ** 3 * h * .4;
      const lit = left <= 12 - (i || 12);
      const size = Math.min(62, radius * .4) * (lit ? 1.14 : 1);
      ctx.save();
      ctx.translate(w / 2 + Math.cos(angle) * r, center + Math.sin(angle) * r);
      ctx.rotate(angle + time * .19);
      ctx.globalAlpha = clamp(approach * 3) * clamp(left + 1);
      const tile = tinted(sprites[i % sprites.length],lit ? '#ffbe46' : '#c1f3ff');
      ctx.drawImage(tile,-size/2,-size/2,size,size);
      if (lit) ctx.drawImage(tile,-size/2,-size/2,size,size);
      ctx.restore();
    }
  }
  ctx.restore();
  if (!festival || festival.theme === 'village') ctx.drawImage(village(w,h),0,0);
  festival?.draw(ctx,w,h,time,still,sprites,tinted);
}
