import { el, icon, genrePill, statCard, buildReviewList } from './dom.js';
import { requestPoster } from './poster.js';
import { TrailerPlayer } from './trailer.js';

export function createTableView({ root, getUi, onPage }) {
  const body = root.querySelector('#table-body');
  const panel = root.querySelector('#table-panel');
  const stateBox = root.querySelector('#table-state');
  const stateText = stateBox.querySelector('span');
  const prevBtn = root.querySelector('#prev-page');
  const nextBtn = root.querySelector('#next-page');
  const pageLabel = root.querySelector('#page-label');

  let movies = [];
  let open = null;
  let player = null;
  let page = 1;

  prevBtn.addEventListener('click', () => onPage(-1));
  nextBtn.addEventListener('click', () => onPage(1));

  body.addEventListener('click', (event) => {
    const row = event.target.closest('tr.movie-row');
    if (!row) return;
    toggleRow(Number(row.dataset.index));
  });

  function closeOpen() {
    if (player) {
      player.dispose();
      player = null;
    }
    if (open) {
      open.tr.remove();
      open.row.classList.remove('is-open');
      const btn = open.row.querySelector('.row-toggle');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      open = null;
    }
  }

  function toggleRow(index) {
    if (open && open.index === index) {
      closeOpen();
      return;
    }
    closeOpen();
    const row = body.querySelector(`tr.movie-row[data-index="${index}"]`);
    const movie = movies.find((m) => m.index === index);
    if (!row || !movie) return;

    const detail = buildDetail(movie);
    row.after(detail.tr);
    row.classList.add('is-open');
    row.querySelector('.row-toggle').setAttribute('aria-expanded', 'true');
    open = { index, row, movie, ...detail };
    requestPoster(detail.canvas, movie);
    detail.playBtn.addEventListener('click', startPlayback);
  }

  function startPlayback() {
    if (!open) return;
    if (player) {
      player.play();
      return;
    }
    player = new TrailerPlayer(open.layer, open.movie, getUi(), {
      onStop: () => {
        if (open) open.playBtn.hidden = false;
      },
    });
    open.playBtn.hidden = true;
    player.play();
  }

  function buildRow(movie) {
    const ui = getUi();
    const tr = el('tr', 'movie-row');
    tr.dataset.index = movie.index;
    tr.tabIndex = 0;

    const toggle = el('button', 'row-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', `${ui.expand}: ${movie.title}`);
    toggle.title = ui.expand;
    toggle.append(icon('chevron'));

    const genreCell = el('td', 'cell-genre');
    genreCell.append(genrePill(movie.genre));
    const toggleCell = el('td', 'cell-toggle');
    toggleCell.append(toggle);

    tr.append(
      el('td', 'cell-index', movie.index),
      el('td', 'cell-title', movie.title),
      el('td', 'cell-actors', movie.actors.join(', ')),
      el('td', 'cell-year', movie.year),
      genreCell,
      toggleCell
    );

    tr.addEventListener('keydown', (event) => {
      if (event.target !== tr) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleRow(movie.index);
      }
    });
    return tr;
  }

  function buildDetail(movie) {
    const ui = getUi();
    const tr = el('tr', 'detail-row');
    const td = el('td');
    td.colSpan = 6;
    const detail = el('div', 'detail');

    const media = el('div', 'detail-media');
    const stage = el('div', 'stage');
    const canvas = document.createElement('canvas');
    canvas.className = 'poster-canvas';
    canvas.width = 1280;
    canvas.height = 720;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', movie.title);

    const playBtn = el('button', 'play-overlay');
    playBtn.type = 'button';
    playBtn.setAttribute('aria-label', `${ui.playTrailer}: ${movie.title}`);
    const circle = el('span', 'play-circle');
    circle.append(icon('play'));
    playBtn.append(circle, el('span', 'play-label', ui.playTrailer));

    const layer = el('div', 'trailer-layer');
    layer.hidden = true;
    stage.append(canvas, playBtn, layer);
    media.append(stage);

    const info = el('div', 'detail-info');
    const stats = el('div', 'stats');
    stats.append(statCard('heart', movie.likes, ui.likes), statCard('star', movie.reviews.length, ui.reviews));

    const reviews = el('div', 'reviews');
    const head = el('div', 'reviews-head');
    head.append(el('h3', 'reviews-title', ui.reviews), el('span', 'reviews-count', movie.reviews.length));
    reviews.append(head, buildReviewList(movie.reviews, ui));

    info.append(stats, reviews);
    detail.append(media, info);
    td.append(detail);
    tr.append(td);
    return { tr, stage, canvas, playBtn, layer };
  }

  function render(list) {
    closeOpen();
    movies = list;
    body.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const movie of list) frag.append(buildRow(movie));
    body.append(frag);
    panel.classList.remove('is-loading', 'is-error');
    stateBox.hidden = true;
  }

  function setLoading(loading) {
    if (!loading) {
      panel.classList.remove('is-loading');
      return;
    }
    panel.classList.remove('is-error');
    panel.classList.add('is-loading');
    stateText.textContent = getUi().loading;
    stateBox.hidden = false;
  }

  function setError(message) {
    panel.classList.remove('is-loading');
    panel.classList.add('is-error');
    stateText.textContent = message;
    stateBox.hidden = false;
  }

  function setPager(value) {
    page = value;
    pageLabel.textContent = `${getUi().page} ${page}`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = false;
  }

  function reset() {
    closeOpen();
    movies = [];
    body.innerHTML = '';
  }

  function pausePlayback() {
    if (player) player.stop();
    if (open) open.playBtn.hidden = false;
  }

  return { render, setLoading, setError, setPager, reset, pausePlayback };
}
