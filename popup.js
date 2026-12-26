const cardRoot = document.getElementById("card-root");
const themeToggle = document.getElementById("themeToggle");
const themeIcon = document.getElementById("themeIcon");
const root = document.body;
showPendingUpdateNotice();

function showPendingUpdateNotice() {
  const notice = document.getElementById("update-notice");
  if (!notice || !chrome.storage?.local) return;

  chrome.storage.local.get("zenvoraPendingUpdate", (result) => {
    if (chrome.runtime.lastError) return;
    const update = result.zenvoraPendingUpdate;
    if (!update || typeof update.toVersion !== "string") return;

    const copy = document.createElement("div");
    copy.className = "update-notice-copy";
    const title = document.createElement("div");
    title.className = "update-notice-title";
    title.textContent = "Zenvora has been updated";
    const message = document.createElement("div");
    message.className = "update-notice-message";
    message.textContent = `Version ${update.fromVersion || "previous"} → ${update.toVersion}`;
    copy.append(title, message);

    const dismiss = document.createElement("button");
    dismiss.className = "update-notice-dismiss";
    dismiss.type = "button";
    dismiss.textContent = "Dismiss";
    dismiss.setAttribute("aria-label", "Dismiss update announcement");
    dismiss.addEventListener("click", () => {
      chrome.storage.local.remove("zenvoraPendingUpdate", () => {
        if (!chrome.runtime.lastError) notice.hidden = true;
      });
    });

    notice.replaceChildren(copy, dismiss);
    notice.hidden = false;
  });
}
document.getElementById("open-history").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("history.html") }));

function applyTheme(theme) {
  const resolved = theme === "dark" ? "dark" : "light";
  root.dataset.theme = resolved;
  themeToggle.setAttribute("aria-label", resolved === "dark" ? "Switch to light theme" : "Switch to dark theme");
  themeIcon.innerHTML = resolved === "dark"
    ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>'
    : '<path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z"/>';
}
chrome.storage.sync.get("uiTheme", (result) => applyTheme(result.uiTheme || "light"));
themeToggle.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  chrome.storage.sync.set({ uiTheme: next });
});

fetch(chrome.runtime.getURL("popup-card.html"))
  .then((response) => { if (!response.ok) throw new Error("Could not load the capture controls."); return response.text(); })
  .then((html) => { cardRoot.innerHTML = html; initPopup(); })
  .catch((error) => { cardRoot.textContent = error.message || "The popup could not be loaded."; });

function initPopup() {
  const bar = document.getElementById("bar");
  const status = document.getElementById("status");
  const startButton = document.getElementById("start");
  const darkToggle = document.getElementById("darkMode");
  let selectedMode = "full";
  let selectedFormat = "pdf";
  let preferencesReady = false;

  document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
    selectedMode = button.dataset.mode;
    document.getElementById("mode").value = selectedMode;
    chrome.storage.sync.set({ captureMode: selectedMode }, () => { if (chrome.runtime.lastError) setStatus("Preference could not be saved; this choice is temporary.", true); });
    document.querySelectorAll("[data-mode]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  }));
  document.querySelectorAll("[data-format]").forEach((button) => button.addEventListener("click", () => {
    selectedFormat = button.dataset.format;
    document.getElementById("format").value = selectedFormat;
    chrome.storage.sync.set({ exportFormat: selectedFormat }, () => { if (chrome.runtime.lastError) setStatus("Preference could not be saved; this choice is temporary.", true); });
    document.querySelectorAll("[data-format]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  }));

  chrome.storage.sync.get(["darkMode", "captureMode", "exportFormat"], (result) => {
    if (chrome.runtime.lastError) { selectedMode = "full"; selectedFormat = "pdf"; document.getElementById("mode").value = selectedMode; document.getElementById("format").value = selectedFormat; darkToggle.checked = false; preferencesReady = true; setStatus("Saved preferences are unavailable. Using safe defaults for this session.", true); return; }
    selectedMode = ["full", "visible", "selection"].includes(result.captureMode) ? result.captureMode : "full";
    selectedFormat = ["pdf", "png", "jpeg"].includes(result.exportFormat) ? result.exportFormat : "pdf";
    document.getElementById("mode").value = selectedMode;
    document.getElementById("format").value = selectedFormat;
    document.querySelectorAll("[data-mode]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.mode === selectedMode)));
    document.querySelectorAll("[data-format]").forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.format === selectedFormat)));
    darkToggle.checked = result.darkMode === true;
    preferencesReady = true;
  });
  darkToggle.addEventListener("change", () => chrome.storage.sync.set({ darkMode: darkToggle.checked }, () => {
    if (chrome.runtime.lastError) setStatus("Could not save the export preference.", true);
  }));

  startButton.addEventListener("click", async () => {
    bar.style.width = "0%";
    setStatus(selectedMode === "selection" ? "Select an area on the page…" : "Starting capture…");
    startButton.disabled = true;
    try {
      if (!preferencesReady) throw new Error("Your saved preferences are still loading. Try again in a moment.");
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error("No active tab is available.");
      const pageUrl = tab.url || "";
      if (/^(chrome|edge|about|devtools|chrome-extension):/i.test(pageUrl)) {
        throw new Error("Chrome protects this page from extensions. Open a regular website (https:// or http://) and try again.");
      }
      if (pageUrl.startsWith("file:")) {
        throw new Error("To capture local files, open chrome://extensions, find Zenvora, open Details, and enable Allow access to file URLs.");
      }
      const response = await chrome.runtime.sendMessage({ type: "START_CAPTURE", tabId: tab.id, title: tab.title || "capture", format: selectedFormat, mode: selectedMode, darkMode: darkToggle.checked });
      if (!response?.ok) throw new Error(response?.error || "Capture could not start.");
      if (selectedMode === "selection") { setStatus("Drag to select an area on the page."); startButton.disabled = false; }
      else setStatus("Capturing your page…");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Capture could not start.", true); startButton.disabled = false; }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "PROGRESS") {
      const value = Math.max(0, Math.min(100, Number(message.value) || 0));
      bar.style.width = value + "%";
      document.querySelector(".progress").setAttribute("aria-valuenow", String(value));
    }
    if (message.type === "CAPTURE_COMPLETE") setStatus("Capture complete. Preparing your file…");
    if (message.type === "EXPORT_ERROR" || message.type === "CAPTURE_ERROR") { setStatus(message.message || "The capture or export failed.", true); startButton.disabled = false; }
    if (message.type === "DOWNLOAD_COMPLETE") { setStatus("Your file is ready in Downloads.", false, true); bar.style.width = "100%"; startButton.disabled = false; }
  });
  function setStatus(message, isError = false, isSuccess = false) {
    status.textContent = message;
    status.dataset.state = isError ? "error" : isSuccess ? "success" : "info";
  }
}