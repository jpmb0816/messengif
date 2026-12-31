import { SOURCES, loadSettings, saveSettings } from './sources.js';

const $ = (id) => document.getElementById(id);
const scheme = matchMedia('(prefers-color-scheme: dark)');
const paint = () => document.documentElement.classList.toggle('dark', scheme.matches);
scheme.addEventListener('change', paint);
paint();

const settings = await loadSettings();
let timer;
async function save(patch, text = 'Saved') {
  await saveSettings(patch);
  $('saved').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $('saved').textContent = ''; }, 2500);
}

for (const [id, source] of Object.entries(SOURCES)) {
  const el = document.createElement('div');
  el.className = 'source';
  el.innerHTML = `<label><input type="checkbox"><span><strong></strong><small></small></span></label>`;
  el.querySelector('strong').textContent = source.name;
  el.querySelector('small').textContent = source.about;
  const box = el.querySelector('input');
  box.checked = settings.enabled[id];
  box.onchange = () => {
    settings.enabled[id] = box.checked;
    save({ enabled: settings.enabled });
  };
  if (source.needsKey) {
    const row = document.createElement('div');
    row.className = 'row key';
    row.innerHTML = `<input type="password" autocomplete="off" spellcheck="false">
      <button class="btn">Save and test</button>
      <a target="_blank" rel="noreferrer">Get a free key <svg class="icon" aria-hidden="true"><use href="../icons/sprite.svg#external-link"/></svg></a>
      <span class="result" role="status"></span>`;
    const [input, button, link, result] = row.children;
    input.value = settings.keys[id];
    input.placeholder = `${source.name} API key`;
    input.setAttribute('aria-label', input.placeholder);
    link.href = source.keyUrl;
    button.onclick = async () => {
      settings.keys[id] = input.value.trim();
      await save({ keys: settings.keys });
      result.className = 'result';
      if (!settings.keys[id]) { result.textContent = 'Key removed.'; return; }
      result.textContent = 'Testing…';
      try {
        const { items } = await source.fetch('hello', 0, settings);
        if (!items.length) throw new Error('no GIFs were returned');
        result.textContent = 'Key works.';
        result.classList.add('ok');
      } catch (e) {
        result.textContent = `Key saved, but the test failed: ${e.message}`;
        result.classList.add('bad');
      }
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') button.click(); };
    el.append(row);
  }
  $('sources').append(el);
}

$('safety').value = settings.safety;
$('safety').onchange = () => { settings.safety = $('safety').value; save({ safety: settings.safety }); };
$('clearRecents').onclick = () => save({ recents: [] }, 'Recent GIFs cleared');
$('clearFavorites').onclick = () => {
  if (confirm('Remove all favorite GIFs?')) save({ favorites: [] }, 'Favorites cleared');
};
