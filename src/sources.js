// GIF sources and settings shared by the picker and the settings page.
// A source returns { items: Gif[], more: boolean }, where Gif is
// { id, source, title, preview, url, width, height, link? }.

export const DEFAULTS = {
  keys: { klipy: '', giphy: '' },
  enabled: { klipy: true, giphy: true, anime: true, commons: true },
  safety: 'moderate', // strict | moderate | off
  favorites: [],
  recents: [],
};

export async function loadSettings() {
  const s = await chrome.storage.local.get(DEFAULTS);
  return { ...s, keys: { ...DEFAULTS.keys, ...s.keys }, enabled: { ...DEFAULTS.enabled, ...s.enabled } };
}
export const saveSettings = (patch) => chrome.storage.local.set(patch);

const PAGE = 24;
const MAX_BYTES = 20 * 1024 * 1024; // stay under Messenger's 25 MB limit

async function getJson(url, keyed = false) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), credentials: 'omit' });
  if (res.status === 429) throw new Error('rate limit reached, try again later');
  if (!res.ok) {
    throw new Error(keyed && [401, 403, 404].includes(res.status) ? 'API key was not accepted' : `error ${res.status}`);
  }
  return res.json();
}

// ---------- KLIPY ----------
export function parseKlipy(json) {
  const page = json?.data ?? {};
  const pick = (file, sizes, formats) => {
    for (const s of sizes) for (const f of formats) if (file?.[s]?.[f]?.url) return file[s][f];
  };
  const items = (page.data ?? []).flatMap((g) => {
    const full = pick(g.file, ['md', 'hd', 'sm'], ['gif']);
    const preview = pick(g.file, ['sm', 'xs', 'md'], ['webp', 'gif']);
    if (g.type === 'ad' || !full) return [];
    return [{
      id: `klipy:${g.id ?? g.slug}`, source: 'klipy', title: g.title || 'GIF',
      preview: (preview ?? full).url, url: full.url,
      width: full.width || 1, height: full.height || 1,
    }];
  });
  return { items, more: Boolean(page.has_next) };
}

// ---------- GIPHY ----------
export function parseGiphy(json) {
  const items = (json?.data ?? []).flatMap((g) => {
    const im = g.images ?? {};
    const full = [im.downsized_medium, im.downsized, im.original].find((i) => i?.url);
    if (!full) return [];
    return [{
      id: `giphy:${g.id}`, source: 'giphy', title: g.title || 'GIF',
      preview: im.fixed_width?.webp || im.fixed_width?.url || full.url, url: full.url,
      width: Number(full.width) || 1, height: Number(full.height) || 1, link: g.url,
    }];
  });
  const p = json?.pagination ?? {};
  return { items, more: (p.offset ?? 0) + (p.count ?? 0) < (p.total_count ?? 0) };
}

// ---------- Wikimedia Commons ----------
export function parseCommons(json) {
  const pages = [...(json?.query?.pages ?? [])].sort((a, b) => a.index - b.index);
  const items = pages.flatMap((p) => {
    const i = p.imageinfo?.[0];
    if (!i || !(i.duration > 0) || i.size > MAX_BYTES) return []; // skip still images
    return [{
      id: `commons:${p.pageid}`, source: 'commons',
      title: p.title.replace(/^File:|\.gif$/gi, '').replace(/_/g, ' '),
      preview: i.thumburl || i.url, url: i.url,
      width: i.width || 1, height: i.height || 1, link: i.descriptionurl,
    }];
  });
  return { items, more: Boolean(json?.continue) };
}

// ---------- OtakuGIFs (anime reactions, browsed by category) ----------
const REACTIONS = {
  airkiss: '', bite: '', blush: 'embarrassed', brofist: 'fistbump', celebrate: 'congrats congratulations party birthday',
  cheers: 'drink', clap: 'applause bravo', confused: 'what', cool: 'nice great', cry: 'crying tears', cuddle: 'snuggle',
  dance: 'dancing', evillaugh: 'evil', facepalm: 'fail', handhold: '', happy: 'joy excited', headbang: 'rock music',
  hug: 'hugs', huh: 'wtf', kiss: '', laugh: 'lol haha funny lmao', love: 'heart', mad: 'angry anger rage',
  nervous: 'anxious', no: 'nope', nom: 'eat food hungry', pat: 'headpat', peek: '', poke: '', pout: '',
  punch: 'fight', run: 'running', sad: 'unhappy', scared: 'fear', shout: 'yell scream', shrug: 'idk whatever',
  shy: '', sigh: '', sing: 'singing', sip: 'tea coffee', slap: '', sleep: 'goodnight sleepy', slowclap: '',
  smile: '', smug: '', sorry: 'apology', stare: 'looking', stop: '', surprised: 'omg shocked', thumbsup: 'good like',
  tickle: '', tired: 'exhausted', wave: 'hi hello bye hey goodbye', wink: '', woah: 'wow whoa', yawn: 'bored',
  yay: '', yes: 'ok okay yep',
};

export function matchReaction(query) {
  const q = query.toLowerCase();
  const words = q.split(/[^a-z0-9]+/).filter(Boolean);
  const joined = words.join('');
  const names = Object.keys(REACTIONS);
  return names.find((n) => n === joined) ?? names.find((n) => words.includes(n))
    ?? names.find((n) => REACTIONS[n].split(' ').some((s) => s && words.includes(s))) ?? null;
}

// The API returns one random GIF per request and no dimensions, so the picker
// corrects the shape once the image has loaded.
export function parseAnime(results, reaction) {
  const urls = [...new Set(results.map((r) => r?.url).filter(Boolean))];
  return urls.map((url) => ({
    id: `anime:${url.split('/').pop()}`, source: 'anime', title: `Anime ${reaction}`,
    preview: url, url, width: 16, height: 9,
  }));
}

const KLIPY_FILTER = { strict: 'high', moderate: 'medium', off: 'off' };
const GIPHY_RATING = { strict: 'g', moderate: 'pg-13', off: 'r' };

export const SOURCES = {
  klipy: {
    name: 'KLIPY', needsKey: true, keyUrl: 'https://partner.klipy.com/',
    about: 'Large, popular GIF library.',
    async fetch(q, page, { keys, safety }) {
      const params = new URLSearchParams({ page: page + 1, per_page: PAGE, content_filter: KLIPY_FILTER[safety] });
      if (q) params.set('q', q);
      return parseKlipy(await getJson(
        `https://api.klipy.com/api/v1/${encodeURIComponent(keys.klipy)}/gifs/${q ? 'search' : 'trending'}?${params}`, true));
    },
  },
  giphy: {
    name: 'GIPHY', needsKey: true, keyUrl: 'https://developers.giphy.com/dashboard/',
    about: 'The best-known GIF library.',
    async fetch(q, page, { keys, safety }) {
      const params = new URLSearchParams({ api_key: keys.giphy, limit: PAGE, offset: page * PAGE, rating: GIPHY_RATING[safety] });
      if (q) params.set('q', q);
      return parseGiphy(await getJson(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${params}`, true));
    },
  },
  anime: {
    name: 'Anime', about: 'Anime reactions from OtakuGIFs, such as hug, laugh or wave.',
    async fetch(q, page) {
      const reaction = q ? matchReaction(q) : ['happy', 'laugh', 'wave', 'dance'][page % 4];
      if (!reaction) return { items: [], more: false };
      const settled = await Promise.allSettled(Array.from({ length: 6 }, () =>
        getJson(`https://api.otakugifs.xyz/gif?reaction=${reaction}&format=gif`)));
      const results = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
      if (!results.length) throw settled[0].reason;
      return { items: parseAnime(results, reaction), more: page < 3 }; // random, so stop after a few pages
    },
  },
  commons: {
    name: 'Wikimedia', about: 'Free-licensed animations from Wikimedia Commons. Has no adult filter, so it is skipped in Strict mode.',
    async fetch(q, page) {
      const params = new URLSearchParams({
        action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search',
        gsrnamespace: 6, gsrlimit: PAGE, gsroffset: page * PAGE,
        gsrsearch: `${q || 'dance OR cat OR laughing'} filemime:image/gif`,
        prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: 250,
      });
      return parseCommons(await getJson(`https://commons.wikimedia.org/w/api.php?${params}`));
    },
  },
};

export const activeSources = ({ enabled, keys, safety }) => Object.keys(SOURCES).filter((id) =>
  enabled[id] && (!SOURCES[id].needsKey || keys[id]) && !(id === 'commons' && safety === 'strict'));

// Takes one item from each list in turn so no source dominates.
export function interleave(lists) {
  const out = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

export async function downloadGif(url) {
  let res;
  // Reuse the copy the grid already loaded; if a server says to slow down, wait and retry.
  for (const wait of [1000, 2500, 0]) {
    res = await fetch(url, { signal: AbortSignal.timeout(30000), credentials: 'omit', cache: 'force-cache' });
    if (![428, 429].includes(res.status) || !wait) break;
    await new Promise((resolve) => { setTimeout(resolve, wait); });
  }
  if ([428, 429].includes(res.status)) throw new Error('This source is busy. Try again in a moment.');
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_BYTES) throw new Error('This GIF is too large for Messenger');
  if (new TextDecoder().decode(buffer.slice(0, 4)) !== 'GIF8') throw new Error('The source did not return a GIF');
  return buffer;
}
