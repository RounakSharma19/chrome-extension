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
  assert.match(html, /id="confirm-dialog"/);
  assert.match(script, /askConfirmation\(/);
  assert.doesNotMatch(script, /\bconfirm\(/);
});

test("editor integrates history restore, automatic local date/time filenames and JPEG quality", () => {
  const html = read("editor.html");
  const js = read("editor.js");
  assert.ok(html.includes('src="capture-history.js"'));
  assert.ok(html.includes('id="open-history"'));
  assert.ok(html.includes('id="filename-template"'));
  assert.ok(html.includes("Your device date and time are added automatically"));
  assert.ok(html.includes('id="jpeg-quality"'));
  assert.ok(js.includes("ZenvoraHistory.get"));
  assert.ok(js.includes("ZenvoraHistory.save"));
  assert.ok(js.includes("URLSearchParams(location.search)"));
  assert.ok(js.includes("getFullYear"));
  assert.ok(js.includes("getHours"));
  assert.ok(js.includes("canvasToDataUrlAsync"));
  assert.ok(js.includes("jpegQuality:quality"));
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

test("individual history deletion requires explicit permanent-delete confirmation", () => {
  const script = read("history.js");
  assert.ok(script.includes("Delete this capture?"));
  assert.ok(script.includes("await askConfirmation("));
  assert.ok(script.includes("if(!confirmed)return"));
  assert.ok(script.includes("ZenvoraHistory.remove(record.id)"));
});

test("text annotations can be cleared and repositioned after placement", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  assert.ok(html.includes('id="clear-text"'));
  assert.ok(html.includes('data-tool="underline"'));
  assert.ok(html.includes('data-tool="number"'));
  assert.ok(script.includes('$("clear-text").addEventListener("click"'));
  assert.ok(script.includes("function drawActiveText()"));
  assert.ok(script.includes("textDrag={point:p,origin:{x:activeText.x,y:activeText.y}}"));
  assert.ok(script.includes('setStatus("Text added. Select the Text tool and drag the text to reposition it.")'));
});

test("history deletion and clear-all use an in-page confirmation dialog", () => {
  const html = read("history.html");
  const script = read("history.js");
  const css = read("history.css");
  assert.ok(html.includes('id="confirm-dialog"'));
  assert.ok(html.includes('role="dialog"'));
  assert.ok(script.includes("function askConfirmation("));
  assert.ok(script.includes("await askConfirmation("));
  assert.ok(!script.includes("confirm("));
  assert.ok(css.includes(".confirm-backdrop"));
});

test("annotation toolbar exposes ten additional implemented drawing tools", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  for (const tool of ["dashed","dotted","doubleArrow","triangle","diamond","star","check","cross","speech","cloud"]) {
    assert.ok(html.includes('data-tool="' + tool + '"'), "Missing toolbar tool: " + tool);
    assert.ok(script.includes('tool==="' + tool + '"'), "Missing drawing implementation: " + tool);
  }
  assert.ok(script.includes('["arrow","line","rect","ellipse","underline","dashed","dotted","doubleArrow","triangle","diamond","star","check","cross","speech","cloud"]'));
});

test("quick looks include expanded presets and restore the unfiltered base image", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  for (const label of ["Original","Mono","Vintage","Vivid","Bright","Soft","Warm","Cool","Fade","Dramatic","Film","Invert"]) {
    assert.ok(html.includes(">" + label + "</button>"), "Missing quick look: " + label);
  }
  assert.ok(script.includes("let cropRect=null"));
  assert.ok(script.includes("lookBase"));
  assert.ok(script.includes('if(button.dataset.filter==="none")'));
  assert.ok(script.includes("snapshot(false)"));
});

test("transform controls expose rotation and scaling actions", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  for (const id of ["rotate-180","scale-50","scale-125","scale-200"]) assert.ok(html.includes('id="' + id + '"'));
  for (const kind of ["rotate180","scale50","scale125","scale200"]) assert.ok(script.includes('kind==="' + kind + '"'));
  assert.ok(script.includes("30000000"));
});

test("welcome page includes refreshed product sections and responsive design", () => {
  const html = read("welcome.html");
  const sections = read("welcome-sections.html");
  assert.ok(sections.includes("Your screen."));
  assert.ok(sections.includes("trust-strip"));
  assert.ok(sections.includes("Flexible annotations"));
  assert.ok(sections.includes("Questions, answered."));
  assert.ok(html.includes(".trust-strip"));
  assert.ok(html.includes("@media(max-width:600px)"));
});
