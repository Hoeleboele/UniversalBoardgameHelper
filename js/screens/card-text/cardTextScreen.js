import { el } from "../../utils/dom.js";
import { Router } from "../../router.js";
import { cleanImageText } from "./ocrText.js";

const OCR_SCRIPT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let libraryPromise;

function loadOcr() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!libraryPromise) {
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = OCR_SCRIPT;
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load text recognition."));
      };
      document.head.append(script);
    }).catch((error) => {
      libraryPromise = null;
      throw error;
    });
  }
  return libraryPromise;
}

export function createCardTextScreen() {
  let active = true;
  let previewUrl = null;
  let worker = null;

  return {
    mount(container) {
      let image = null;
      let busy = false;
      const status = el("p", { class: "card-text-status", role: "status", "aria-live": "polite" });
      const preview = el("img", { class: "card-text-preview", alt: "Selected card", hidden: true });
      const result = el("textarea", { id: "card-text-result", rows: "7", placeholder: "Extracted text will appear here." });
      const rawResult = el("textarea", { id: "card-text-raw-result", rows: "7", readOnly: true });
      const rawDetails = el("details", { class: "card-text-field", hidden: true }, [
        el("summary", { text: "Show unfiltered text" }),
        el("label", { class: "card-text-field", for: "card-text-raw-result" }, ["Unfiltered text", rawResult]),
      ]);
      const imageType = el("select", { id: "card-text-image-type" }, [
        el("option", { value: "image", text: "Image or screenshot (reduce icon noise)" }),
        el("option", { value: "card", text: "Card or document (unfiltered)" }),
      ]);
      const language = el("select", { id: "card-text-language" }, [
        el("option", { value: "eng", text: "English" }),
        el("option", { value: "nld", text: "Dutch" }),
        el("option", { value: "deu", text: "German" }),
        el("option", { value: "fra", text: "French" }),
        el("option", { value: "spa", text: "Spanish" }),
        el("option", { value: "ita", text: "Italian" }),
      ]);
      const cameraInput = el("input", { class: "card-text-file", type: "file", accept: "image/*", capture: "environment", "aria-label": "Take a card photo" });
      const fileInput = el("input", { class: "card-text-file", type: "file", accept: "image/*", "aria-label": "Choose a card image" });
      const cameraButton = el("button", { class: "btn", text: "Take photo", on: { click: () => cameraInput.click() } });
      const fileButton = el("button", { class: "btn", text: "Choose image", on: { click: () => fileInput.click() } });
      const scanButton = el("button", { class: "btn card-text-primary", text: "Extract text", disabled: true, on: { click: scan } });
      const copyButton = el("button", { class: "btn", text: "Copy text", disabled: true, on: { click: copyText } });

      function updateControls() {
        cameraButton.disabled = busy;
        fileButton.disabled = busy;
        language.disabled = busy;
        imageType.disabled = busy;
        scanButton.disabled = busy || !image;
        copyButton.disabled = busy || !result.value.trim();
      }

      function selectImage(event) {
        const selected = event.target.files[0];
        event.target.value = "";
        if (!selected) return;
        if (!selected.type.startsWith("image/")) {
          status.textContent = "Please choose an image file.";
          return;
        }
        image = selected;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(image);
        preview.src = previewUrl;
        preview.hidden = false;
        result.value = "";
        rawResult.value = "";
        rawDetails.hidden = true;
        rawDetails.open = false;
        status.textContent = "Image ready. Choose its language and extract the text.";
        updateControls();
      }

      async function scan() {
        if (!image || busy) return;
        busy = true;
        updateControls();
        result.value = "";
        rawResult.value = "";
        rawDetails.hidden = true;
        rawDetails.open = false;
        status.textContent = "Loading text recognition…";
        try {
          const ocr = await loadOcr();
          if (!active) return;
          worker = await ocr.createWorker(language.value, 1, {
            logger: ({ status: stage, progress }) => {
              if (active) status.textContent = `${stage}: ${Math.round(progress * 100)}%`;
            },
          });
          if (!active) return;
          if (imageType.value === "image") {
            await worker.setParameters({ tessedit_pageseg_mode: "11" });
            if (!active) return;
          }
          const { data } = await worker.recognize(image);
          if (!active) return;
          const rawText = data.text.trim();
          if (imageType.value === "image" && rawText) {
            result.value = cleanImageText(data.lines);
            rawResult.value = rawText;
            rawDetails.hidden = false;
            status.textContent = result.value
              ? "Low-confidence text was removed. Check the image and unfiltered text for missing words before copying."
              : "No confident text found. Check the image and unfiltered text or try a clearer image.";
          } else {
            result.value = rawText;
            status.textContent = rawText
              ? "Text extracted. Review and edit it before copying."
              : "No text found. Try a clearer, well-lit photo.";
          }
        } catch (error) {
          console.error("Card text recognition failed:", error);
          if (active) status.textContent = "Could not extract text. Check your connection and image, then try again.";
        } finally {
          if (worker) {
            await worker.terminate();
            worker = null;
          }
          busy = false;
          if (active) updateControls();
        }
      }

      async function copyText() {
        try {
          await navigator.clipboard.writeText(result.value);
          status.textContent = "Text copied.";
        } catch (error) {
          console.error("Could not copy card text:", error);
          result.focus();
          result.select();
          status.textContent = "Could not copy automatically. The text is selected so you can copy it manually.";
        }
      }

      cameraInput.addEventListener("change", selectImage);
      fileInput.addEventListener("change", selectImage);
      result.addEventListener("input", updateControls);
      container.append(el("section", { class: "screen" }, [
        el("div", { class: "topbar" }, [
          el("button", { class: "btn btn-ghost", text: "‹ Menu", on: { click: () => Router.go("menu") } }),
          el("h1", { text: "Card Text" }),
        ]),
        el("div", { class: "card-text-body" }, [
          el("div", { class: "card-text-content" }, [
            el("p", { class: "card-text-hint", text: "Photograph a card or choose an image. For best results, keep the text sharp and well lit." }),
            el("p", { class: "card-text-hint", text: "Recognition runs on your device. An internet connection is needed to load the recognition software and language data." }),
            el("div", { class: "card-text-actions" }, [cameraButton, fileButton, cameraInput, fileInput]),
            preview,
            el("label", { class: "card-text-field", for: "card-text-image-type" }, ["Image type", imageType]),
            el("label", { class: "card-text-field", for: "card-text-language" }, ["Text language", language]),
            scanButton,
            status,
            el("label", { class: "card-text-field", for: "card-text-result" }, ["Extracted text", result]),
            copyButton,
            rawDetails,
          ]),
        ]),
      ]));
    },
    unmount() {
      active = false;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
  };
}
