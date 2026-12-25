/* PDF generation uses jsPDF 2.5.1, bundled locally with this extension. */
const jsPDF = globalThis.jspdf?.jsPDF;

chrome.runtime.onMessage.addListener((message) => {
  if (message.type !== "EXPORT") return;
  void exportCapture(message);
});

async function exportCapture(message) {
  try {
    if (!Array.isArray(message.images) || message.images.length === 0) {
      throw new Error("No screenshot images were received.");
    }

    if (message.format === "pdf" && typeof jsPDF !== "function") {
      throw new Error("PDF export could not start because the bundled jsPDF library failed to load.");
    }

    let imageSources = message.images;

    if (message.isSelection) {
      imageSources = [await cropSelection(imageSources[0])];
    }

    const canvases = await Promise.all(
      imageSources.map((source) => decodeImage(source, message.darkMode === true))
    );

    if (message.format === "pdf") {
      await exportPdf(canvases, message.title);
      return;
    }

    if (!["png", "jpeg"].includes(message.format)) {
      throw new Error("The selected export format is not supported.");
    }

    await exportImage(canvases, message.title, message.format, message.jpegQuality);
  } catch (error) {
    console.error("Screenshot export failed:", error);
    chrome.runtime.sendMessage({
      type: "EXPORT_ERROR",
      message: error instanceof Error ? error.message : "The export failed."
    });
  }
}

async function cropSelection(selection) {
  if (!selection || typeof selection.img !== "string" || !selection.rect) {
    throw new Error("The selected capture area is invalid.");
  }

  const { rect } = selection;
  const bitmap = await fetchBitmap(selection.img);
  const width = Math.round(rect.width * rect.dpr);
  const height = Math.round(rect.height * rect.dpr);

  if (width <= 0 || height <= 0) {
    throw new Error("Select an area larger than zero pixels.");
  }

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the screenshot canvas.");

  context.drawImage(
    bitmap,
    Math.round(rect.x * rect.dpr),
    Math.round(rect.y * rect.dpr),
    width,
    height,
    0,
    0,
    width,
    height
  );
  bitmap.close?.();
  return canvas;
}

async function decodeImage(source, darkMode) {
  if (source instanceof OffscreenCanvas) return source;
  if (typeof source !== "string") {
    throw new Error("A screenshot image could not be decoded.");
  }

  const bitmap = await fetchBitmap(source);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the screenshot canvas.");

  if (darkMode) context.filter = "invert(1) hue-rotate(180deg)";
  context.drawImage(bitmap, 0, 0);
  context.filter = "none";
  bitmap.close?.();

  return canvas;
}

async function fetchBitmap(dataUrl) {
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("A captured screenshot could not be read.");
  return createImageBitmap(await response.blob());
}

async function exportPdf(canvases, title) {
  const first = canvases[0];
  const pdf = new jsPDF({
    orientation: first.width > first.height ? "landscape" : "portrait",
    unit: "px",
    format: [first.width, first.height],
    compress: true
  });

  for (let index = 0; index < canvases.length; index += 1) {
    const canvas = canvases[index];
    if (index > 0) {
      pdf.addPage([canvas.width, canvas.height],
        canvas.width > canvas.height ? "landscape" : "portrait");
    }

    const imageData = await canvasToDataUrl(canvas, 0.88);
    pdf.addImage(imageData, "JPEG", 0, 0, canvas.width, canvas.height, undefined, "FAST");
  }

  const blob = pdf.output("blob");
  await downloadBlob(blob, title, "pdf");
}

async function exportImage(canvases, title, format, jpegQuality = 0.95) {
  const width = Math.max(...canvases.map((canvas) => canvas.width));
  const height = canvases.reduce((total, canvas) => total + canvas.height, 0);

  const output = new OffscreenCanvas(width, height);
  const context = output.getContext("2d");
  if (!context) throw new Error("Unable to create the export canvas.");

  let y = 0;
  for (const canvas of canvases) {
    context.drawImage(canvas, 0, y);
    y += canvas.height;
  }

  const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
  const blob = await output.convertToBlob({
    type: mimeType,
    ...(format === "jpeg" ? { quality: Number.isFinite(jpegQuality) ? Math.max(0.4, Math.min(1, jpegQuality)) : 0.95 } : {})
  });

  await downloadBlob(blob, title, format);
}

async function canvasToDataUrl(canvas, quality = 0.88) {
  // JPEG keeps multi-screen PDF exports substantially smaller than embedding
  // full-resolution PNG data URLs, reducing memory pressure and encoding time.
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to encode a screenshot for PDF export."));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

async function downloadBlob(blob, title, extension) {
  const url = URL.createObjectURL(blob);
  const filename = `${sanitizeFilename(title)}.${extension}`;

  try {
    const response = await chrome.runtime.sendMessage({
      type: "DOWNLOAD",
      url,
      filename
    });
    if (!response?.ok) {
      throw new Error(response?.error || "Chrome could not start the download.");
    }
  } finally {
    // The download API consumes the Blob URL after the request begins.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

function sanitizeFilename(value) {
  const safe = String(value || "capture")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 80);
  return safe || "capture";
}
