const welcomeRoot = document.getElementById("welcome-root");

fetch(chrome.runtime.getURL("welcome-sections.html"))
  .then((response) => {
    if (!response.ok) throw new Error("The welcome page could not be loaded.");
    return response.text();
  })
  .then((html) => {
    welcomeRoot.innerHTML = html;
    initWelcome();
  })
  .catch((error) => {
    welcomeRoot.textContent = error instanceof Error ? error.message : "The welcome page could not be loaded.";
  });

function initWelcome() {
  const root = document.body;
  const themeToggle = document.getElementById("themeToggle");

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    root.dataset.theme = resolved;
    themeToggle.textContent = resolved === "dark" ? "☼" : "◐";
    themeToggle.setAttribute("aria-label", resolved === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }

  chrome.storage.sync.get("uiTheme", (result) => applyTheme(result.uiTheme || "light"));
  themeToggle.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    chrome.storage.sync.set({ uiTheme: next });
  });

  document.querySelectorAll(".faq-q").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest(".faq-item");
      const isOpen = item.classList.toggle("active");
      button.setAttribute("aria-expanded", String(isOpen));
      button.querySelector("span").textContent = isOpen ? "−" : "＋";
    });
  });

  document.getElementById("sendFeedback").addEventListener("click", () => {
    const text = document.getElementById("feedback").value.trim();
    const status = document.getElementById("feedbackStatus");
    if (!text) {
      status.textContent = "Please write your feedback first.";
      return;
    }
    const subject = encodeURIComponent("Feedback – Full Page Screenshot Exporter");
    const body = encodeURIComponent(text);
    const gmailUrl = "https://mail.google.com/mail/?view=cm&fs=1" +
      "&to=rounaksharma808@gmail.com&su=" + subject + "&body=" + body;
    window.open(gmailUrl, "_blank", "noopener");
    status.textContent = "Opening Gmail with your feedback…";
  });
}
