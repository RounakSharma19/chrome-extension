# Zenvora

A Manifest V3 Chrome extension for capturing webpages, editing screenshots with annotations and redaction, and exporting results as PDF, PNG, or JPEG.

## Features

- Screenshot editor with pen, highlighter, arrows, rectangles, ellipses, and text annotations.
- Copy edited screenshots to the clipboard.
- Manual blur tool for hiding sensitive regions.
- Crop screenshots before export.
- Undo and redo editing actions.
- Full-page capture using user-initiated scrolling and viewport captures.
- Visible viewport capture.
- User-selected region capture.
- PDF, PNG, and JPEG exports.
- Optional dark-mode transformation applied only to the exported image.
- Saved capture mode, export format, dark-mode, filename-template, and JPEG-quality preferences.
- Local IndexedDB capture history with thumbnails, reopen-in-editor, individual deletion, clear-all, and storage usage.
- Keyboard shortcuts for full-page, visible-area, and selected-area capture.
- Local processing: captures are not uploaded to a remote service.

## Privacy and permissions

The extension uses the `activeTab` permission. Chrome grants temporary access to the active tab after the user invokes the extension action and opens its popup. The extension does not request persistent access to all websites.

| Permission | Purpose |
| --- | --- |
| `activeTab` | Temporary access to the tab the user explicitly chose to capture. |
| `scripting` | Run the capture routine in that temporarily authorized tab. |
| `offscreen` | Process captured images and create export files outside the service worker. |
| `downloads` | Save the PDF, PNG, or JPEG file selected by the user. |
| `storage` | Remember capture mode, export format, theme, and dark-mode export preferences. |
| `clipboardWrite` | Copy an edited screenshot to the clipboard when the user clicks Copy image. |

No host permissions are declared. There are no remotely hosted scripts, analytics, tracking, or upload endpoints.

## Third-party library

PDF creation uses [jsPDF](https://github.com/parallax/jsPDF), bundled locally as `jspdf.umd.min.js`. The library is not loaded from a CDN or downloaded at runtime. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and licence information.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+1` | Capture full webpage |
| `Alt+Shift+2` | Capture visible area |
| `Alt+Shift+3` | Select an area to capture |

Chrome may let users customize these shortcuts at `chrome://extensions/shortcuts`.

## Local capture history and export options

Every completed editor capture is saved locally in the browser profile. Open **History** from the popup or editor to preview, reopen, or delete captures, clear the history, and review its storage usage. History uses IndexedDB; screenshots are not uploaded.

The editor supports filename templates using `{title}`, `{date}`, and `{time}` tokens. JPEG quality is adjustable from 40% to 100%. These preferences are saved with Chrome sync storage when available; safe defaults are used for the current session if preference storage is unavailable.

## Development and local testing

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the repository directory.
5. Open a normal HTTP or HTTPS webpage, click the extension icon, choose a capture mode and export format, and start the capture.

Test all three capture modes and all three export formats before packaging a release. Also test a long page, a page with an inner scroll container, and a page on which Chrome disallows extensions (for example, `chrome://` pages). The latter should fail gracefully because Chrome restricts injection into privileged pages.

## Packaging for the Chrome Web Store

Upload a ZIP containing the extension files at the root of the archive. Do not include repository-only files such as `.git/`, editor settings, or development notes. Verify that the archive contains:

- `manifest.json`
- `background.js`
- `offscreen.html` and `offscreen.js`
- `popup.html`, `popup.js`, and `popup-card.html`
- `editor.html`, `editor.css`, and `editor.js`
- `welcome.html`, `welcome.js`, and `welcome-sections.html`
- `jspdf.umd.min.js`
- `icons/`

Check that all manifest paths exist in the ZIP and that the ZIP contains no scripts fetched from a CDN.

## Support

Email: rounaksharma808@gmail.com
