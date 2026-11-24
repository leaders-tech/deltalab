/*
This file runs the "Сообщить о проблеме" button on the landing page: it opens the form, collects attached files
(chosen with the button or pasted as a screenshot), and sends the report to the backend as multipart form data.
Only logged-in users see the button (main.js shows every [data-user] element after login). The admin reads reports at /admin/reports.
Edit this file when the report form on the landing page changes. The file limits live in src/shared/reportFiles.ts.
The React app has the same form in src/shared/ProblemReport.tsx; keep the two forms alike.
Do not copy this file. React pages send requests (also with files) through postJson from src/shared/api.ts instead.
*/

import { addFiles, MIN_MESSAGE_LENGTH, namePastedFiles, sizeText } from "../shared/reportFiles";

const dialog = document.getElementById("reportDialog");
const form = document.getElementById("reportForm");
const message = document.getElementById("reportMessage");
const contact = document.getElementById("reportContact");
const fileInput = document.getElementById("reportFiles");
const fileList = document.getElementById("reportFileList");
const status = document.getElementById("reportStatus");
const submit = document.getElementById("reportSubmit");
let files = [];

function setStatus(text, kind) {
  status.textContent = text;
  status.dataset.kind = kind || "";
}

function renderFiles() {
  fileList.replaceChildren(
    ...files.map((file, index) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = `${file.name} · ${sizeText(file.size)}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Убрать файл ${file.name}`);
      remove.addEventListener("click", () => {
        files.splice(index, 1);
        renderFiles();
      });
      item.append(name, remove);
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
    throw new Error("Нет связи с сервером. Проверьте интернет и попробуйте снова.");
  }
  if (response.status === 401) throw new Error("Войдите в аккаунт, чтобы отправить сообщение.");
  if (response.status === 413) throw new Error("Файлы слишком большие. Уберите часть файлов.");
  const payload = await response.json().catch(() => null);
  if (!payload || !payload.ok) throw new Error(payload?.error?.message || "Не удалось отправить. Попробуйте позже.");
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
    setStatus("Опишите проблему хотя бы парой слов.", "error");
    return;
  }
  submit.disabled = true;
  setStatus(files.length ? "Отправляем сообщение и файлы…" : "Отправляем…");
  try {
    await sendReport();
    message.value = "";
    files = [];
    renderFiles();
    setStatus("Спасибо! Мы получили сообщение и посмотрим.", "ok");
    setTimeout(() => dialog.open && dialog.close(), 1800);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    submit.disabled = false;
  }
});
