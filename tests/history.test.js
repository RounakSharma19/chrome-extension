const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("capture history is local IndexedDB storage with CRUD and usage APIs", () => {
  const source = read("capture-history.js");
  for (const token of ['indexedDB.open', '"zenvora-local-history"', 'createObjectStore', 'async function save(', 'async function get(', 'async function list(', 'function remove(', 'function clear(', 'async function usage(']) {
    assert.ok(source.includes(token), "Missing history API: " + token);
  }
  assert.match(source, /image\?\.size/);
  assert.match(source, /thumbnail\?\.size/);
});

test("history page loads local history module and exposes management controls", () => {
  const html = read("history.html");
  const script = read("history.js");
  assert.match(html, /src="capture-history\.js"/);
  assert.match(html, /src="history\.js"/);
  for (const id of ["captures", "usage", "clear", "refresh", "status"]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(script, /ZenvoraHistory\.list/);
  assert.match(script, /ZenvoraHistory\.remove/);
  assert.match(script, /ZenvoraHistory\.clear/);
  assert.match(script, /Open in editor/);
  assert.match(script, /historyId=/);
  assert.match(script, /confirm\(/);
});

test("editor integrates history restore, automatic local date/time filenames and JPEG quality", () => {
  const html = read("editor.html");
  const js = read("editor.js");
  assert.match(html, /capture-history\\.js/);
  assert.match(html, /id="open-history"/);
  assert.match(html, /id="filename-template"/);
  assert.match(html, /Your device date and time are added automatically/);
  assert.match(html, /id="jpeg-quality"/);
  assert.match(js, /ZenvoraHistory\\.get/);
  assert.match(js, /ZenvoraHistory\\.save/);
  assert.match(js, /URLSearchParams\\(location\\.search\\)/);
  assert.match(js, /getFullYear/);
  assert.match(js, /getHours/);
  assert.match(js, /canvasToDataUrlAsync/);
  assert.match(js, /jpegQuality:quality/);
});

test("popup exposes capture history without adding host permissions", () => {
  const card = read("popup-card.html");
  const popup = read("popup.js");
  const popupHtml = read("popup.html");
  const manifest = JSON.parse(read("manifest.json"));
  assert.doesNotMatch(card, /id="open-history"/);
  assert.match(popupHtml, /id="open-history"/);
  assert.match(popup, /history\.html/);
  assert.ok(!manifest.permissions.includes("unlimitedStorage"));
  assert.ok(!manifest.permissions.includes("tabs"));
});

test("JPEG quality is clamped before canvas encoding", () => {
  const source = read("offscreen.js");
  assert.match(source, /Math\.max\(0\.4, Math\.min\(1, jpegQuality\)\)/);
});
