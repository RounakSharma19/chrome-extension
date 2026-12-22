# Privacy Policy – Zenvora

**Last updated:** December 19, 2026

Zenvora processes screenshots locally in the user's browser. It does not send captured webpage content, screenshots, browsing history, or personal information to the developer or to any analytics or advertising service.

## Information accessed and processed

When the user explicitly opens the extension and starts a capture, the extension temporarily accesses the active tab to capture the visible viewport and, for full-page capture, scroll the page between viewport captures. The resulting image data is processed locally to create the requested PDF, PNG, or JPEG file.

The extension stores only the user's dark-mode preference using Chrome's extension storage. The preference is not transmitted off the device.

## Information sharing and transmission

The extension does not operate a backend service and does not upload page content, screenshots, or export files. It does not use analytics, advertising, tracking, or remote code execution. The PDF library is bundled with the extension and runs locally.

## Permissions

- **activeTab:** grants temporary access to the current tab after the user invokes Zenvora, allowing the requested screenshot capture without persistent access to all websites.
- **scripting:** runs the capture routine in the temporarily authorized active tab.
- **offscreen:** process images and generate export files using local browser APIs.
- **downloads:** save the file the user requested.
- **storage:** save the dark-mode preference locally in Chrome extension storage.

Zenvora does not request broad or persistent host permissions. It relies on Chrome's temporary `activeTab` permission, which is granted after the user invokes the extension, to access the selected tab for the requested capture.

## User control

Capture begins only after the user opens the extension and selects **Start Capture**. The user chooses the output format and can close the popup or navigate away to stop using the feature.

## Contact

For privacy questions, contact:

rounaksharma808@gmail.com
