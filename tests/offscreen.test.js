const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../offscreen.js"), "utf8");

function createHarness() {
  const messages = [];
  const chrome = { runtime: { onMessage: { addListener(fn) { this.listener = fn; } }, sendMessage: async (message) => messages.push(message) } };
  const context = vm.createContext({
    chrome, console, globalThis: { jspdf: {} }, OffscreenCanvas: class OffscreenCanvas { constructor(width, height) { this.width = width; this.height = height; } getContext() { return { drawImage() {}, filter: "none" }; } },
    URL, setTimeout, fetch: async () => ({ ok: true, blob: async () => ({}) }), createImageBitmap: async () => ({ width: 4, height: 4, close() {} }),
    FileReader: class FileReader {}
  });
  vm.runInContext(source, context, { filename: "offscreen.js" });
  return { context, messages };
}

test("filename sanitization removes reserved characters and trailing dots", () => {
  const h = createHarness();
  assert.equal(h.context.sanitizeFilename('Quarter: "final"/report?.'), "Quarter finalreport");
});

test("filename sanitization uses a safe fallback for empty names", () => {
  const h = createHarness();
  assert.equal(h.context.sanitizeFilename("...   "), "capture");
  assert.equal(h.context.sanitizeFilename(null), "capture");
});

test("filename sanitization limits names to 80 characters", () => {
  const h = createHarness();
  assert.equal(h.context.sanitizeFilename("x".repeat(100)).length, 80);
});

test("exportCapture rejects empty image arrays and reports an export error", async () => {
  const h = createHarness();
  await h.context.exportCapture({ images: [], format: "png" });
  assert.equal(h.messages.length, 1);
  assert.equal(h.messages[0].type, "EXPORT_ERROR");
  assert.match(h.messages[0].message, /No screenshot images/);
});

test("exportCapture rejects unsupported formats", async () => {
  const h = createHarness();
  await h.context.exportCapture({ images: ["data:image/png;base64,test"], format: "bmp" });
  assert.equal(h.messages[0].type, "EXPORT_ERROR");
  assert.match(h.messages[0].message, /not supported/i);
});
