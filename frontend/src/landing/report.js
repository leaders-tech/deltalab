/*
This file runs the "Сообщить о проблеме" button on the landing page: it opens the form, collects attached files
(chosen with the button or pasted as a screenshot), and sends the report to the backend as multipart form data.
Only logged-in users see the button (main.js shows every [data-user] element after login). The admin reads reports at /admin/reports.
Edit this file when the report form on the landing page changes. Keep the limits in sync with backend/reports/files.py.
Do not copy this file. React pages send requests with postJson from src/shared/api.ts instead.
*/

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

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

function sizeText(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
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

/** Add files if they fit the limits. Returns the error text, or '' when everything was added. */
function addFiles(newFiles) {
  for (const file of newFiles) {
    if (files.length >= MAX_FILES) return `Можно прикрепить не больше ${MAX_FILES} файлов.`;
    if (file.size > MAX_FILE_BYTES) return `Файл «${file.name}» больше 5 МБ.`;
    const total = files.reduce((sum, f) => sum + f.size, 0) + file.size;
    if (total > MAX_TOTAL_BYTES) return "Файлы вместе больше 10 МБ.";
    files.push(file);
  }
  return "";
}

function pick(newFiles) {
  const error = addFiles(newFiles);
  setStatus(error, error ? "error" : "");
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
  const stamp = new Date().toTimeString().slice(0, 8).replaceAll(":", "-");
  pick(
    pasted.map(
      (file, i) => new File([file], file.name && file.name !== "image.png" ? file.name : `скриншот-${stamp}${i ? `-${i + 1}` : ""}.png`, { type: file.type }),
    ),
  );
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
  if (message.value.trim().length < 5) {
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
