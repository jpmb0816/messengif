// Adds the GIF button to Messenger composers and hosts the picker iframe.
// The picker runs on the extension's own origin, so searches and API keys
// are never exposed to the page.
(() => {
  const ORIGIN = new URL(chrome.runtime.getURL('')).origin;
  const HOST = 'messengif-button';
  const buttons = new Map(); // composer textbox -> button host
  let panel = null; // { frame, composer, anchor, url }
  let lastComposer = null;

  // ---------- Finding composers ----------
  const onMessagesPage = () =>
    location.hostname === 'www.messenger.com' || location.pathname.startsWith('/messages');

  function isComposer(el) {
    if (!el.getClientRects().length) return false;
    // Comment and post editors on facebook.com use the same editor component.
    if (el.closest('[role="article"], [role="dialog"]')) return false;
    if (onMessagesPage()) return true;
    const label = el.getAttribute('aria-label') || el.getAttribute('aria-placeholder') || '';
    return /^(message|write to|aa$)/i.test(label); // pop-up chats
  }

  const findComposers = () =>
    [...document.querySelectorAll('[contenteditable="true"][role="textbox"]')].filter(isComposer);

  // Meta's class names are generated, so locate the row by its layout: the
  // closest horizontal flex row that also holds another button (e.g. emoji).
  function findSlot(composer) {
    let node = composer;
    for (let i = 0; i < 10 && node.parentElement && node.parentElement !== document.body; i++) {
      const row = node.parentElement;
      const style = getComputedStyle(row);
      if (style.display.includes('flex') && style.flexDirection.startsWith('row')) {
        const hasButton = [...row.children].some((c) => c !== node && c.localName !== HOST &&
          (c.matches('[role="button"], button') || c.querySelector('[role="button"], button')));
        if (hasButton) return node;
      }
      node = row;
    }
    return null;
  }

  // ---------- Button ----------
  function createButton(composer) {
    const host = document.createElement(HOST);
    host.style.cssText = 'display:inline-flex;flex:none;align-self:center;position:relative;z-index:1;margin-right:8px';
    const root = host.attachShadow({ mode: 'closed' });
    // Icon: "gif_box" from Material Design Icons (Apache-2.0).
    root.innerHTML = `
      <style>
        button{all:unset;box-sizing:border-box;width:32px;height:32px;display:grid;place-items:center;
          border-radius:50%;cursor:pointer;color:var(--chat-composer-button-color,#0a7cff)}
        button:hover{background:rgba(127,127,127,.18)}
        button:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
        svg{width:26px;height:26px;fill:currentColor}
      </style>
      <button type="button" aria-label="Choose a GIF with MessenGIF" title="MessenGIF (Alt+G)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9.5 13v-1h1v1c0 .55-.45 1-1 1h-1c-.55 0-1-.45-1-1v-2c0-.55.45-1 1-1h1c.55 0 1 .45 1 1h-2v2h1zm3 1h-1v-4h1v4zm4-3h-2v.5H16v1h-1.5V14h-1v-4h3v1z"/></svg>
      </button>`;
    const button = root.querySelector('button');
    button.addEventListener('mousedown', (e) => e.preventDefault()); // keep the caret in the composer
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle(composer);
    });
    // Stop Messenger from treating keys on our button as its own shortcuts.
    host.addEventListener('keydown', (e) => e.stopPropagation());
    return host;
  }

  function sync() {
    if (!chrome.runtime?.id) return observer.disconnect(); // extension was reloaded
    const composers = findComposers();
    for (const [composer, host] of buttons) {
      if (!composers.includes(composer)) {
        host.remove();
        buttons.delete(composer);
      }
    }
    for (const composer of composers) {
      if (buttons.get(composer)?.isConnected) continue;
      const slot = findSlot(composer);
      if (!slot) continue; // Alt+G still works without a button
      buttons.get(composer)?.remove();
      const host = createButton(composer);
      slot.after(host);
      buttons.set(composer, host);
    }
    if (panel) {
      if (!panel.composer.isConnected || panel.url !== location.href) close();
      else {
        panel.anchor = buttons.get(panel.composer) || panel.composer;
        place();
      }
    }
  }

  // ---------- Panel ----------
  function toggle(composer) {
    if (panel) {
      const same = panel.composer === composer;
      close();
      if (same) return;
    }
    if (!composer) return;
    const frame = document.createElement('iframe');
    frame.title = 'MessenGIF picker';
    frame.allow = 'clipboard-write';
    frame.src = `${chrome.runtime.getURL('src/picker.html')}#${isDark() ? 'dark' : 'light'}`;
    panel = { frame, composer, anchor: buttons.get(composer) || composer, url: location.href };
    place();
    document.body.append(frame);
  }

  function close() {
    panel?.frame.remove();
    panel = null;
  }

  function isDark() {
    const cls = document.documentElement.classList;
    if (cls.contains('__fb-dark-mode')) return true;
    if (cls.contains('__fb-light-mode')) return false;
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // Popover above the button on normal windows, bottom sheet on narrow ones.
  function place() {
    if (!panel) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const css = {
      position: 'fixed', border: '0', 'z-index': '2147483647', 'max-width': 'none',
      'box-shadow': '0 12px 40px rgba(0,0,0,.35)', 'color-scheme': 'normal',
    };
    if (vw <= 520) {
      Object.assign(css, {
        left: '0px', top: 'auto', bottom: '0px', width: `${vw}px`,
        height: `${Math.min(440, Math.round(vh * 0.7))}px`, 'border-radius': '16px 16px 0 0',
      });
    } else {
      const r = panel.anchor.getBoundingClientRect();
      const width = Math.min(360, vw - 16);
      const above = r.top - 16;
      const height = Math.min(420, vh - 16, Math.max(above, 280));
      const top = Math.max(8, Math.min(r.top - 8 - height, vh - height - 8));
      const left = Math.max(8, Math.min(r.right - width, vw - width - 8));
      Object.assign(css, {
        left: `${left}px`, top: `${top}px`, bottom: 'auto', width: `${width}px`,
        height: `${height}px`, 'border-radius': '16px',
      });
    }
    for (const [k, v] of Object.entries(css)) panel.frame.style.setProperty(k, v);
  }

  // ---------- Attaching the GIF ----------
  function attach(composer, file) {
    const transfer = () => {
      const dt = new DataTransfer();
      dt.items.add(file);
      return dt;
    };
    composer.focus();
    // 1. Paste, the way Messenger accepts images from the clipboard.
    const paste = new ClipboardEvent('paste', {
      clipboardData: transfer(), bubbles: true, cancelable: true, composed: true,
    });
    if (!composer.dispatchEvent(paste)) return true; // cancelled = Messenger handled it
    // 2. The composer's own hidden "attach file" input.
    for (let node = composer.parentElement, i = 0; node && i < 14; node = node.parentElement, i++) {
      const input = [...node.querySelectorAll('input[type="file"]')]
        .find((n) => !n.accept || /image|gif|\*/.test(n.accept));
      if (input) {
        input.files = transfer().files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }
    return false;
  }

  // ---------- Events ----------
  window.addEventListener('message', (e) => {
    if (!panel || e.origin !== ORIGIN || e.source !== panel.frame.contentWindow) return;
    const { type, buffer, name } = e.data || {};
    if (type === 'close') {
      const { composer } = panel;
      close();
      composer.focus();
    } else if (type === 'gif') {
      const { composer, frame, url } = panel;
      // Never attach to a different chat than the one the picker was opened in.
      const safe = composer.isConnected && url === location.href;
      if (safe && attach(composer, new File([buffer], name, { type: 'image/gif' }))) close();
      else frame.contentWindow.postMessage({ type: 'attach-failed' }, ORIGIN);
    }
  });
  document.addEventListener('focusin', (e) => {
    if (e.target.matches?.('[contenteditable="true"][role="textbox"]') && isComposer(e.target)) {
      lastComposer = e.target;
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (panel && e.target.localName !== HOST && e.target !== panel.frame) close();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel) {
      e.stopPropagation();
      close();
    }
  }, true);
  window.addEventListener('resize', place);
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'toggle') return;
    toggle(panel?.composer || (lastComposer?.isConnected ? lastComposer : findComposers()[0]));
  });

  // Messenger re-renders often: batch changes into at most one check per 250 ms.
  let timer = 0;
  const observer = new MutationObserver(() => {
    timer ||= setTimeout(() => { timer = 0; sync(); }, 250);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  sync();
})();
