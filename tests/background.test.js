const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../background.js"), "utf8");

function createHarness(overrides = {}) {
  const listeners = { command: null, message: null, installed: null };
  const calls = { query: [], executeScript: [], sent: [], notifications: [] };
  const chrome = {
    commands: { onCommand: { addListener(fn) { listeners.command = fn; } } },
    runtime: {
      onInstalled: { addListener(fn) { listeners.installed = fn; } },
      onMessage: { addListener(fn) { listeners.message = fn; } },
      getURL: (file) => `chrome-extension://test/${file}`,
      sendMessage: async (message) => { calls.sent.push(message); },
      lastError: null
    },
    tabs: {
      query: async (query) => { calls.query.push(query); return [overrides.tab || { id: 7, url: "https://example.com", title: "Example", windowId: 2 }]; },
      get: async (id) => ({ id, windowId: 2 }),
      create: async () => ({ id: 99 }),
      captureVisibleTab: async () => "data:image/png;base64,test"
    },
    storage: { sync: { get: async () => overrides.preferences || { exportFormat: "png", darkMode: true } } },
    scripting: { executeScript: async (options) => { calls.executeScript.push(options); } },
    offscreen: { hasDocument: async () => true, createDocument: async () => {} },
    downloads: { download: (_options, callback) => callback(1) }
  };
  const context = vm.createContext({ chrome, console, Promise, setTimeout, clearTimeout, Error, Number, Array, Object, String, Math, RegExp });
  vm.runInContext(source, context, { filename: "background.js" });
  return { context, listeners, calls };
}

test("unknown keyboard commands are ignored", async () => {
  const h = createHarness();
  await h.listeners.command("unknown-command");
  assert.equal(h.calls.query.length, 0);
});

test("full-page shortcut targets only the active tab", async () => {
  const h = createHarness();
  await h.listeners.command("capture-full-page");
  assert.deepEqual(h.calls.query[0], { active: true, currentWindow: true });
  assert.equal(h.calls.executeScript.length, 1);
  assert.equal(h.calls.executeScript[0].target.tabId, 7);
  assert.equal(typeof h.calls.executeScript[0].func, "function");
});

test("shortcut refuses protected Chrome pages", async () => {
  const h = createHarness({ tab: { id: 7, url: "chrome://settings", title: "Settings" } });
  await h.listeners.command("capture-visible-area");
  assert.equal(h.calls.executeScript.length, 0);
  assert.ok(h.calls.sent.some((message) => message.type === "CAPTURE_ERROR"));
});

test("shortcut refuses file URLs without host permission", async () => {
  const h = createHarness({ tab: { id: 7, url: "file:///tmp/report.html", title: "Report" } });
  await h.listeners.command("capture-selected-area");
  assert.equal(h.calls.executeScript.length, 0);
  assert.ok(h.calls.sent.some((message) => message.type === "CAPTURE_ERROR"));
});

test("keyboard shortcut falls back to PDF for invalid saved export format", async () => {
  const h = createHarness({ preferences: { exportFormat: "exe", darkMode: false } });
  await h.listeners.command("capture-full-page");
  assert.equal(h.calls.executeScript.length, 1);
});

test("START_CAPTURE rejects invalid tab identifiers", async () => {
  const h = createHarness();
  let response;
  await h.listeners.message({ type: "START_CAPTURE", tabId: "invalid" }, {}, (value) => { response = value; });
  assert.equal(response.ok, false);
  assert.match(response.error, /active tab/i);
});

test("START_CAPTURE executes the selection function for selection mode", async () => {
  const h = createHarness();
  let response;
  await h.listeners.message({ type: "START_CAPTURE", tabId: 12, mode: "selection" }, {}, (value) => { response = value; });
  assert.equal(response.ok, true);
  assert.equal(h.calls.executeScript[0].target.tabId, 12);
});

test("EDITOR_READY returns and clears pending capture", () => {
  const h = createHarness();
  h.context.pendingEditorCapture = { images: ["capture"], isSelection: false };
  let response;
  h.listeners.message({ type: "EDITOR_READY" }, {}, (value) => { response = value; });
  assert.equal(response.capture.images[0], "capture");
  assert.equal(h.context.pendingEditorCapture, null);
});

test("CAPTURE_VIEWPORT handles missing sender tab safely", () => {
  const h = createHarness();
  let response = "unset";
  const keepAlive = h.listeners.message({ type: "CAPTURE_VIEWPORT" }, {}, (value) => { response = value; });
  assert.equal(response, null);
  assert.equal(keepAlive, false);
});
