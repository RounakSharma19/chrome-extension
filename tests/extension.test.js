const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("Manifest is valid Chrome Manifest V3 for Zenvora 1.3.0", () => {
  const manifest = JSON.parse(read("manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, "Zenvora");
  assert.equal(manifest.version, "1.3.0");
  assert.equal(manifest.background.service_worker, "background.js");
  assert.equal(manifest.action.default_popup, "popup.html");
});

test("manifest permissions and keyboard commands are declared", () => {
  const manifest = JSON.parse(read("manifest.json"));
  for (const permission of ["activeTab", "scripting", "offscreen", "downloads", "storage"]) {
    assert.ok(manifest.permissions.includes(permission), `Missing permission: ${permission}`);
  }
  assert.deepEqual(Object.keys(manifest.commands).sort(), [
    "capture-full-page", "capture-selected-area", "capture-visible-area"
  ]);
  assert.equal(manifest.commands["capture-full-page"].suggested_key.default, "Alt+Shift+1");
  assert.equal(manifest.commands["capture-visible-area"].suggested_key.default, "Alt+Shift+2");
  assert.equal(manifest.commands["capture-selected-area"].suggested_key.default, "Alt+Shift+3");
});

test("all extension JavaScript files parse without syntax errors", () => {
  const files = ["background.js", "popup.js", "editor.js", "annotation-model.js", "offscreen.js", "welcome.js"];
  for (const file of files) {
    assert.doesNotThrow(() => new vm.Script(read(file), { filename: file }), file);
  }
});

test("popup document loads its script and includes all capture controls", () => {
  const html = read("popup.html");
  const card = read("popup-card.html");
  assert.match(html, /<script src="popup\.js"><\/script>/);
  for (const id of ["card-root", "themeToggle"]) assert.match(html, new RegExp(`id=["']${id}["']`));
  for (const id of ["mode", "format", "darkMode", "start", "status", "bar"]) {
    assert.match(card, new RegExp(`id=["']${id}["']`), `Missing popup control: ${id}`);
  }
  for (const mode of ["full", "visible", "selection"]) assert.match(card, new RegExp(`data-mode=["']${mode}["']`));
  for (const format of ["pdf", "png", "jpeg"]) assert.match(card, new RegExp(`data-format=["']${format}["']`));
});

test("editor document provides the DOM hooks used by editor.js", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  assert.match(html, /<script src="editor\.js"><\/script>/);
  assert.match(html, /href="editor\.css"/);
  const referencedIds = [...script.matchAll(/\$\(["']([^"']+)["']\)/g)].map((match) => match[1]);
  for (const id of new Set(referencedIds)) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `editor.html is missing #${id}`);
  }
});

test("editor exposes annotation, history, transform and export handlers", () => {
  const script = read("editor.js");
  for (const feature of [
    "snapshot()", "syncHistory()", "restore(", "setTool(", "applyBlur(",
    "applyPixelate(", "apply-text", "apply-resize", "transformImage(",
    "EDITOR_READY", "EDITOR_EXPORT", "compositeCanvas().toBlob", "navigator.clipboard.write"
  ]) assert.ok(script.includes(feature), `Missing editor behavior: ${feature}`);
});

test("offscreen document loads bundled PDF library before export logic", () => {
  const html = read("offscreen.html");
  assert.match(html, /src="jspdf\.umd\.min\.js"/);
  assert.match(html, /src="offscreen\.js"/);
  assert.ok(html.indexOf("jspdf.umd.min.js") < html.indexOf("offscreen.js"));
});

test("offscreen export supports PDF, PNG and JPEG and validates input", () => {
  const script = read("offscreen.js");
  for (const format of ['"pdf"', '"png"', '"jpeg"']) assert.ok(script.includes(format));
  for (const helper of ["exportCapture", "cropSelection", "decodeImage", "exportPdf", "exportImage", "sanitizeFilename"]) {
    assert.match(script, new RegExp(`function ${helper}\\b|async function ${helper}\\b`));
  }
  assert.match(script, /No screenshot images were received/);
  assert.match(script, /The selected export format is not supported/);
});

test("welcome page wires its local script and content sections", () => {
  const html = read("welcome.html");
  const sections = read("welcome-sections.html");
  const script = read("welcome.js");
  assert.match(html, /<script src="welcome\.js"><\/script>/);
  assert.match(script, /welcome-sections\.html/);
  for (const id of ["welcome-root", "themeToggle", "sendFeedback", "feedback", "feedbackStatus"]) {
    assert.ok((html + sections).includes(`id="${id}"`) || id === "welcome-root", `Missing welcome UI hook: ${id}`);
  }
  assert.match(script, /encodeURIComponent/);
  assert.match(script, /Please write your feedback first/);
});

test("all manifest-referenced local files and icon assets exist", () => {
  const manifest = JSON.parse(read("manifest.json"));
  const files = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    "offscreen.html", "offscreen.js", "editor.html", "editor.css", "editor.js", "annotation-model.js",
    "popup.js", "popup-card.html", "welcome.html", "welcome.js", "welcome-sections.html",
    "jspdf.umd.min.js", ...Object.values(manifest.icons)
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `Missing file: ${file}`);
});

test("extension HTML references only packaged local executable scripts", () => {
  const htmlFiles = ["popup.html", "editor.html", "offscreen.html", "welcome.html"];
  for (const file of htmlFiles) {
    const html = read(file);
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map((match) => match[1]);
    for (const src of scripts) {
      assert.ok(!/^https?:\/\//i.test(src), `${file} references remote script ${src}`);
      assert.ok(fs.existsSync(path.join(root, src)), `${file} references missing script ${src}`);
    }
  }
});

test("editor stylesheet contains theme, layout and responsive rules", () => {
  const css = read("editor.css");
  assert.match(css, /body\[data-theme=dark\]/);
  assert.match(css, /\.workspace/);
  assert.match(css, /\.tools/);
  assert.match(css, /@media/);
});

test("annotation object model supports CRUD, hit testing, duplication and undo/redo", () => {
  const sandbox = {};
  vm.runInNewContext(read("annotation-model.js"), sandbox);
  const Store = sandbox.ZenvoraAnnotations.AnnotationStore;
  const store = new Store();
  const first = store.add({ type: "text", x: 10, y: 20, width: 80, height: 24, text: "Hello" });
  assert.equal(store.hitTest(20, 25).id, first.id);
  store.move(first.id, 5, 7);
  assert.equal(store.get(first.id).x, 15);
  assert.equal(store.get(first.id).y, 27);
  store.resize(first.id, 120, 32);
  assert.equal(store.get(first.id).width, 120);
  const duplicate = store.duplicate(first.id);
  assert.notEqual(duplicate.id, first.id);
  assert.equal(duplicate.x, 27);
  assert.equal(store.remove(first.id), true);
  assert.equal(store.get(first.id), null);
  assert.equal(store.undo(), true);
  assert.ok(store.get(first.id));
  assert.equal(store.redo(), true);
  assert.equal(store.get(first.id), null);
});

test("annotation model supports multi-select, locking, groups, ordering and clipboard", () => {
  const sandbox = {};
  vm.runInNewContext(read("annotation-model.js"), sandbox);
  const store = new sandbox.ZenvoraAnnotations.AnnotationStore();
  const first = store.add({ type: "rect", x: 10, y: 10, width: 30, height: 20 });
  const second = store.add({ type: "ellipse", x: 60, y: 20, width: 20, height: 20 });
  store.selectMany([first.id, second.id]);
  assert.equal(store.selectedItems().length, 2);
  assert.equal(store.moveMany([first.id, second.id], 5, 7).length, 2);
  assert.equal(store.get(first.id).x, 15);
  assert.equal(store.setLocked([first.id], true), 1);
  assert.equal(store.move(first.id, 100, 100), null);
  assert.equal(store.remove(first.id), false);
  assert.equal(store.setLocked([first.id], false), 1);
  const groupId = store.group([first.id, second.id]);
  assert.ok(groupId);
  assert.equal(store.ungroup(groupId), 2);
  assert.equal(store.copy([first.id, second.id]), 2);
  const pasted = store.paste();
  assert.equal(pasted.length, 2);
  assert.notEqual(pasted[0].id, first.id);
  assert.equal(store.reorder(first.id, "front"), true);
  assert.equal(store.removeMany([first.id, second.id]), 2);
  assert.equal(store.undo(), true);
  assert.equal(store.list().length, 4);
});

test("editor wires model-backed annotation selection and export compositing", () => {
  const html = read("editor.html");
  const script = read("editor.js");
  const css = read("editor.css");
  assert.match(html, /data-tool="select"/);
  assert.match(script, /new ZenvoraAnnotations\.AnnotationStore\(\)/);
  assert.match(script, /function renderAnnotations\(/);
  assert.match(script, /function compositeCanvas\(/);
  assert.match(script, /tool==="select"/);
  assert.match(script, /annotationStore\.removeMany/);
  assert.match(script, /annotationStore\.duplicateMany/);
  assert.match(script, /compositeCanvas\(\),mime,quality/);
  assert.match(css, /\.annotation-overlay/);
});


test("annotation drag transactions create one undo step and support cancellation", () => {
  const sandbox = {};
  vm.runInNewContext(read("annotation-model.js"), sandbox);
  const store = new sandbox.ZenvoraAnnotations.AnnotationStore();
  const first = store.add({ type: "rect", x: 10, y: 10, width: 30, height: 20 });
  store.beginTransaction();
  store.moveManyTransient([first.id], 3, 4);
  store.moveManyTransient([first.id], 5, 6);
  store.updateTransient(first.id, { width: 60 });
  assert.equal(store.get(first.id).x, 18);
  assert.equal(store.get(first.id).y, 20);
  assert.equal(store.get(first.id).width, 60);
  assert.equal(store.commitTransaction(), true);
  assert.equal(store.undo(), true);
  assert.equal(store.get(first.id).x, 10);
  assert.equal(store.get(first.id).width, 30);
  assert.equal(store.redo(), true);
  assert.equal(store.get(first.id).x, 18);
  store.beginTransaction();
  store.moveManyTransient([first.id], 100, 100);
  assert.equal(store.cancelTransaction(), true);
  assert.equal(store.get(first.id).x, 18);
  assert.equal(store.get(first.id).y, 20);
});
