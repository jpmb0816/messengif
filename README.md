<p align="center"><img src="icons/logo.svg" width="96" alt="MessenGIF logo"></p>
<h1 align="center">MessenGIF</h1>
<p align="center">Search several GIF sources at once, right inside Messenger on the web.</p>

MessenGIF is a browser extension for Chrome, Brave, Edge and other Chromium browsers (version 111 or later). It adds a GIF button next to the Messenger message box. Pick a GIF and it is attached to your message, ready to send.

<p align="center"><img src="docs/screenshot.png" width="760" alt="The MessenGIF panel open above the message box in a demo chat, showing anime GIFs for the search happy"></p>

## Features

- One search across KLIPY, GIPHY, OtakuGIFs (anime reactions) and Wikimedia Commons
- Trending GIFs, saved favorites and recent GIFs, plus a filter for each source
- Compact panel that adapts to the window: a pop-up on wide windows, a bottom sheet on narrow ones
- Follows Messenger's light or dark theme
- Keyboard shortcut: <kbd>Alt</kbd>+<kbd>G</kbd>
- Adjustable content filter
- No account, analytics or ads added by the extension

## Install

1. [Download the ZIP](https://github.com/jpmb0816/messengif/archive/refs/heads/main.zip) and unzip it, or clone the repository:

   ```sh
   git clone https://github.com/jpmb0816/messengif.git
   ```

2. Open `brave://extensions`, `chrome://extensions` or `edge://extensions`.
3. Turn on **Developer mode**.
4. Select **Load unpacked** and choose the folder that contains `manifest.json`.
5. Refresh any Messenger tab that was already open.

Keep the folder where it is: the browser loads the extension from there.

**To update:** replace the files with the latest version (or run `git pull`), select the reload icon on MessenGIF in the extensions page, then refresh Messenger. Your keys and favorites are kept.

## Use

1. Open [facebook.com/messages](https://www.facebook.com/messages/) and choose a chat.
2. Select the GIF button beside the emoji button, or press <kbd>Alt</kbd>+<kbd>G</kbd>.
3. Search, then select a GIF. It appears as an attachment.
4. Press <kbd>Enter</kbd> to send it.

Hover over a GIF to see its source, and select its star to save it. The star and clock buttons beside the search box show your favorites and recent GIFs; select one again to go back. Press <kbd>Esc</kbd> or click outside the panel to close it.

## Add more GIFs (recommended)

Two sources work without setup, but the largest libraries need a free API key. Select the MessenGIF icon in the browser toolbar to open settings, paste a key, then select **Save and test**.

| Source | Key | Where to get it |
| --- | --- | --- |
| KLIPY | Free | [partner.klipy.com](https://partner.klipy.com/): create a platform under **API Keys** |
| GIPHY | Free beta key | [developers.giphy.com/dashboard](https://developers.giphy.com/dashboard/): create an app and choose **API** |
| Anime (OtakuGIFs) | Not needed | |
| Wikimedia Commons | Not needed | |

When creating a KLIPY key, any key name works, the URL can be your GitHub profile, and the Ads API can stay off.

New KLIPY and GIPHY keys are each limited to about 100 requests an hour.

**Why not Tenor?** Google shut down the public Tenor API on June 30, 2026.

<details>
<summary>See the settings page</summary>
<br>
<img src="docs/settings.png" width="520" alt="MessenGIF settings with GIF sources, API key fields and the content filter">
</details>

### Content filter

| Setting | KLIPY | GIPHY | Wikimedia | Anime |
| --- | --- | --- | --- | --- |
| Strict | High | G | Not used | Unfiltered |
| Moderate (default) | Medium | PG-13 | Unfiltered | Unfiltered |
| Off | Off | R | Unfiltered | Unfiltered |

## Troubleshooting

| Problem | Try this |
| --- | --- |
| No GIF button | Refresh the page, then try <kbd>Alt</kbd>+<kbd>G</kbd> inside a chat. In small pop-up chats on the Facebook home page, the button needs Facebook to be set to English. |
| <kbd>Alt</kbd>+<kbd>G</kbd> does nothing | Set the shortcut at `brave://extensions/shortcuts` or `chrome://extensions/shortcuts`. |
| "Rate limit reached" | Wait for the hourly limit to reset, or filter to another source. |
| Blank anime tiles, or "This source is busy" | OtakuGIFs limits how fast GIFs can be downloaded. Wait a few seconds, or turn off **Anime** in settings. |
| "API key was not accepted" | Copy the key again and select **Save and test**. |
| "Messenger did not accept the GIF" | Select **Copy link** and paste the link into the chat. |

## Privacy

Searches go directly from your browser to the GIF sources you turn on. Settings, keys, favorites and recent GIFs stay in your browser. See [PRIVACY.md](PRIVACY.md).

## Development

There is no build step. Edit the files, then reload the extension and refresh Messenger. The unit tests need Node.js 22 or later:

```sh
npm test
```

| File | Purpose |
| --- | --- |
| `src/content.js` | Finds the message box, adds the button, positions the panel and attaches the GIF |
| `src/picker.*` | The GIF panel, loaded in an iframe |
| `src/sources.js` | GIF sources, result parsing and stored settings |
| `src/options.*` | Settings page |
| `src/background.js` | Toolbar button and keyboard shortcut |

**How it works.** Meta's class names change often, so `content.js` finds the message box through its accessibility role and its place in the layout. The panel runs on the extension's own origin, which keeps searches and API keys away from the page. The chosen GIF is passed to `content.js`, which pastes it into the message box as a file and falls back to Messenger's file input.

**Adding a source.** Add an entry to `SOURCES` in `src/sources.js`, switch it on in `DEFAULTS.enabled`, add its credit name in `src/picker.js`, and add its domain to `host_permissions` in `manifest.json`.

## License

[MIT](LICENSE). Icons are covered in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). GIFs belong to their respective owners.

MessenGIF is an independent project. It is not affiliated with or endorsed by Meta, KLIPY, GIPHY, OtakuGIFs or Wikimedia.
