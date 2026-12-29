export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

const ICONS = {
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2s-7.4-4.4-9.3-9.1C1.4 7.7 3.6 4.5 6.9 4.5c2 0 3.6 1.1 5.1 2.8 1.5-1.7 3.1-2.8 5.1-2.8 3.3 0 5.5 3.2 4.2 6.6-1.9 4.7-9.3 9.1-9.3 9.1z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.7l6-.8z" fill="currentColor"/></svg>',
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export function icon(name, className = '') {
  const span = document.createElement('span');
  span.className = `ico ico-${name}${className ? ` ${className}` : ''}`;
  span.innerHTML = ICONS[name] || '';
  return span;
}

export function genrePill(name) {
  return el('span', 'genre-pill', name);
}

export function initialOf(name) {
  const chars = Array.from(String(name || '?').trim());
  return (chars[0] || '?').toUpperCase();
}

export function statCard(kind, value, label) {
  const box = el('div', `stat stat-${kind}`);
  box.append(icon(kind));
  const txt = el('div', 'stat-text');
  txt.append(el('span', 'stat-value', value), el('span', 'stat-label', label));
  box.append(txt);
  return box;
}

export function reviewCard(review) {
  const card = el('article', 'review');
  const avatar = el('div', 'review-avatar', initialOf(review.author));
  const body = el('div', 'review-body');
  const head = el('div', 'review-head');
  head.append(el('span', 'review-author', review.author), el('span', 'review-score', `${review.score}/10`));
  body.append(head, el('p', 'review-text', review.text));
  card.append(avatar, body);
  return card;
}

export function buildReviewList(reviews, ui) {
  const list = el('div', 'review-list');
  if (!reviews || reviews.length === 0) {
    list.append(el('div', 'review-empty', ui.noReviews));
    return list;
  }
  for (const review of reviews) list.append(reviewCard(review));
  return list;
}
