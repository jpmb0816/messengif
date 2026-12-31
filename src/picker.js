import { SOURCES, activeSources, downloadGif, interleave, loadSettings, saveSettings } from './sources.js';

const $ = (id) => document.getElementById(id);
const dark = location.hash === '#dark';
document.documentElement.classList.toggle('dark', dark);

let settings = await loadSettings();
let view = 'search';
let filter = 'all';
let query = '';
let run = 0; // increases per search so late responses are ignored
let pages = {}; // source id -> next page, or null when finished
let loading = false;
let items = [];
let columns = [];

const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true"><use href="../icons/sprite.svg#${name}"/></svg>`;
const toParent = (msg, transfer = []) => parent.postMessage(msg, '*', transfer);

// ---------- Rendering ----------
function setState(iconName, text) {
  $('state').innerHTML = iconName ? icon(iconName, iconName === 'loader-circle' ? 'spin' : '') : '';
  if (text) $('state').append(text);
}

function card(gif) {
  const el = document.createElement('div');
  el.className = 'gif';
  el.style.aspectRatio = `${gif.width} / ${gif.height}`;
  el.innerHTML = `<button class="pick"><img loading="lazy" decoding="async" draggable="false"></button>
    <span class="tag"></span><button class="fav">${icon('star')}</button>`;
  const [pick, fav] = el.querySelectorAll('button');
  const img = el.querySelector('img');
  img.alt = gif.title;
  img.src = gif.preview;
  img.onload = () => {
    img.style.visibility = '';
    el.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
  };
  let tries = 0; // busy servers may refuse images at first, so wait longer each time
  img.onerror = () => {
    if (++tries > 5) {
      el.remove();
      maybeMore(); // fill the gap
      return;
    }
    img.style.visibility = 'hidden'; // no broken-image icon while waiting
    setTimeout(() => { img.src = gif.preview; }, tries * 1000 + Math.random() * 1500);
  };
  pick.title = gif.title;
  pick.onclick = () => choose(gif);
  el.querySelector('.tag').textContent = SOURCES[gif.source]?.name ?? '';
  const paint = () => {
    const on = settings.favorites.some((f) => f.id === gif.id);
    fav.setAttribute('aria-pressed', on);
    fav.setAttribute('aria-label', on ? 'Remove from favorites' : 'Add to favorites');
    fav.title = fav.getAttribute('aria-label');
  };
  paint();
  fav.onclick = async () => {
    const { favorites } = await loadSettings(); // other tabs may have changed it
    const without = favorites.filter((f) => f.id !== gif.id);
    settings.favorites = without.length < favorites.length ? without : [gif, ...favorites].slice(0, 300);
    await saveSettings({ favorites: settings.favorites });
    paint();
    if (view === 'favorites') show();
  };
  return el;
}

const columnCount = () => Math.max(2, Math.min(6, Math.floor($('scroll').clientWidth / 110)));

function resetGrid() {
  columns = Array.from({ length: columnCount() }, () => {
    const el = document.createElement('div');
    el.className = 'col';
    return { el, height: 0 };
  });
  $('grid').replaceChildren(...columns.map((c) => c.el));
}

function append(list) {
  for (const gif of list) {
    const shortest = columns.reduce((a, b) => (b.height < a.height ? b : a));
    shortest.el.append(card(gif));
    shortest.height += gif.height / gif.width;
  }
}

function renderChrome() {
  const active = activeSources(settings);
  if (filter !== 'all' && !active.includes(filter)) filter = 'all';
  $('chips').replaceChildren(...['all', ...active].map((id) => {
    const b = document.createElement('button');
    b.textContent = id === 'all' ? 'All' : SOURCES[id].name;
    b.setAttribute('aria-pressed', id === filter);
    b.onclick = () => { filter = id; show(); };
    return b;
  }));
  $('chips').hidden = view !== 'search' || active.length < 2;
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.view === view);
  $('setup').hidden = view !== 'search' || active.some((id) => SOURCES[id].needsKey);
  // "Search KLIPY" and "Powered By GIPHY" are required by those providers.
  $('q').placeholder = active.includes('klipy') ? 'Search KLIPY' : 'Search GIFs';
  const names = { klipy: 'KLIPY', giphy: 'GIPHY', commons: 'Wikimedia Commons', anime: 'OtakuGIFs' };
  $('credit').textContent = active.length ? `Powered By ${active.map((id) => names[id]).join(', ')}` : '';
}

// ---------- Loading ----------
function show() {
  run++;
  loading = false;
  items = [];
  renderChrome();
  resetGrid();
  $('scroll').scrollTop = 0;
  if (view === 'search') {
    const active = activeSources(settings);
    pages = Object.fromEntries((filter === 'all' ? active : [filter]).map((id) => [id, 0]));
    if (!active.length) return setState('circle-alert', 'No GIF sources are on. Open Settings to turn one on.');
    return loadMore();
  }
  items = settings[view];
  append(items);
  if (items.length) setState();
  else if (view === 'favorites') setState('star', 'No favorites yet. Select the star on any GIF to save it here.');
  else setState('clock', 'GIFs you send will appear here.');
}

async function loadMore() {
  const ids = Object.keys(pages).filter((id) => pages[id] !== null);
  if (loading || view !== 'search' || !ids.length) return;
  const mine = run;
  loading = true;
  setState('loader-circle', '');
  const results = await Promise.allSettled(ids.map((id) => SOURCES[id].fetch(query, pages[id], settings)));
  if (mine !== run) return;
  const errors = [];
  const lists = results.map((r, i) => {
    const id = ids[i];
    if (r.status === 'rejected') {
      pages[id] = null;
      const reason = r.reason?.name === 'TimeoutError' ? 'took too long' :
        r.reason instanceof TypeError ? 'could not be reached' : r.reason?.message;
      errors.push(`${SOURCES[id].name}: ${reason}`);
      return [];
    }
    pages[id] = r.value.more ? pages[id] + 1 : null;
    return r.value.items;
  });
  const seen = new Set(items.map((g) => g.id));
  const fresh = interleave(lists).filter((g) => !seen.has(g.id) && seen.add(g.id));
  items.push(...fresh);
  append(fresh);
  loading = false;
  if (errors.length) toast(errors.join('. '));
  if (items.length) setState();
  else if (errors.length) setState('circle-alert', 'Could not load GIFs. Check your connection or Settings.');
  else if (!Object.values(pages).some((p) => p !== null)) setState('search', `No GIFs found for “${query}”. Try a simpler word.`);
  maybeMore();
}

function maybeMore() {
  const s = $('scroll');
  if (s.scrollHeight - s.scrollTop - s.clientHeight < 500) loadMore();
}

// ---------- Choosing ----------
let chosen = null;
async function choose(gif) {
  if (!$('busy').hidden) return;
  chosen = gif;
  $('busy').hidden = false;
  try {
    const buffer = await downloadGif(gif.url);
    const { recents } = await loadSettings();
    settings.recents = [gif, ...recents.filter((r) => r.id !== gif.id)].slice(0, 50);
    await saveSettings({ recents: settings.recents });
    const name = `${gif.title.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'messengif'}.gif`;
    toParent({ type: 'gif', buffer, name }, [buffer]);
  } catch (e) {
    $('busy').hidden = true;
    toast(e.name === 'TimeoutError' ? 'The download took too long.' : e instanceof TypeError ? 'Could not download this GIF.' : e.message, gif.url);
  }
}

let toastTimer;
function toast(text, copyUrl) {
  const [label, button] = $('toast').children;
  label.textContent = text;
  button.hidden = !copyUrl;
  button.onclick = async () => {
    await navigator.clipboard.writeText(copyUrl);
    toast('Link copied. Paste it into the chat.');
  };
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000);
}

// ---------- Events ----------
let debounce;
$('q').addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    const next = $('q').value.trim();
    if (next === query && view === 'search') return;
    query = next;
    view = 'search';
    show();
  }, 450); // free API keys allow about 100 requests an hour
});
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  view = view === b.dataset.view ? 'search' : b.dataset.view; // select again to go back
  show();
});
$('scroll').addEventListener('scroll', maybeMore, { passive: true });
$('close').onclick = () => toParent({ type: 'close' });
$('settings').onclick = $('addKey').onclick = () => chrome.runtime.openOptionsPage();
addEventListener('keydown', (e) => { if (e.key === 'Escape') toParent({ type: 'close' }); });
addEventListener('resize', () => {
  if (columns.length === columnCount()) return;
  resetGrid();
  append(items);
});
addEventListener('message', (e) => {
  if (e.source !== parent || e.data?.type !== 'attach-failed') return;
  $('busy').hidden = true;
  toast('Messenger did not accept the GIF.', chosen?.url);
});
chrome.storage.onChanged.addListener(async (changes) => {
  settings = await loadSettings();
  if (changes.keys || changes.enabled || changes.safety) show();
});

show();
$('q').focus();
