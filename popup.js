// Load the popup controls before wiring up their event handlers.
const cardRoot = document.getElementById("card-root");

fetch(chrome.runtime.getURL("popup-card.html"))
  .then((response) => {
    if (!response.ok) throw new Error("Could not load the extension controls.");
    return response.text();
  })
  .then((html) => {
    cardRoot.innerHTML = html;
    initPopup();
  })
  .catch((error) => {
    cardRoot.textContent = error.message || "The popup could not be loaded.";
  });

function initPopup() {
  const bar = document.getElementById("bar");
  const status = document.getElementById("status");
  const startButton = document.getElementById("start");
  const darkToggle = document.getElementById("darkMode");

  const wireDropdown = (buttonId, listId, labelId, inputId) => {
    const button = document.getElementById(buttonId);
    const list = document.getElementById(listId);
    const label = document.getElementById(labelId);
    const input = document.getElementById(inputId);

    button.addEventListener("click", () => {
      list.style.display = list.style.display === "block" ? "none" : "block";
    });

    list.querySelectorAll(".dropdown-item").forEach((item) => {
      item.addEventListener("click", () => {
        list.querySelectorAll(".dropdown-item").forEach((entry) => {
          entry.classList.remove("active");
        });
        item.classList.add("active");
        label.textContent = item.textContent.trim();
        input.value = item.dataset.value;
        list.style.display = "none";
      });
    });
  };

  wireDropdown("formatBtn", "formatList", "formatLabel", "format");
  wireDropdown("modeBtn", "modeList", "modeLabel", "mode");

  chrome.storage.sync.get("darkMode", (result) => {
    if (chrome.runtime.lastError) {
      setStatus("Could not read the saved preference.", true);
      return;
    }
    darkToggle.checked = result.darkMode === true;
  });

  darkToggle.addEventListener("change", () => {
    chrome.storage.sync.set({ darkMode: darkToggle.checked }, () => {
      if (chrome.runtime.lastError) {
        setStatus("Could not save the dark-mode preference.", true);
      }
    });
  });

  startButton.addEventListener("click", async () => {
    bar.style.width = "0%";
    setStatus("Starting capture…");
    startButton.disabled = true;

    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      });

      if (!tab?.id) throw new Error("No active tab is available.");

      const response = await chrome.runtime.sendMessage({
        type: "START_CAPTURE",
        tabId: tab.id,
        title: tab.title || "capture",
        format: document.getElementById("format").value,
        mode: document.getElementById("mode").value,
        darkMode: darkToggle.checked
      });

      if (!response?.ok) throw new Error(response?.error || "Capture could not start.");
      setStatus("Capturing…");
      startButton.disabled = false;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Capture could not start.", true);
      startButton.disabled = false;
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "PROGRESS") {
      bar.style.width = Math.max(0, Math.min(100, Number(message.value) || 0)) + "%";
    }
    if (message.type === "CAPTURE_COMPLETE") {
      setStatus("Capture complete. Preparing your file…");
    }
    if (message.type === "EXPORT_ERROR" || message.type === "CAPTURE_ERROR") {
      setStatus(message.message || "The capture or export failed.", true);
      startButton.disabled = false;
    }
    if (message.type === "DOWNLOAD_COMPLETE") {
      setStatus("Your file is ready. Check your downloads.");
      startButton.disabled = false;
    }
  });

  function setStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = isError ? "error" : "info";
  }
}
