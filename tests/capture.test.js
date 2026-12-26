const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("full-page capture prefers the document scroller before nested panels", () => {
  const background = read("background.js");
  assert.match(background, /const rootScroller = document\.scrollingElement \|\| document\.documentElement/);
  assert.match(background, /if \(rootCanScroll\) return rootScroller/);
});

test("full-page viewport frames use compressed JPEG while visible and selection capture retain PNG", () => {
  const background = read("background.js");
  assert.match(background, /message\.format === "jpeg" \? \{ format: "jpeg", quality: 88 \} : \{ format: "png" \}/);
  assert.match(background, /type: "CAPTURE_VIEWPORT", format: "jpeg"/);
  assert.match(background, /captureVisibleTab\(tab\.windowId, \{ format: "png" \}\)/);
});

test("large full-page captures are downscaled safely instead of opening a blank editor", () => {
  const editor = read("editor.js");
  assert.match(editor, /const maxPixels=30000000/);
  assert.match(editor, /Math\.sqrt\(maxPixels\/\(sourceWidth\*sourceHeight\)\)/);
  assert.match(editor, /It was automatically scaled to fit the editor's 30-megapixel limit/);
  assert.doesNotMatch(editor, /if\(width\*height>30000000\)throw new Error/);
});

test("capture errors and empty responses are reported in the editor", () => {
  const editor = read("editor.js");
  assert.match(editor, /if\(!sources\.length\)\{setStatus\("No screenshot data was received\."/);
  assert.match(editor, /\.catch\(error=>setStatus\(error\.message\|\|"The screenshot could not be loaded\."/);
});
