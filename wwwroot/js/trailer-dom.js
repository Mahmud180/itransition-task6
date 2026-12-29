import { W, H } from './render.js';
import { FONT_WEIGHTS } from './poster.js';

const LINE_HEIGHT = {
  'Bebas Neue': 0.94,
  'Oswald': 1.04,
  'Playfair Display': 1.07,
  'Russo One': 1.02,
  'Montserrat': 1.04,
  'Inter': 1.06,
};

const CHAR_PRESETS = new Set(['letterCascade', 'zoomLetters', 'waveIn', 'outlineFill']);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyFill(span, style, { gradient = true, solidOnly = false } = {}) {
  if (solidOnly) {
    span.style.color = style.color;
  } else if (gradient && style.gradientFrom && style.gradientTo) {
    span.style.backgroundImage = `linear-gradient(180deg, ${style.gradientFrom} 0%, ${style.gradientTo} 100%)`;
    span.style.webkitBackgroundClip = 'text';
    span.style.backgroundClip = 'text';
    span.style.color = 'transparent';
    span.style.webkitTextFillColor = 'transparent';
  } else {
    span.style.color = style.color;
  }

  const shadow = 'drop-shadow(0 5px 16px rgba(0,0,0,0.7))';
  if (style.glowColor && style.glowSize > 0) {
    span.style.filter = `drop-shadow(0 0 ${style.glowSize}px ${style.glowColor}) ${shadow}`;
  } else {
    span.style.filter = shadow;
  }
}

function applyStroke(span, color, width) {
  span.style.webkitTextStroke = `${width}px ${color}`;
  span.style.color = 'transparent';
  span.style.webkitTextFillColor = 'transparent';
}

function fitLines(box, maxWidth) {
  let widest = 0;
  box.querySelectorAll('.tline-inner').forEach((inner) => {
    widest = Math.max(widest, inner.offsetWidth);
  });
  if (widest > maxWidth) {
    const size = parseFloat(box.style.fontSize);
    box.style.fontSize = `${Math.floor((size * maxWidth) / widest)}px`;
  }
}

function buildTitle(tr, preset) {
  const style = tr.title;
  const isChar = CHAR_PRESETS.has(preset);
  const layer = el('div', 'tr-layer tr-title');
  const anchor = el('div', 'tr-title-anchor');
  anchor.style.top = `${Math.round(style.y * H)}px`;
  const box = el('div', 'tr-title-box');
  box.dataset.preset = preset;
  box.style.fontFamily = `"${style.font}", "Inter", sans-serif`;
  box.style.fontWeight = String(FONT_WEIGHTS[style.font] || 700);
  box.style.fontSize = `${Math.round(style.fontSize)}px`;
  box.style.lineHeight = String(LINE_HEIGHT[style.font] || 1.04);
  box.style.letterSpacing = `${style.letterSpacing}em`;
  box.style.color = style.color;

  const outline = preset === 'outlineFill';
  const hasStroke = outline || (!!style.strokeColor && style.strokeWidth > 0);
  const strokeColor = style.strokeColor || style.color;
  const strokeWidth = (style.strokeWidth > 0 ? style.strokeWidth : 2.2) * (outline ? 2.4 : 2);

  const lineEls = [];
  const innerEls = [];
  const chars = [];
  const fills = [];

  for (const rawLine of style.lines) {
    const line = el('div', 'tline');
    const inner = el('div', 'tline-inner');
    const text = rawLine.toUpperCase();

    if (isChar) {
      for (const ch of text) {
        if (ch === ' ') {
          inner.append(el('span', 'ch space'));
          continue;
        }
        const c = el('span', 'ch');
        if (hasStroke) {
          const s = el('span', 'txt stroke', ch);
          applyStroke(s, strokeColor, strokeWidth);
          c.append(s);
        }
        const f = el('span', 'txt fill', ch);
        applyFill(f, style, { gradient: !outline, solidOnly: outline });
        c.append(f);
        chars.push(c);
        fills.push(f);
        inner.append(c);
      }
    } else {
      if (hasStroke) {
        const s = el('span', 'txt stroke', text);
        applyStroke(s, strokeColor, strokeWidth);
        inner.append(s);
      }
      const f = el('span', 'txt fill', text);
      applyFill(f, style, { gradient: !outline, solidOnly: outline });
      inner.append(f);
      fills.push(f);
    }

    line.append(inner);
    box.append(line);
    lineEls.push(line);
    innerEls.push(inner);
  }

  anchor.append(box);
  layer.append(anchor);
  return { layer, box, lineEls, innerEls, chars, fills };
}

function buildEndCard(tr) {
  const style = tr.title;
  const layer = el('div', 'tr-layer tr-end');
  const box = el('div', 'tr-end-box');

  const title = el('div', 'tr-end-title');
  title.style.fontFamily = `"${style.font}", "Inter", sans-serif`;
  title.style.fontWeight = String(FONT_WEIGHTS[style.font] || 700);
  title.style.fontSize = `${style.font === 'Bebas Neue' ? 56 : 46}px`;
  const titleFill = el('span', 'txt fill', style.text.toUpperCase());
  applyFill(titleFill, style, { gradient: true });
  title.append(titleFill);

  const rule = el('div', 'tr-end-rule');
  const label = el('div', 'tr-end-label', tr.castLabel.toUpperCase());
  const names = tr.cast.map((name) => el('div', 'tr-end-name', name.toUpperCase()));
  const release = el('div', 'tr-end-release', tr.releaseLine.toUpperCase());

  box.append(title, rule, label, ...names, release);
  layer.append(box);
  return { layer, title, titleFill, rule, label, names, release };
}

// Builds every text layer for a trailer and returns a paused GSAP timeline driven by the player clock.
export function buildTrailerDom(dom, movie, canvas) {
  const tr = movie.trailer;
  const style = tr.title;
  const scenes = tr.scenes;
  const t1 = scenes[1].startMs;
  const t2 = scenes[2].startMs;
  const t3 = scenes[3].startMs;
  const preset = style.preset;
  const anim = style.animMs / 1000;
  const S = (ms) => ms / 1000;

  dom.innerHTML = '';
  dom.style.setProperty('--accent', style.accent);

  // --- tagline ---
  const tagLayer = el('div', 'tr-layer tr-tagline');
  const tagBox = el('div', 'tr-tagline-box');
  const tagMask = el('div', 'tr-tagline-mask');
  const tagText = el('div', 'tr-tagline-text', tr.tagline.toUpperCase());
  tagMask.append(tagText);
  tagBox.append(tagMask);
  tagLayer.append(tagBox);
  dom.append(tagLayer);

  // --- title ---
  const title = buildTitle(tr, preset);
  dom.append(title.layer);
  fitLines(title.box, 1105);

  // --- end card ---
  const end = buildEndCard(tr);
  dom.append(end.layer);
  const endW = end.titleFill.offsetWidth;
  if (endW > 840) {
    const size = parseFloat(end.title.style.fontSize);
    end.title.style.fontSize = `${Math.floor((size * 840) / endW)}px`;
  }

  const tl = window.gsap.timeline({ paused: true });

  // Tagline in and out.
  const tagIn = S(t1) + 0.12;
  if (tr.taglineAnim === 'trackingIn') {
    tl.fromTo(tagBox, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power1.out' }, tagIn);
    tl.fromTo(tagText, { letterSpacing: '0.7em' }, { letterSpacing: '0.32em', duration: 1.0, ease: 'power2.out' }, tagIn);
  } else if (tr.taglineAnim === 'blurIn') {
    tl.fromTo(tagBox, { autoAlpha: 0, filter: 'blur(16px)', scale: 1.05 }, { autoAlpha: 1, filter: 'blur(0px)', scale: 1, duration: 0.9, ease: 'power2.out' }, tagIn);
  } else if (tr.taglineAnim === 'maskUp') {
    tl.fromTo(tagBox, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: 'power1.out' }, tagIn);
    tl.fromTo(tagText, { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power3.out' }, tagIn);
  } else {
    tl.fromTo(tagBox, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out' }, tagIn);
  }
  tl.to(tagBox, { autoAlpha: 0, duration: 0.28, ease: 'power1.in' }, S(t2) - 0.05);

  // Title in and out.
  const titleIn = S(t2) + 0.1;
  tl.set(title.box, { autoAlpha: 0 }, 0);
  tl.set(title.box, { autoAlpha: 1 }, titleIn);

  switch (preset) {
    case 'maskRise':
    case 'maskDrop': {
      const fromY = preset === 'maskRise' ? 130 : -130;
      tl.fromTo(title.innerEls, { yPercent: fromY }, { yPercent: 0, duration: anim, ease: 'power4.out', stagger: 0.1 }, titleIn);
      break;
    }
    case 'trackingIn': {
      tl.fromTo(title.lineEls, { autoAlpha: 0, letterSpacing: '0.45em' }, { autoAlpha: 1, letterSpacing: `${style.letterSpacing}em`, duration: anim * 1.15, ease: 'power2.out', stagger: 0.12 }, titleIn);
      tl.fromTo(title.box, { scale: 1.07 }, { scale: 1, duration: anim * 1.2, ease: 'power2.out' }, titleIn);
      break;
    }
    case 'letterCascade': {
      tl.fromTo(title.chars, { y: -86, autoAlpha: 0, rotation: -10 }, { y: 0, autoAlpha: 1, rotation: 0, duration: anim * 0.85, ease: 'power3.out', stagger: 0.035 }, titleIn);
      break;
    }
    case 'blurFocus': {
      tl.fromTo(title.box, { autoAlpha: 0, filter: 'blur(28px)', scale: 1.16 }, { autoAlpha: 1, filter: 'blur(0px)', scale: 1, duration: anim * 1.1, ease: 'power2.out' }, titleIn);
      break;
    }
    case 'scaleSlam': {
      tl.fromTo(title.box, { autoAlpha: 0, scale: 2.0 }, { autoAlpha: 1, scale: 1, duration: anim * 0.75, ease: 'power4.out' }, titleIn);
      if (canvas) {
        tl.to(
          canvas,
          {
            keyframes: [
              { x: 9, y: -4, duration: 0.05 },
              { x: -7, y: 3, duration: 0.05 },
              { x: 4, y: -2, duration: 0.05 },
              { x: -2, y: 1, duration: 0.05 },
              { x: 0, y: 0, duration: 0.05 },
            ],
            ease: 'none',
          },
          titleIn + anim * 0.55
        );
      }
      break;
    }
    case 'splitSlide': {
      tl.fromTo(title.innerEls, { autoAlpha: 0, x: (i) => (i % 2 === 0 ? -170 : 170) }, { autoAlpha: 1, x: 0, duration: anim * 0.9, ease: 'power3.out', stagger: 0.09 }, titleIn);
      break;
    }
    case 'glowIn': {
      tl.fromTo(title.box, { autoAlpha: 0, scale: 1.09, filter: 'brightness(3.2)' }, { autoAlpha: 1, scale: 1, filter: 'brightness(1)', duration: anim * 1.15, ease: 'power2.out' }, titleIn);
      break;
    }
    case 'outlineFill': {
      tl.fromTo(title.fills, { color: 'rgba(0,0,0,0)' }, { color: style.color, duration: 0.14, ease: 'none', stagger: 0.055 }, titleIn);
      tl.fromTo(title.box, { scale: 1.1 }, { scale: 1, duration: anim, ease: 'power3.out' }, titleIn);
      break;
    }
    case 'zoomLetters': {
      tl.fromTo(title.chars, { scale: 2.7, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: anim * 0.7, ease: 'power3.out', stagger: 0.04 }, titleIn);
      break;
    }
    case 'flipIn': {
      title.box.style.perspective = '900px';
      tl.fromTo(title.innerEls, { rotationX: -96, autoAlpha: 0, y: 26, transformOrigin: '50% 100%' }, { rotationX: 0, autoAlpha: 1, y: 0, duration: anim * 0.85, ease: 'power3.out', stagger: 0.12 }, titleIn);
      break;
    }
    case 'waveIn': {
      tl.fromTo(title.chars, { y: 48, autoAlpha: 0, rotation: (i) => (i % 2 === 0 ? -12 : 12) }, { y: 0, autoAlpha: 1, rotation: 0, duration: anim * 0.8, ease: 'back.out(1.6)', stagger: 0.045 }, titleIn);
      break;
    }
    default: {
      tl.fromTo(title.innerEls, { yPercent: 130 }, { yPercent: 0, duration: anim, ease: 'power4.out', stagger: 0.1 }, titleIn);
    }
  }
  tl.to(title.box, { autoAlpha: 0, duration: 0.32, ease: 'power1.in' }, S(t3) - 0.04);

  // End card.
  const endIn = S(t3) + 0.12;
  tl.fromTo(end.title, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, endIn);
  tl.fromTo(end.rule, { scaleX: 0, autoAlpha: 0 }, { scaleX: 1, autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, endIn + 0.12);
  tl.fromTo(end.label, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, endIn + 0.2);
  tl.fromTo(end.names, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out', stagger: 0.09 }, endIn + 0.28);
  tl.fromTo(end.release, { autoAlpha: 0, y: 12, letterSpacing: '0.42em' }, { autoAlpha: 1, y: 0, letterSpacing: '0.24em', duration: 0.6, ease: 'power2.out' }, endIn + 0.52);

  return tl;
}
