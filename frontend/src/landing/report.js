/*
This file runs the "Сообщить о проблеме" button on the landing page: it opens the form, collects attached files
(chosen with the button, pasted as a screenshot, or dragged onto the form; each gets a small preview), and sends the
report to the backend as multipart form data.
Only logged-in users see the button (main.js shows every [data-user] element after login). The admin reads reports at /admin/reports.
Edit this file when the report form on the landing page changes. The file limits live in src/shared/reportFiles.ts.
The React app has the same form in src/shared/ProblemReport.tsx; keep the two forms alike.
Do not copy this file. React pages send requests (also with files) through postJson from src/shared/api.ts instead.
*/

import { t } from "../shared/i18n";
import { addFiles, dragHasFiles, fileBadge, MIN_MESSAGE_LENGTH, namePastedFiles, previewKind, sizeText } from "../shared/reportFiles";

const dialog = document.getElementById("reportDialog");
const form = document.getElementById("reportForm");
const message = document.getElementById("reportMessage");
const contact = document.getElementById("reportContact");
const fileInput = document.getElementById("reportFiles");
const fileList = document.getElementById("reportFileList");
const status = document.getElementById("reportStatus");
const submit = document.getElementById("reportSubmit");
let files = [];
let previewUrls = [];

function setStatus(text, kind) {
  status.textContent = text;
  status.dataset.kind = kind || "";
}

/** A small picture of an attached file: the screenshot itself, the first frame of a video, or its type. */
function thumb(file) {
  const kind = previewKind(file);
  if (kind === "other") {
    const badge = document.createElement("span");
    badge.className = "report-thumb report-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = fileBadge(file);
    return badge;
  }
  const url = URL.createObjectURL(file);
  previewUrls.push(url);
  const media = document.createElement(kind === "image" ? "img" : "video");
  media.className = "report-thumb";
  media.src = url;
  if (kind === "image") media.alt = t("problem.preview", { name: file.name });
  else {
    media.muted = true;
    media.preload = "metadata";
    media.setAttribute("aria-label", t("problem.preview", { name: file.name }));
  }
  return media;
}

function renderFiles() {
  previewUrls.forEach((url) => URL.revokeObjectURL(url));
  previewUrls = [];
  fileList.replaceChildren(
    ...files.map((file, index) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.className = "report-file-name";
      name.textContent = `${file.name} · ${sizeText(file.size)}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", t("problem.removeFile", { name: file.name }));
      remove.addEventListener("click", () => {
        files.splice(index, 1);
        renderFiles();
      });
      item.append(thumb(file), name, remove);
      return item;
    }),
  );
}

function pick(newFiles) {
  const result = addFiles(files, newFiles);
  files = result.files;
  setStatus(result.error, result.error ? "error" : "");
  renderFiles();
}

fileInput.addEventListener("change", () => {
  pick([...fileInput.files]);
  fileInput.value = "";
});

// A screenshot copied to the clipboard can be pasted right into the message field.
message.addEventListener("paste", (e) => {
  const pasted = [...(e.clipboardData?.files || [])];
  if (!pasted.length) return;
  e.preventDefault();
  pick(namePastedFiles(pasted));
});

// Files dropped anywhere while the form is open are attached (the browser would otherwise open them).
// dragenter/dragleave fire for every child element; count them so the hint does not blink.
let dragDepth = 0;
dialog.dataset.dropText = t("problem.dropHere");
dialog.addEventListener("dragenter", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  dragDepth += 1;
  dialog.classList.add("dragging");
});
dialog.addEventListener("dragover", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "copy";
});
dialog.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) dialog.classList.remove("dragging");
});
dialog.addEventListener("drop", (e) => {
  if (!dragHasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  dialog.classList.remove("dragging");
  pick([...e.dataTransfer.files]);
});

function buildForm() {
  const data = new FormData();
  data.append("message", message.value);
  data.append("contact", contact.value);
  data.append("page", location.href);
  files.forEach((file) => data.append("files", file, file.name));
  return data;
}

async function sendReport() {
  const post = (path, body) => fetch(path, { method: "POST", credentials: "include", body });
  let response;
  try {
    response = await post("/api/reports/create", buildForm());
    // The short login cookie may have run out while the page was open. Ask for a new one once and try again.
    if (response.status === 401) {
      const refresh = await fetch("/api/auth/refresh", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (refresh.ok) response = await post("/api/reports/create", buildForm());
    }
  } catch {
    throw new Error(t("api.network"));
  }
  if (response.status === 401) throw new Error(t("problem.needLogin"));
  if (response.status === 413) throw new Error(t("problem.tooBig"));
  const payload = await response.json().catch(() => null);
  if (!payload || !payload.ok) throw new Error(payload?.error?.message || t("problem.failed"));
}

document.getElementById("reportOpen").addEventListener("click", () => {
  setStatus("");
  dialog.showModal();
  message.focus();
});
document.getElementById("reportClose").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (message.value.trim().length < MIN_MESSAGE_LENGTH) {
    setStatus(t("problem.empty"), "error");
    return;
  }
  submit.disabled = true;
  setStatus(files.length ? t("problem.sendingFiles") : t("problem.sending"));
  try {
    await sendReport();
    message.value = "";
    files = [];
    renderFiles();
    setStatus(t("problem.thanks"), "ok");
    setTimeout(() => dialog.open && dialog.close(), 1800);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    submit.disabled = false;
  }
});
