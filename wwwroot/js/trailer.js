import { W, H, clamp, drawSceneFrame, drawLetterbox } from './render.js';
import { clipUrl, FONT_WEIGHTS } from './poster.js';
import { buildTrailerDom } from './trailer-dom.js';
import { unlockAudio, startSoundtrack } from './audio.js';

const LAYER_HTML = `
<canvas class="trailer-canvas" width="1280" height="720"></canvas>
<div class="trailer-dom"></div>
<div class="trailer-sources" aria-hidden="true"></div>
<div class="trailer-status" hidden><div class="spinner" aria-hidden="true"></div><span></span></div>
<div class="trailer-controls" hidden>
  <button class="tr-btn tr-mute" type="button">
    <svg class="ico-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    <svg class="ico-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
  </button>
  <button class="tr-btn tr-stop" type="button">
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>
  </button>
</div>
<button class="trailer-replay" type="button" hidden>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <span class="tr-label"></span>
</button>`;

function makeBuffer() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

function createClipVideo(src) {
  const v = document.createElement('video');
  v.muted = true;
  v.defaultMuted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.setAttribute('playsinline', '');
  v.setAttribute('muted', '');
  v.src = src;
  return v;
}

function waitForData(video) {
  if (video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener('loadeddata', ok);
      video.removeEventListener('error', bad);
      if (err) reject(err);
      else resolve();
    };
    const ok = () => finish();
    const bad = () => finish(new Error('clip failed'));
    const timer = setTimeout(() => finish(new Error('clip timeout')), 12000);
    video.addEventListener('loadeddata', ok);
    video.addEventListener('error', bad);
  });
}

async function prepareClip(video, startSec, speed) {
  await waitForData(video);
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8;
  const target = clamp(startSec, 0, Math.max(0, dur - 0.05));
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener('seeked', finish);
      resolve();
    };
    const timer = setTimeout(finish, 2000);
    video.addEventListener('seeked', finish);
    try {
      video.currentTime = target;
    } catch {
      finish();
    }
    if (Math.abs(video.currentTime - target) < 0.01) setTimeout(finish, 40);
  });
  try {
    video.playbackRate = speed;
  } catch {
    // Speed is optional.
  }
  // Clips wait on their first frame until their scene starts.
  video.pause();
}

function syncVideo(video, targetSec, speed) {
  if (!video || video.readyState < 2) return;
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8;
  const target = clamp(targetSec, 0, Math.max(0, dur - 0.04));
  if (Math.abs(video.currentTime - target) > 0.6) {
    try {
      video.currentTime = target;
    } catch {
      // Ignore seek errors.
    }
  }
  if (video.playbackRate !== speed) {
    try {
      video.playbackRate = speed;
    } catch {
      // Ignore.
    }
  }
  if (video.paused) {
    const p = video.play();
    if (p && p.catch) p.catch(() => undefined);
  }
}

export class TrailerPlayer {
  constructor(layer, movie, ui, hooks = {}) {
    this.layer = layer;
    this.movie = movie;
    this.ui = ui;
    this.hooks = hooks;
    this.trailer = movie.trailer;
    this.state = 'idle';
    this.videos = [null, null, null];
    this.timeline = null;
    this.audio = null;
    this.muted = false;
    this.raf = 0;
    this.bufA = makeBuffer();
    this.bufB = makeBuffer();
    this.frame = this.frame.bind(this);

    layer.innerHTML = LAYER_HTML;
    this.canvas = layer.querySelector('.trailer-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.dom = layer.querySelector('.trailer-dom');
    this.sources = layer.querySelector('.trailer-sources');
    this.status = layer.querySelector('.trailer-status');
    this.statusText = this.status.querySelector('span');
    this.replayBtn = layer.querySelector('.trailer-replay');
    this.controls = layer.querySelector('.trailer-controls');
    this.muteBtn = layer.querySelector('.tr-mute');
    this.stopBtn = layer.querySelector('.tr-stop');

    this.replayBtn.querySelector('.tr-label').textContent = ui.replay;
    this.stopBtn.setAttribute('aria-label', ui.stopTrailer);
    this.stopBtn.title = ui.stopTrailer;
    this.updateMuteLabel();

    this.onReplay = () => {
      this.stop();
      this.play();
    };
    this.onStop = () => {
      this.stop();
      if (this.hooks.onStop) this.hooks.onStop();
    };
    this.onMute = () => this.toggleMute();
    this.replayBtn.addEventListener('click', this.onReplay);
    this.stopBtn.addEventListener('click', this.onStop);
    this.muteBtn.addEventListener('click', this.onMute);

    this.resizeObs = new ResizeObserver(() => this.updateScale());
    this.resizeObs.observe(layer);
  }

  updateScale() {
    const width = this.layer.clientWidth;
    if (width > 0) this.dom.style.transform = `scale(${width / W})`;
  }

  updateMuteLabel() {
    const label = this.muted ? this.ui.unmute : this.ui.mute;
    this.muteBtn.setAttribute('aria-label', label);
    this.muteBtn.title = label;
    this.muteBtn.classList.toggle('is-muted', this.muted);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.audio) this.audio.setMuted(this.muted);
    this.updateMuteLabel();
  }

  setStatus(text) {
    if (!text) {
      this.status.hidden = true;
      return;
    }
    this.statusText.textContent = text;
    this.status.hidden = false;
  }

  async loadFonts() {
    if (!document.fonts) return;
    const style = this.trailer.title;
    const weight = FONT_WEIGHTS[style.font] || 700;
    const text = [this.trailer.tagline, this.trailer.releaseLine, this.trailer.castLabel, ...this.trailer.cast].join(' ');
    try {
      await Promise.all([
        document.fonts.load(`${weight} 96px "${style.font}"`, style.text),
        document.fonts.load('600 30px "Oswald"', text),
      ]);
    } catch {
      // Fall back to the next font in the stack.
    }
  }

  cleanupPlayback() {
    for (let i = 0; i < this.videos.length; i++) {
      const v = this.videos[i];
      if (!v) continue;
      try {
        v.pause();
        v.removeAttribute('src');
        v.load();
        v.remove();
      } catch {
        // Already gone.
      }
      this.videos[i] = null;
    }
    if (this.sources) this.sources.innerHTML = '';
  }

  async play() {
    if (this.state === 'preparing' || this.state === 'playing') return;
    this.stop();
    this.state = 'preparing';
    this.layer.hidden = false;
    this.updateScale();
    this.replayBtn.hidden = true;
    this.controls.hidden = true;
    this.setStatus(this.ui.loadingTrailer);

    const unlock = unlockAudio();
    const scenes = this.trailer.scenes;

    try {
      const jobs = [];
      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        if (!sc.clip) continue;
        const video = createClipVideo(clipUrl(sc.clip));
        this.sources.append(video);
        this.videos[i] = video;
        jobs.push(prepareClip(video, sc.clipOffsetMs / 1000, sc.speed));
      }
      await Promise.all([...jobs, unlock]);
      await this.loadFonts();
      if (this.state !== 'preparing') return;

      if (!this.timeline) this.timeline = buildTrailerDom(this.dom, this.movie, this.canvas);
      this.timeline.time(0, false);
      this.updateScale();
      this.setStatus(null);
      this.controls.hidden = false;
      this.state = 'playing';

      const times = {
        totalMs: this.trailer.durationMs,
        t1Ms: scenes[1].startMs,
        t2Ms: scenes[2].startMs,
        t3Ms: scenes[3].startMs,
      };
      try {
        this.audio = startSoundtrack(this.trailer.audio, times, 0.12);
      } catch {
        this.audio = null;
      }
      if (this.audio) this.audio.setMuted(this.muted);
      this.muteBtn.hidden = !this.audio;

      this.startAt = performance.now() + 110;
      this.raf = requestAnimationFrame(this.frame);
    } catch {
      if (this.state === 'preparing') {
        this.state = 'error';
        this.cleanupPlayback();
        this.setStatus(this.ui.trailerError);
        this.replayBtn.hidden = true;
        this.muteBtn.hidden = true;
        this.controls.hidden = false;
      }
    }
  }

  frame(now) {
    if (this.state !== 'playing') return;
    const t = Math.max(0, now - this.startAt);
    if (t >= this.trailer.durationMs) {
      this.renderAt(this.trailer.durationMs - 16);
      this.finish();
      return;
    }
    this.renderAt(t);
    this.raf = requestAnimationFrame(this.frame);
  }

  renderAt(t) {
    const scenes = this.trailer.scenes;
    if (this.timeline) this.timeline.time(t / 1000, false);

    let ci = 0;
    while (ci < scenes.length - 1 && t >= scenes[ci + 1].startMs) ci++;
    const sc = scenes[ci];
    const local = t - sc.startMs;
    const trans = sc.transitionIn;
    const transActive = ci > 0 && trans && trans.type !== 'cut' && trans.durationMs > 0 && local < trans.durationMs;

    const active = [ci];
    if (transActive) active.push(ci - 1);
    for (const i of active) {
      const s = scenes[i];
      const v = this.videos[i];
      if (!v || !s.clip) continue;
      const localMs = i === ci ? local : s.endMs - s.startMs + local;
      syncVideo(v, (s.clipOffsetMs + localMs * s.speed) / 1000, s.speed);
    }

    const seed = (Math.floor(t / 55) + this.movie.index * 7) & 0xffff;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';

    if (!transActive) {
      drawSceneFrame(ctx, sc, local, this.videos[ci], seed);
      return;
    }

    const prev = scenes[ci - 1];
    const a = this.bufA.getContext('2d');
    const b = this.bufB.getContext('2d');
    drawSceneFrame(a, prev, prev.endMs - prev.startMs + local, this.videos[ci - 1], seed, false);
    drawSceneFrame(b, sc, local, this.videos[ci], seed, false);
    this.composite(ctx, a.canvas, b.canvas, clamp(local / trans.durationMs, 0, 1), trans.type);
  }

  composite(ctx, A, B, p, type) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';

    if (type === 'fade') {
      ctx.drawImage(A, 0, 0);
      ctx.globalAlpha = p;
      ctx.drawImage(B, 0, 0);
    } else if (type === 'flash') {
      ctx.drawImage(p < 0.5 ? A : B, 0, 0);
      const peak = 1 - Math.abs(p * 2 - 1);
      ctx.globalAlpha = Math.min(1, peak * 1.05);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
    } else if (type === 'dipBlack') {
      if (p < 0.5) {
        ctx.drawImage(A, 0, 0);
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, p * 2)})`;
      } else {
        ctx.drawImage(B, 0, 0);
        ctx.fillStyle = `rgba(0,0,0,${Math.max(0, (1 - p) * 2)})`;
      }
      ctx.fillRect(0, 0, W, H);
    } else if (type === 'whip') {
      const s = p * p * (3 - 2 * p);
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(A, -s * W * 1.06, 0);
      ctx.drawImage(B, (1 - s) * W * 1.06, 0);
      ctx.globalAlpha = Math.sin(s * Math.PI) * 0.3;
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (type === 'zoom') {
      ctx.fillRect(0, 0, W, H);
      const sA = 1 + p * 0.45;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p * 1.4);
      ctx.translate(W / 2, H / 2);
      ctx.scale(sA, sA);
      ctx.drawImage(A, -W / 2, -H / 2);
      ctx.restore();
      const sB = 1.4 - p * 0.4;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 1.4);
      ctx.translate(W / 2, H / 2);
      ctx.scale(sB, sB);
      ctx.drawImage(B, -W / 2, -H / 2);
      ctx.restore();
    } else {
      ctx.drawImage(B, 0, 0);
    }

    ctx.restore();
    drawLetterbox(ctx);
  }

  finish() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.state = 'ended';
    if (this.timeline) this.timeline.time(Math.max(0, (this.trailer.durationMs - 16) / 1000), false);
    for (const v of this.videos) {
      if (v) {
        try {
          v.pause();
        } catch {
          // Ignore.
        }
      }
    }
    this.replayBtn.hidden = false;
    this.controls.hidden = false;
    if (this.hooks.onEnded) this.hooks.onEnded();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.state = 'idle';
    if (this.timeline) this.timeline.pause(0);
    if (this.audio) {
      try {
        this.audio.stop();
      } catch {
        // Ignore.
      }
      this.audio = null;
    }
    this.cleanupPlayback();
    this.setStatus(null);
    this.replayBtn.hidden = true;
    this.controls.hidden = true;
    this.layer.hidden = true;
    if (window.gsap && this.canvas) window.gsap.set(this.canvas, { x: 0, y: 0 });
  }

  dispose() {
    this.stop();
    this.resizeObs.disconnect();
    this.replayBtn.removeEventListener('click', this.onReplay);
    this.stopBtn.removeEventListener('click', this.onStop);
    this.muteBtn.removeEventListener('click', this.onMute);
    this.layer.innerHTML = '';
    this.timeline = null;
  }
}
