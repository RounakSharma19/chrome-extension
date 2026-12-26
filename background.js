
// Keyboard shortcuts are handled by Chrome's commands API. The shortcut itself
// is an explicit user gesture, so capture still targets only the active tab.
chrome.commands.onCommand.addListener(async (command) => {
  const modes = {
    "capture-full-page": "full",
    "capture-visible-area": "visible",
    "capture-selected-area": "selection"
  };
  const mode = modes[command];
  if (!mode) return;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab is available.");
    const pageUrl = tab.url || "";
    if (/^(chrome|edge|about|devtools|chrome-extension):/i.test(pageUrl)) {
      throw new Error("Chrome protects this page from extensions. Open a regular website and try again.");
    }
    if (pageUrl.startsWith("file:")) {
      throw new Error("Enable Allow access to file URLs in Zenvora's extension details to capture local files.");
    }

    const preferences = await chrome.storage.sync.get(["exportFormat", "darkMode"]);
    const response = await new Promise((resolve) => {
      void startCapture({
        tabId: tab.id,
        title: tab.title || "capture",
        format: ["pdf", "png", "jpeg"].includes(preferences.exportFormat) ? preferences.exportFormat : "pdf",
        mode,
        darkMode: preferences.darkMode === true
      }, resolve);
    });
    if (!response?.ok) throw new Error(response?.error || "Capture could not start.");
  } catch (error) {
    notifyCaptureError(error instanceof Error ? error.message : "The keyboard shortcut could not start capture.");
  }
});

// Open the welcome page once, after a fresh installation.
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
    return;
  }

  if (details.reason === "update") {
    const updateNotice = {
      fromVersion: details.previousVersion || "an earlier version",
      toVersion: chrome.runtime.getManifest().version,
      updatedAt: Date.now()
    };
    // Keep the notice until the user dismisses it in the popup. This avoids
    // opening an unsolicited tab while still making the update visible.
    void chrome.storage.local.set({ zenvoraPendingUpdate: updateNotice }).catch(() => {});
  }
});

let cancelled = false;
let pendingEditorCapture = null;
let editorReadyResolve = null;
let activeExport = {
  title: "capture",
  format: "pdf",
  darkMode: false
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "EDITOR_READY") {
    sendResponse({ capture: pendingEditorCapture });
    pendingEditorCapture = null;
    if (editorReadyResolve) {
      editorReadyResolve();
      editorReadyResolve = null;
    }
    return false;
  }

  if (message.type === "EDITOR_EXPORT") {
    activeExport = {
      ...activeExport,
      title: message.title || activeExport.title,
      format: ["pdf", "png", "jpeg"].includes(message.format) ? message.format : activeExport.format,
      jpegQuality: Number.isFinite(message.jpegQuality) ? Math.max(0.4, Math.min(1, message.jpegQuality)) : activeExport.jpegQuality || 0.95
    };
    void openOffscreen([message.image], false).then(() => sendResponse({ ok: true })).catch((error) => {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "Export could not start." });
    });
    return true;
  }

  if (message.type === "START_CAPTURE") {
    void startCapture(message, sendResponse);
    return true;
  }

  if (message.type === "IS_CANCELLED") {
    sendResponse(cancelled);
    return false;
  }

  if (message.type === "CAPTURE_VIEWPORT") {
    if (sender.tab?.windowId === undefined) {
      sendResponse(null);
      return false;
    }

    const captureWindow = sender.tab.windowId;
    const captureOptions = message.format === "jpeg" ? { format: "jpeg", quality: 88 } : { format: "png" };
    chrome.tabs.captureVisibleTab(captureWindow, captureOptions, (image) => {
      if (!chrome.runtime.lastError && image) {
        sendResponse(image);
        return;
      }
      if (message.format !== "jpeg") {
        sendResponse(null);
        return;
      }
      // Some browser/page combinations reject JPEG capture; retry losslessly.
      chrome.tabs.captureVisibleTab(captureWindow, { format: "png" }, (fallbackImage) => {
        sendResponse(chrome.runtime.lastError ? null : fallbackImage || null);
      });
    });
    return true;
  }

  if (message.type === "SELECTION_DONE") {
    if (sender.tab?.windowId === undefined) {
      sendResponse({ ok: false, error: "The active browser tab is unavailable." });
      return false;
    }
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" }, async (image) => {
      if (chrome.runtime.lastError || !image) {
        const error = "Chrome could not capture the selected area.";
        notifyCaptureError(error);
        sendResponse({ ok: false, error });
        return;
      }
      try {
        await openEditor([{ img: image, rect: message.rect }], true);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : "The editor could not be opened." });
      }
    });
    return true;
  }

  if (message.type === "PROGRESS") {
    chrome.runtime.sendMessage(message).catch(() => {});
    return false;
  }

  if (message.type === "CAPTURE_COMPLETE") {
    void openEditor(message.images, false).then(() => sendResponse({ ok: true })).catch((error) => {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : "The editor could not be opened." });
    });
    return true;
  }

  if (message.type === "DOWNLOAD") {
    chrome.downloads.download({
      url: message.url,
      filename: message.filename,
      saveAs: true
    }, (downloadId) => {
      if (chrome.runtime.lastError || downloadId === undefined) {
        sendResponse({
          ok: false,
          error: chrome.runtime.lastError?.message || "Download could not be started."
        });
        return;
      }
      sendResponse({ ok: true, downloadId });
      chrome.runtime.sendMessage({ type: "DOWNLOAD_COMPLETE" }).catch(() => {});
    });
    return true;
  }

  if (message.type === "EXPORT_ERROR" || message.type === "CAPTURE_ERROR") {
    notifyCaptureError(message.message || "The capture could not be completed.");
    return false;
  }

  return false;
});

async function startCapture(message, sendResponse) {
  const tabId = Number(message.tabId);

  if (!Number.isInteger(tabId) || tabId < 0) {
    sendResponse({ ok: false, error: "No active tab is available." });
    notifyCaptureError("No active tab is available.");
    return;
  }

  cancelled = false;
  activeExport = {
    title: message.title || "capture",
    format: ["pdf", "png", "jpeg"].includes(message.format) ? message.format : "pdf",
    darkMode: message.darkMode === true
  };

  try {
    if (message.mode === "visible") {
      const tab = await chrome.tabs.get(tabId);
      const image = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
      await openEditor([image], false);
      sendResponse({ ok: true });
      return;
    }

    const target = { tabId };
    const func = message.mode === "selection" ? startSelection : capturePage;
    await chrome.scripting.executeScript({ target, func });
    sendResponse({ ok: true });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Chrome could not start capture.";
    sendResponse({ ok: false, error: reason });
    notifyCaptureError(reason);
  }
}

async function openEditor(images, isSelection) {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("No screenshot images were captured.");
  }

  pendingEditorCapture = {
    images,
    isSelection,
    title: activeExport.title,
    format: activeExport.format,
    darkMode: activeExport.darkMode
  };

  try {
    let resolveReady;
    const readyPromise = new Promise((resolve) => {
      resolveReady = resolve;
    });
    editorReadyResolve = resolveReady;
    const tab = await chrome.tabs.create({ url: chrome.runtime.getURL("editor.html"), active: true });
    if (!tab?.id) throw new Error("The screenshot editor tab could not be created.");
    await readyPromise;
  } catch (error) {
    pendingEditorCapture = null;
    notifyCaptureError(error instanceof Error ? error.message : "The screenshot editor could not be opened.");
    throw error;
  }
}

async function openOffscreen(images, isSelection) {
  if (!Array.isArray(images) || images.length === 0) {
    notifyCaptureError("No screenshot images were captured.");
    return;
  }

  try {
    if (!await chrome.offscreen.hasDocument()) {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["BLOBS"],
        justification: "Generate the requested local PDF, PNG, or JPEG export using Blob and canvas APIs."
      });
    }

    chrome.runtime.sendMessage({
      type: "EXPORT",
      images,
      title: activeExport.title,
      format: activeExport.format,
      darkMode: activeExport.darkMode,
      jpegQuality: activeExport.jpegQuality || 0.95,
      isSelection
    }).catch((error) => {
      notifyCaptureError(error.message || "The export document could not be reached.");
    });
  } catch (error) {
    notifyCaptureError(error instanceof Error ? error.message : "The export could not be started.");
  }
}

function notifyCaptureError(message) {
  chrome.runtime.sendMessage({
    type: "CAPTURE_ERROR",
    message
  }).catch(() => {});
}

/* Capture the active document using the temporary activeTab grant. */
function capturePage() {
  const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  function detectScroller() {
    const rootScroller = document.scrollingElement || document.documentElement;
    const rootCanScroll = rootScroller.scrollHeight > window.innerHeight + 150;
    if (rootCanScroll) return rootScroller;

    const candidates = [];
    const viewportHeight = window.innerHeight;

    for (const element of document.querySelectorAll("*")) {
      const style = getComputedStyle(element);
      if (
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        element.scrollHeight > element.clientHeight + 150
      ) {
        const rect = element.getBoundingClientRect();
        if (rect.height > 200 && rect.top < viewportHeight && rect.bottom > 0) {
          candidates.push(element);
        }
      }
    }

    candidates.sort((a, b) => b.scrollHeight - a.scrollHeight);
    return candidates[0] || document.scrollingElement || document.documentElement;
  }

  void (async () => {
    const images = [];
    const scroller = detectScroller();
    const originalScrollTop = scroller.scrollTop;

    try {
      scroller.scrollTop = 0;
      await wait(250);

      const viewport = Math.max(scroller.clientHeight, window.innerHeight);
      const maxScroll = Math.max(0, scroller.scrollHeight - viewport);
      let previousTop = -1;
      let iterations = 0;
      const maxIterations = Math.ceil(maxScroll / Math.max(viewport, 1)) + 2;

      while (iterations < maxIterations) {
        if (await chrome.runtime.sendMessage({ type: "IS_CANCELLED" })) return;

        await wait(350);
        const image = await chrome.runtime.sendMessage({ type: "CAPTURE_VIEWPORT", format: "jpeg" });
        if (!image) throw new Error("Chrome could not capture this page viewport.");
        images.push(image);

        const currentTop = scroller.scrollTop;
        if (currentTop >= maxScroll || currentTop === previousTop) break;

        previousTop = currentTop;
        scroller.scrollTop = Math.min(currentTop + viewport, maxScroll);
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        await wait(200);

        const progress = maxScroll > 0
          ? Math.min(100, Math.round((scroller.scrollTop / maxScroll) * 100))
          : 100;
        chrome.runtime.sendMessage({ type: "PROGRESS", value: progress }).catch(() => {});
        iterations += 1;
      }

      if (images.length === 0) throw new Error("No screenshots were captured.");
      chrome.runtime.sendMessage({ type: "CAPTURE_COMPLETE", images }).catch(() => {});
    } catch (error) {
      chrome.runtime.sendMessage({
        type: "CAPTURE_ERROR",
        message: error instanceof Error ? error.message : "The capture failed."
      }).catch(() => {});
    } finally {
      scroller.scrollTop = originalScrollTop;
    }
  })();
}

function startSelection() {
  const overlay = document.createElement("div");
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    background: "rgba(0,0,0,0.25)",
    cursor: "crosshair",
    zIndex: "2147483647"
  });

  const box = document.createElement("div");
  Object.assign(box.style, {
    position: "absolute",
    border: "2px dashed #4f46e5",
    background: "rgba(79,70,229,0.2)",
    pointerEvents: "none"
  });

  overlay.appendChild(box);
  document.documentElement.appendChild(overlay);

  let startX = null;
  let startY = null;

  overlay.addEventListener("mousedown", (event) => {
    startX = event.clientX;
    startY = event.clientY;
  });

  overlay.addEventListener("mousemove", (event) => {
    if (startX === null || startY === null) return;
    const left = Math.min(startX, event.clientX);
    const top = Math.min(startY, event.clientY);
    Object.assign(box.style, {
      left: left + "px",
      top: top + "px",
      width: Math.abs(event.clientX - startX) + "px",
      height: Math.abs(event.clientY - startY) + "px"
    });
  });

  overlay.addEventListener("mouseup", (event) => {
    if (startX === null || startY === null) {
      overlay.remove();
      return;
    }

    const rect = {
      x: Math.min(startX, event.clientX),
      y: Math.min(startY, event.clientY),
      width: Math.abs(event.clientX - startX),
      height: Math.abs(event.clientY - startY),
      dpr: window.devicePixelRatio || 1
    };

    overlay.remove();
    if (rect.width < 1 || rect.height < 1) {
      chrome.runtime.sendMessage({
        type: "CAPTURE_ERROR",
        message: "Drag to select an area before releasing the mouse."
      }).catch(() => {});
      return;
    }
    chrome.runtime.sendMessage({ type: "SELECTION_DONE", rect }).catch(() => {});
  });
}
