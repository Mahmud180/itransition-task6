import { el, icon, genrePill, statCard, buildReviewList } from './dom.js';
import { requestPoster } from './poster.js';

export function createGalleryView({ root, getUi, onPlayTrailer }) {
  const grid = root.querySelector('#gallery-grid');
  const sentinel = root.querySelector('#gallery-sentinel');
  const statusBox = root.querySelector('#gallery-status');
  const statusText = statusBox.querySelector('span');
  const open = new Set();

  function buildCard(movie) {
    const ui = getUi();
    const card = el('article', 'card');
    card.dataset.index = movie.index;

    const media = el('div', 'card-media');
    const canvas = document.createElement('canvas');
    canvas.className = 'poster-canvas';
    canvas.width = 1280;
    canvas.height = 720;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', movie.title);
    const badge = el('span', 'card-index', `#${movie.index}`);
    const mediaBtn = el('button', 'card-media-btn');
    mediaBtn.type = 'button';
    mediaBtn.setAttribute('aria-expanded', 'false');
    mediaBtn.setAttribute('aria-label', `${ui.details}: ${movie.title}`);
    media.append(canvas, badge, mediaBtn);

    const body = el('div', 'card-body');
    const title = el('h3', 'card-title', movie.title);
    const meta = el('div', 'card-meta');
    meta.append(genrePill(movie.genre), el('span', 'card-year', movie.year));
    const actors = el('p', 'card-actors', movie.actors.join(', '));

    const foot = el('div', 'card-foot');
    const toggle = el('button', 'card-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    const toggleText = el('span', 'card-toggle-text', ui.details);
    toggle.append(toggleText, icon('chevron'));
    foot.append(toggle);

    const details = el('div', 'card-details');
    details.hidden = true;
    const stats = el('div', 'stats stats-compact');
    stats.append(statCard('heart', movie.likes, ui.likes), statCard('star', movie.reviews.length, ui.reviews));

    const play = el('button', 'card-play');
    play.type = 'button';
    play.setAttribute('aria-label', `${ui.playTrailer}: ${movie.title}`);
    play.append(icon('play'), el('span', '', ui.playTrailer));
    play.addEventListener('click', (event) => {
      event.stopPropagation();
      onPlayTrailer(movie);
    });

    details.append(stats, play, buildReviewList(movie.reviews, ui));
    body.append(title, meta, actors, foot, details);
    card.append(media, body);

    const setOpen = (value) => {
      if (value) open.add(movie.index);
      else open.delete(movie.index);
      details.hidden = !value;
      card.classList.toggle('is-open', value);
      toggle.setAttribute('aria-expanded', String(value));
      mediaBtn.setAttribute('aria-expanded', String(value));
      toggleText.textContent = value ? getUi().hideDetails : getUi().details;
    };
    const toggleOpen = () => setOpen(details.hidden);
    toggle.addEventListener('click', toggleOpen);
    mediaBtn.addEventListener('click', toggleOpen);

    requestPoster(canvas, movie);
    return card;
  }

  function append(movies) {
    const frag = document.createDocumentFragment();
    for (const movie of movies) frag.append(buildCard(movie));
    grid.append(frag);
  }

  function setLoading(loading) {
    if (!loading) {
      statusBox.hidden = true;
      statusBox.classList.remove('is-error');
      return;
    }
    statusBox.classList.remove('is-error');
    statusBox.hidden = false;
    statusText.textContent = getUi().loading;
  }

  function setError(message) {
    statusBox.classList.add('is-error');
    statusText.textContent = message;
    statusBox.hidden = false;
  }

  function reset() {
    open.clear();
    grid.innerHTML = '';
    setLoading(false);
  }

  return { append, reset, setLoading, setError, sentinel };
}
