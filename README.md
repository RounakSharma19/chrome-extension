# Zenvora

**Capture. Edit. Export.**

Zenvora is a privacy-first Chrome extension for capturing webpages, editing screenshots, redacting sensitive details, and exporting polished results locally as PDF, PNG, or JPEG.

<details>
<summary>Contents</summary>

- [Features](#features)
- [How it works](#how-it-works)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Capture history](#local-capture-history)
- [Export options](#export-options)
- [Privacy and permissions](#privacy-and-permissions)
- [Third-party library](#third-party-library)
- [Install and run locally](#install-and-run-locally)
- [Automated checks](#automated-checks)
- [Package for Chrome Web Store](#package-for-chrome-web-store)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)

</details>

## Features

### Capture webpages

- **Full-page capture** — capture long webpages by scrolling through the page and collecting viewport images.
- **Visible-area capture** — capture the current visible browser viewport.
- **Selected-area capture** — draw a selection over the page and capture only that region.
- **Keyboard shortcuts** — start each capture mode without opening the popup.

### Edit screenshots

The built-in editor includes:

- Pen and highlighter.
- Arrows, lines, rectangles, and ellipses.
- Text annotations with configurable size, colour, and style.
- Blur and pixelate tools for redacting sensitive information.
- Crop and resize controls.
- Rotate left/right and horizontal/vertical flip.
- Quick-look filters, including monochrome, vintage, vivid, bright, and soft.
- Undo and redo.
- Light and dark editor themes.
- Copy the edited screenshot to the clipboard.

### Export

- Export as **PDF**, **PNG**, or **JPEG**.
- Configure JPEG quality from **40% to 100%**.
- Apply the optional dark-mode transformation to the exported image.
- Configure export filenames with `{title}`, `{date}`, and `{time}` tokens.
- Filenames are sanitized before download.

## How it works

1. Open a regular HTTP or HTTPS webpage.
2. Open Zenvora from the Chrome toolbar or use a keyboard shortcut.
3. Choose full-page, visible-area, or selected-area capture.
4. Annotate, crop, transform, or redact details in the editor.
5. Copy the result or export it as PDF, PNG, or JPEG.

The extension uses Chrome's temporary `activeTab` access model. It does not request persistent permission to read every website.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt + Shift + 1` | Capture the full webpage |
| `Alt + Shift + 2` | Capture the visible area |
| `Alt + Shift + 3` | Select an area to capture |

Shortcuts can be customized in Chrome at `chrome://extensions/shortcuts`. Chrome or another extension may already use a suggested key combination; in that case, choose a different shortcut on that page.

## Local capture history

Zenvora saves captures locally in the browser profile using **IndexedDB**.

From the popup or editor, open **History** to:

- Preview saved captures with thumbnails.
- Reopen a saved capture in the editor.
- Delete an individual capture.
- Clear all saved captures after confirmation.
- Review Zenvora's stored-history size and the browser's available storage estimate.

Capture data remains in the local browser profile. It is not uploaded to a Zenvora server.

## Export options

### Filename templates

The editor's filename template supports:

| Token | Replaced with |
| --- | --- |
| `{title}` | Captured page title |
| `{date}` | Current date (`YYYY-MM-DD`) |
| `{time}` | Current time (`HH-MM-SS`) |

Example template:

```text
{title}-{date}-{time}
```

The generated filename is cleaned of reserved filesystem characters and limited to a safe length.

### JPEG quality

Adjust JPEG output quality in the editor from **40%** (smaller file) to **100%** (higher quality). The setting is remembered when Chrome storage is available.

## Privacy and permissions

Zenvora is designed for local-first screenshot processing.

| Permission | Purpose |
| --- | --- |
| `activeTab` | Temporary access to the tab the user explicitly chose to capture. |
| `scripting` | Run the capture routine in that temporarily authorized tab. |
| `offscreen` | Process captured images and create export files outside the service worker. |
| `downloads` | Save the PDF, PNG, or JPEG file selected by the user. |
| `storage` | Remember capture, export, theme, filename, and JPEG-quality preferences. |
| `clipboardWrite` | Copy an edited screenshot when the user clicks **Copy image**. |

No host permissions are declared. Zenvora does not include screenshot uploads, analytics, tracking, or remotely hosted executable scripts. Saved screenshots are kept in the browser's local IndexedDB storage.

Chrome restricts extensions on certain pages, including `chrome://` pages and the Chrome Web Store. Local `file://` pages require the user to enable **Allow access to file URLs** on the extension's details page.

## Third-party library

PDF generation uses [jsPDF](https://github.com/parallax/jsPDF), bundled locally as `jspdf.umd.min.js`. It is not loaded from a CDN or downloaded at runtime.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and licence information.

## Install and run locally

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the repository directory (the directory containing `manifest.json`).
6. Open a normal HTTP or HTTPS webpage and use Zenvora.

To test local files, open the extension's **Details** page and explicitly enable **Allow access to file URLs**.

## Automated checks

The repository includes a dependency-free Node.js test suite using the built-in `node:test` runner.

Requirements: **Node.js 20 or later**.

Run the checks locally:

```bash
node --check background.js
node --check popup.js
node --check editor.js
node --check offscreen.js
node --check welcome.js
npm test
```

The GitHub Actions CI workflow validates JavaScript syntax, runs automated tests, checks the Manifest V3 configuration and required local assets, checks HTML for remotely hosted executable scripts, and creates a ZIP artifact.

Other repository workflows:

- **CodeQL** — scheduled and change-triggered JavaScript/TypeScript security analysis.
- **Release package** — validates the manifest version against a pushed `vX.Y.Z` tag and creates a downloadable extension ZIP.
- **Dependabot** — checks GitHub Actions dependencies monthly.

Automated tests and static analysis do not replace manually loading the extension in Chrome. Before a release, manually verify each capture mode, shortcut, editor operation, history action, export format, and restricted-page error handling.

## Package for Chrome Web Store

The CI workflow creates a ZIP artifact containing the extension files. You can also create a local package from the repository root:

```bash
mkdir -p dist
zip -r dist/zenvora-extension.zip . \
  -x '.git/*' '.github/*' 'docs/*' 'tests/*' 'dist/*' '*.md' '.gitignore' 'package.json'
```

Before uploading:

- Confirm `manifest.json` has the intended version.
- Confirm all manifest-referenced files and icons are in the archive.
- Confirm the extension's HTML loads only packaged local scripts.
- Load the ZIP's extracted contents as an unpacked extension and test it in Chrome.
- Review the privacy policy and third-party notices.

The tagged release workflow creates a ZIP artifact; it does not automatically publish to the Chrome Web Store or create a GitHub Release.

## Project structure

```text
.
├── .github/
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci.yml
│       ├── codeql.yml
│       └── release-package.yml
├── docs/
│   ├── V1.2.0-PLAN.md\n│   └── V1.3.0-PLAN.md
├── icons/
├── tests/
│   ├── background.test.js
│   ├── extension.test.js
│   ├── history.test.js
│   └── offscreen.test.js
├── background.js
├── capture-history.js
├── editor.html
├── editor.css
├── editor.js
├── history.html
├── history.css
├── history.js
├── manifest.json
├── offscreen.html
├── offscreen.js
├── popup.html
├── popup-card.html
├── popup.js
├── welcome.html
├── welcome-sections.html
├── welcome.js
└── jspdf.umd.min.js
```

## Roadmap

| Version | Planned focus |
| --- | --- |
| **1.2.0** | Capture workflow improvements, keyboard shortcuts, preferences, local history, and export controls |
| **1.3.0** | Advanced annotation capabilities: editable annotation objects, selection, movement, resizing, duplication, deletion, and precise styling |
| **1.4.0** | Screenshot collections, tags, and comparison |
| **1.5.0** | Screen recording |
| **Later** | Evaluate additional sharing and AI-assisted workflows while preserving the local-first privacy model |

See [docs/V1.2.0-PLAN.md](docs/V1.2.0-PLAN.md) for the v1.2.0 scope and verification checklist.

## Support

For questions or feedback, contact **rounaksharma808@gmail.com**.
