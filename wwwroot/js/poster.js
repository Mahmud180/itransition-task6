import { W, H, BAR, clamp, drawSceneFrame } from './render.js';

export const FONT_WEIGHTS = {
  'Bebas Neue': 400,
  'Oswald': 600,
  'Playfair Display': 800,
  'Russo One': 400,
  'Montserrat': 800,
  'Inter': 700,
};

export function clipUrl(clipId) {
  return `clips/${clipId}.mp4`;
}

const pool = new Map();

function getEntry(clipId) {
  let entry = pool.get(clipId);
  if (entry) return entry;

  const el = document.createElement('video');
  el.muted = true;
  el.playsInline = true;
  el.preload = 'auto';
  el.src = clipUrl(clipId);

  const ready = new Promise((resolve, reject) => {
    el.addEventListener('loadeddata', () => resolve(el), { once: true });
    el.addEventListener('error', () => reject(new Error(`Could not load clip ${clipId}`)), { once: true });
  });

  entry = { el, ready, chain: Promise.resolve(), busy: 0 };
  pool.set(clipId, entry);

  if (pool.size > 8) {
    for (const [key, old] of pool) {
      if (key !== clipId && old.busy === 0) {
        old.el.removeAttribute('src');
        old.el.load();
        pool.delete(key);
        break;
      }
    }
  }
  return entry;
}

async function seekTo(entry, timeSec) {
  const el = entry.el;
  await entry.ready;
  const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 8;
  const target = clamp(timeSec, 0, Math.max(0, duration - 0.06));
  if (Math.abs(el.currentTime - target) > 0.015) {
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        el.removeEventListener('seeked', finish);
        resolve();
      };
      const timer = setTimeout(finish, 700);
      el.addEventListener('seeked', finish);
      try {
        el.currentTime = target;
      } catch {
        finish();
      }
    });
  }
  return el;
}

// Serialises seeks per clip so posters drawn at the same time never fight over one video element.
export function withClipFrame(clipId, timeSec, callback) {
  const entry = getEntry(clipId);
  entry.busy += 1;
  const run = entry.chain.then(async () => {
    const el = await seekTo(entry, timeSec);
    return callback(el);
  });
  entry.chain = run.then(
    () => undefined,
    () => undefined
  );
  const done = () => {
    entry.busy = Math.max(0, entry.busy - 1);
  };
  run.then(done, done);
  return run;
}

export function warmPosterVideo(clipId) {
  const entry = getEntry(clipId);
  return entry.ready.then(() => undefined, () => undefined);
}

function canvasFont(weight, size, family) {
  return `${weight} ${size}px "${family}", "Inter", sans-serif`;
}

function setLetterSpacing(ctx, value) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = value;
}

function fitSize(ctx, weight, family, lines, baseSize, maxWidth, spacing) {
  let size = baseSize;
  for (const line of lines) {
    for (let i = 0; i < 4; i++) {
      ctx.font = canvasFont(weight, size, family);
      setLetterSpacing(ctx, `${(spacing * size).toFixed(2)}px`);
      const width = ctx.measureText(line).width;
      if (width <= maxWidth) break;
      size = Math.max(34, size * (maxWidth / width) * 0.98);
    }
  }
  return size;
}

async function loadPosterFonts(movie) {
  const style = movie.trailer.title;
  const weight = FONT_WEIGHTS[style.font] || 700;
  const titleText = style.lines.join(' ');
  const jobs = [
    document.fonts.load(`${weight} 96px "${style.font}"`, titleText),
    document.fonts.load('600 30px "Oswald"', movie.trailer.tagline),
    document.fonts.load('600 30px "Oswald"', movie.trailer.releaseLine),
  ];
  try {
    await Promise.all(jobs);
  } catch {
    // Missing fonts fall back to the stack below.
  }
}

function drawPosterText(ctx, movie) {
  const trailer = movie.trailer;
  const style = trailer.title;
  const weight = FONT_WEIGHTS[style.font] || 700;
  const upper = style.lines.map((l) => l.toUpperCase());
  const maxWidth = 1100;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const baseSize = style.fontSize;
  const size = fitSize(ctx, weight, style.font, upper, baseSize, maxWidth, style.letterSpacing);
  const lineHeight = size * (style.font === 'Bebas Neue' ? 0.94 : 1.02);
  const blockHeight = lineHeight * upper.length;
  const centerY = style.y * H;
  const top = centerY - blockHeight / 2;

  // Extra shade behind the text so posters stay readable on bright frames.
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0.18)');
  shade.addColorStop(0.45, 'rgba(0,0,0,0.08)');
  shade.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Tagline above the title.
  const tagY = clamp(top - Math.max(44, size * 0.42), BAR + 44, centerY - 40);
  ctx.font = '600 25px "Oswald", sans-serif';
  ctx.fillStyle = '#f3ecdf';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 14;
  setLetterSpacing(ctx, '5px');
  ctx.fillText(trailer.tagline.toUpperCase(), W / 2, tagY);
  setLetterSpacing(ctx, '0px');

  // Title lines.
  for (let i = 0; i < upper.length; i++) {
    const line = upper[i];
    const lineCenter = top + lineHeight * (i + 0.5);
    ctx.font = canvasFont(weight, size, style.font);
    setLetterSpacing(ctx, `${(style.letterSpacing * size).toFixed(2)}px`);
    if (style.glowColor && style.glowSize > 0) {
      ctx.shadowColor = style.glowColor;
      ctx.shadowBlur = style.glowSize * 0.85;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 20;
    }
    if (style.gradientFrom && style.gradientTo) {
      const grad = ctx.createLinearGradient(0, lineCenter - lineHeight / 2, 0, lineCenter + lineHeight / 2);
      grad.addColorStop(0, style.gradientFrom);
      grad.addColorStop(1, style.gradientTo);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = style.color;
    }
    if (style.strokeColor && style.strokeWidth > 0) {
      ctx.lineWidth = style.strokeWidth * 2;
      ctx.strokeStyle = style.strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, W / 2, lineCenter);
    }
    ctx.fillText(line, W / 2, lineCenter);
  }
  setLetterSpacing(ctx, '0px');

  // Release line at the bottom.
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 12;
  ctx.font = '600 22px "Oswald", sans-serif';
  ctx.fillStyle = style.accent || '#e2b25c';
  setLetterSpacing(ctx, '6px');
  ctx.fillText(trailer.releaseLine.toUpperCase(), W / 2, H - BAR - 38);
  ctx.restore();
}

async function drawPoster(canvas, movie) {
  const ctx = canvas.getContext('2d');
  const trailer = movie.trailer;
  const scene = trailer.scenes.find((s) => s.kind === 'title') || trailer.scenes[0];
  const localMs = Math.min(1100, (scene.endMs - scene.startMs) * 0.48);
  const seed = movie.index * 13 + 5;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  if (scene.clip) {
    const timeSec = (scene.clipOffsetMs + localMs * scene.speed) / 1000;
    try {
      await withClipFrame(scene.clip, timeSec, (video) => {
        drawSceneFrame(ctx, scene, localMs, video, seed);
      });
    } catch {
      drawSceneFrame(ctx, scene, localMs, null, seed);
    }
  } else {
    drawSceneFrame(ctx, scene, localMs, null, seed);
  }

  await loadPosterFonts(movie);
  drawPosterText(ctx, movie);
}

const queue = [];
let active = 0;
const MAX_ACTIVE = 2;

function pump() {
  while (active < MAX_ACTIVE && queue.length > 0) {
    const job = queue.shift();
    if (!job.canvas.isConnected) {
      job.resolve();
      continue;
    }
    active += 1;
    drawPoster(job.canvas, job.movie)
      .catch(() => undefined)
      .finally(() => {
        active -= 1;
        job.resolve();
        pump();
      });
  }
}

export function requestPoster(canvas, movie) {
  return new Promise((resolve) => {
    queue.push({ canvas, movie, resolve });
    // Let the caller attach the canvas to the document first.
    queueMicrotask(pump);
  });
}
