export const W = 1280;
export const H = 720;
export const BAR = 84;

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

let noiseCanvas = null;

function getNoise() {
  if (noiseCanvas) return noiseCanvas;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  let s = 0x9e3779b9;
  for (let i = 0; i < img.data.length; i += 4) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    const v = (s >>> 24) & 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  noiseCanvas = c;
  return c;
}

export function drawLetterbox(ctx) {
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, BAR);
  ctx.fillRect(0, H - BAR, W, BAR);
  ctx.restore();
}

export function drawGradeOverlays(ctx, grade, frameSeed = 0) {
  if (!grade) return;

  if (grade.tint && grade.tintAlpha > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = clamp(grade.tintAlpha * 1.35, 0, 1);
    ctx.fillStyle = grade.tint;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (grade.darken > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${grade.darken})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (grade.vignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.62, `rgba(0,0,0,${grade.vignette * 0.35})`);
    grad.addColorStop(1, `rgba(0,0,0,${grade.vignette})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (grade.grain > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = clamp(grade.grain * 1.5, 0, 1);
    const ox = (frameSeed * 53) % 256;
    const oy = (frameSeed * 97) % 256;
    ctx.translate(-ox, -oy);
    ctx.fillStyle = ctx.createPattern(getNoise(), 'repeat');
    ctx.fillRect(ox, oy, W, H);
    ctx.restore();
  }
}

// Draws one trailer scene (footage and colour work only) into ctx at 1280x720.
export function drawSceneFrame(ctx, scene, localMs, video, frameSeed = 0, letterbox = true) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const grade = scene.grade;
  const duration = Math.max(1, scene.endMs - scene.startMs);
  const q = clamp(localMs / duration, 0, 1);

  if (scene.clip) {
    if (video && video.readyState >= 2) {
      const cam = scene.camera || { scaleFrom: 1, scaleTo: 1, xFrom: 0, xTo: 0, yFrom: 0, yTo: 0 };
      const zoom = Math.max(1.06, lerp(cam.scaleFrom, cam.scaleTo, q)) + 0.1;
      const px = lerp(cam.xFrom, cam.xTo, q) * W;
      const py = lerp(cam.yFrom, cam.yTo, q) * H;
      ctx.save();
      if (grade) {
        ctx.filter = `brightness(${grade.brightness}) contrast(${grade.contrast}) saturate(${grade.saturation}) hue-rotate(${grade.hue}deg) sepia(${grade.sepia})`;
      }
      ctx.translate(W / 2 + px, H / 2 + py);
      ctx.scale(zoom, zoom);
      try {
        ctx.drawImage(video, -W / 2, -H / 2, W, H);
      } catch {
        // Frame not ready yet; the black base stays.
      }
      ctx.restore();
      if (grade) drawGradeOverlays(ctx, grade, frameSeed);
    }
  } else {
    const grad = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    grad.addColorStop(0, '#14141d');
    grad.addColorStop(1, '#040406');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  if (letterbox) drawLetterbox(ctx);
  ctx.restore();
}
