import { createTableView } from './table.js';
import { createGalleryView } from './gallery.js';
import { TrailerPlayer } from './trailer.js';

const $ = (id) => document.getElementById(id);

const els = {
  toolbar: $('toolbar'),
  locale: $('locale'),
  seed: $('seed'),
  randomSeed: $('random-seed'),
  likes: $('likes'),
  reviews: $('reviews'),
  viewTable: $('view-table'),
  viewGallery: $('view-gallery'),
  segmented: document.querySelector('.segmented'),
  toolbarError: $('toolbar-error'),
  tableView: $('table-view'),
  galleryView: $('gallery-view'),
  gallerySentinel: $('gallery-sentinel'),
  pagination: $('pagination'),
  modal: $('trailer-modal'),
  modalTitle: $('modal-title'),
  modalMeta: $('modal-meta'),
  modalPlayer: $('modal-player'),
  modalClose: $('modal-close'),
};

const MAX_SEED = 281474976710655n;
const NUM_RE = /^(\d+(\.\d*)?|\.\d+)$/;

const state = {
  locales: [],
  locale: 'en-US',
  ui: {},
  seed: '197346285019283',
  likes: 4.5,
  reviews: 3.5,
  view: 'table',
  tablePage: 1,
  galleryPage: 0,
  galleryStarted: false,
  tableLoading: false,
  galleryLoading: false,
  galleryError: false,
  tableSeq: 0,
  gallerySeq: 0,
  modal: null,
};

const table = createTableView({
  root: els.tableView,
  getUi: () => state.ui,
  onPage: (delta) => changeTablePage(delta),
});

const gallery = createGalleryView({
  root: els.galleryView,
  getUi: () => state.ui,
  onPlayTrailer: (movie) => openModal(movie),
});

// ScrollMonitor watches the sentinel below the grid and triggers the next batch.
const watcher = window.scrollMonitor.create(els.gallerySentinel, 700);
watcher.enterViewport(() => maybeLoadGallery());

function debounce(fn, ms) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function applyStaticTexts() {
  const ui = state.ui;
  document.documentElement.lang = state.locale;
  document.title = `${ui.heading} - Movie Showcase`;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (ui[key] !== undefined) node.textContent = ui[key];
  });
  els.seed.placeholder = ui.seedPlaceholder || '';
  els.randomSeed.setAttribute('aria-label', ui.randomSeed || '');
  els.randomSeed.title = ui.randomSeed || '';
  els.modalClose.setAttribute('aria-label', ui.close || '');
  els.modalClose.title = ui.close || '';
  els.segmented.setAttribute('aria-label', ui.view || '');
  els.pagination.setAttribute('aria-label', ui.page || '');
}

function showToolbarError(text) {
  els.toolbarError.textContent = text;
  els.toolbarError.hidden = false;
}

function clearToolbarError() {
  els.toolbarError.textContent = '';
  els.toolbarError.hidden = true;
}

function readParamsFromInputs() {
  const seedText = els.seed.value.trim();
  const likesText = els.likes.value.trim();
  const reviewsText = els.reviews.value.trim();
  if (!/^\d{1,15}$/.test(seedText) || BigInt(seedText) > MAX_SEED) return { error: state.ui.seedInvalid };
  if (!NUM_RE.test(likesText) || !NUM_RE.test(reviewsText)) return { error: state.ui.numberInvalid };
  const likes = Number(likesText);
  const reviews = Number(reviewsText);
  if (!(likes >= 0 && likes <= 10) || !(reviews >= 0 && reviews <= 10)) return { error: state.ui.numberInvalid };
  return {
    seed: BigInt(seedText).toString(),
    likes: Math.round(likes * 10000) / 10000,
    reviews: Math.round(reviews * 10000) / 10000,
  };
}

function normalizeInputs() {
  els.seed.value = state.seed;
  els.likes.value = String(state.likes);
  els.reviews.value = String(state.reviews);
}

function syncUrl() {
  const q = new URLSearchParams();
  q.set('locale', state.locale);
  q.set('seed', state.seed);
  q.set('likes', String(state.likes));
  q.set('reviews', String(state.reviews));
  q.set('view', state.view);
  try {
    history.replaceState(null, '', `${location.pathname}?${q.toString()}`);
  } catch {
    // Ignore history errors in restricted contexts.
  }
}

function applyViewDom() {
  const isTable = state.view === 'table';
  els.tableView.hidden = !isTable;
  els.galleryView.hidden = isTable;
  els.viewTable.classList.toggle('is-active', isTable);
  els.viewGallery.classList.toggle('is-active', !isTable);
  els.viewTable.setAttribute('aria-pressed', String(isTable));
  els.viewGallery.setAttribute('aria-pressed', String(!isTable));
}

async function fetchMovies(page) {
  const q = new URLSearchParams({
    locale: state.locale,
    seed: state.seed,
    page: String(page),
    likes: String(state.likes),
    reviews: String(state.reviews),
  });
  try {
    const res = await fetch(`/api/movies?${q.toString()}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function loadTablePage(page) {
  if (page < 1) return;
  const seq = ++state.tableSeq;
  state.tableLoading = true;
  table.setLoading(true);
  const data = await fetchMovies(page);
  if (seq !== state.tableSeq) return;
  state.tableLoading = false;
  if (!data) {
    table.setLoading(false);
    table.setError(state.ui.loadError);
    return;
  }
  state.tablePage = page;
  table.setLoading(false);
  table.render(data.movies);
  table.setPager(page);
}

function changeTablePage(delta) {
  const next = state.tablePage + delta;
  if (next < 1 || state.tableLoading) return;
  window.scrollTo(0, 0);
  loadTablePage(next);
}

async function loadGalleryPage(page) {
  if (state.galleryLoading || page < 1) return;
  const seq = state.gallerySeq;
  state.galleryLoading = true;
  gallery.setLoading(true);
  const data = await fetchMovies(page);
  if (seq !== state.gallerySeq) return;
  state.galleryLoading = false;
  gallery.setLoading(false);
  if (!data) {
    state.galleryError = true;
    gallery.setError(state.ui.loadError);
    return;
  }
  state.galleryPage = page;
  state.galleryStarted = true;
  gallery.append(data.movies);
  requestAnimationFrame(() => {
    watcher.update();
    if (state.view === 'gallery') maybeLoadGallery();
  });
}

function maybeLoadGallery() {
  if (state.view !== 'gallery' || state.galleryLoading || state.galleryError) return;
  const rect = els.gallerySentinel.getBoundingClientRect();
  if (rect.top < window.innerHeight + 700) loadGalleryPage(state.galleryPage + 1);
}

async function reloadData({ scroll = true } = {}) {
  state.tableSeq++;
  state.gallerySeq++;
  state.tableLoading = false;
  state.galleryLoading = false;
  state.tablePage = 1;
  state.galleryPage = 0;
  state.galleryStarted = false;
  state.galleryError = false;
  closeModal();
  table.reset();
  gallery.reset();
  if (scroll) window.scrollTo(0, 0);
  const jobs = [loadTablePage(1)];
  if (state.view === 'gallery') jobs.push(loadGalleryPage(1));
  await Promise.all(jobs);
}

function applyFromInputs() {
  const parsed = readParamsFromInputs();
  if (parsed.error) {
    showToolbarError(parsed.error);
    return;
  }
  clearToolbarError();
  if (parsed.seed === state.seed && parsed.likes === state.likes && parsed.reviews === state.reviews) return;
  state.seed = parsed.seed;
  state.likes = parsed.likes;
  state.reviews = parsed.reviews;
  syncUrl();
  reloadData({ scroll: true });
}

function randomSeed() {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  const value = ((BigInt(buf[0]) << 16n) | BigInt(buf[1] & 0xffff)) & 0xffffffffffffn;
  els.seed.value = value.toString();
  applyFromInputs();
}

function onLocaleChange(code) {
  const loc = state.locales.find((l) => l.code === code);
  if (!loc || code === state.locale) return;
  state.locale = loc.code;
  state.ui = loc.ui;
  clearToolbarError();
  applyStaticTexts();
  syncUrl();
  reloadData({ scroll: true });
}

function setView(view) {
  if (view !== 'table' && view !== 'gallery') return;
  if (state.view === view) return;
  state.view = view;
  closeModal();
  table.pausePlayback();
  applyViewDom();
  syncUrl();
  window.scrollTo(0, 0);
  if (view === 'gallery') {
    if (!state.galleryStarted && !state.galleryLoading) {
      state.galleryError = false;
      state.galleryPage = 0;
      gallery.reset();
      loadGalleryPage(1);
    } else {
      requestAnimationFrame(() => {
        watcher.update();
        maybeLoadGallery();
      });
    }
  }
}

function openModal(movie) {
  closeModal();
  const returnFocus = document.activeElement;
  state.modal = { player: null, returnFocus };
  els.modal.hidden = false;
  document.body.classList.add('modal-open');
  els.modalTitle.textContent = movie.title;
  els.modalMeta.textContent = `#${movie.index}  ·  ${movie.genre}  ·  ${movie.year}`;
  const player = new TrailerPlayer(els.modalPlayer, movie, state.ui, {
    onStop: () => closeModal(),
  });
  state.modal.player = player;
  player.play();
  els.modalClose.focus();
}

function closeModal() {
  if (!state.modal) return;
  const { player, returnFocus } = state.modal;
  state.modal = null;
  if (player) player.dispose();
  els.modal.hidden = true;
  document.body.classList.remove('modal-open');
  if (returnFocus && typeof returnFocus.focus === 'function' && document.contains(returnFocus)) {
    returnFocus.focus();
  }
}

function readUrl() {
  const params = new URLSearchParams(location.search);
  const loc = state.locales.find((l) => l.code === params.get('locale'));
  const fallback = state.locales.find((l) => l.code === 'en-US') || state.locales[0];
  const chosen = loc || fallback;
  state.locale = chosen.code;
  state.ui = chosen.ui;

  const seed = params.get('seed');
  if (seed && /^\d{1,15}$/.test(seed) && BigInt(seed) <= MAX_SEED) state.seed = BigInt(seed).toString();

  const readNum = (value) => {
    if (value === null || !NUM_RE.test(value)) return null;
    const n = Number(value);
    if (!(n >= 0 && n <= 10)) return null;
    return Math.round(n * 10000) / 10000;
  };
  const likes = readNum(params.get('likes'));
  if (likes !== null) state.likes = likes;
  const reviews = readNum(params.get('reviews'));
  if (reviews !== null) state.reviews = reviews;
  if (params.get('view') === 'gallery') state.view = 'gallery';
}

function bindEvents() {
  els.toolbar.addEventListener('submit', (event) => event.preventDefault());
  els.locale.addEventListener('change', () => onLocaleChange(els.locale.value));

  const applySoon = debounce(applyFromInputs, 380);
  for (const input of [els.seed, els.likes, els.reviews]) {
    input.addEventListener('input', applySoon);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        applyFromInputs();
      }
    });
    input.addEventListener('blur', () => {
      applyFromInputs();
      if (els.toolbarError.hidden) normalizeInputs();
    });
  }

  els.randomSeed.addEventListener('click', randomSeed);
  els.viewTable.addEventListener('click', () => setView('table'));
  els.viewGallery.addEventListener('click', () => setView('gallery'));

  els.modalClose.addEventListener('click', closeModal);
  els.modal.addEventListener('click', (event) => {
    if (event.target === els.modal) closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.modal) closeModal();
  });
}

async function init() {
  bindEvents();
  try {
    const res = await fetch('/api/locales');
    if (!res.ok) throw new Error('locales');
    state.locales = await res.json();
  } catch {
    table.setError('Could not load languages.');
    return;
  }

  readUrl();
  els.locale.innerHTML = '';
  for (const loc of state.locales) {
    const option = document.createElement('option');
    option.value = loc.code;
    option.textContent = loc.name;
    els.locale.append(option);
  }
  els.locale.value = state.locale;
  normalizeInputs();
  applyStaticTexts();
  applyViewDom();
  syncUrl();
  await reloadData({ scroll: false });
}

init();
