/*
This file runs the "Сообщить о проблеме" button on the landing page: it opens the form and sends the report to the backend.
Only logged-in users see the button (main.js shows every [data-user] element after login). The admin reads reports at /admin/reports.
Edit this file when the report form on the landing page changes.
Do not copy this file. React pages send requests with postJson from src/shared/api.ts instead.
*/

const dialog = document.getElementById("reportDialog");
const form = document.getElementById("reportForm");
const message = document.getElementById("reportMessage");
const contact = document.getElementById("reportContact");
const status = document.getElementById("reportStatus");
const submit = document.getElementById("reportSubmit");

function setStatus(text, kind) {
  status.textContent = text;
  status.dataset.kind = kind || "";
}

const post = (path, body) =>
  fetch(path, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

async function sendReport(body) {
  let response;
  try {
    response = await post("/api/reports/create", body);
    // The short login cookie may have run out while the page was open. Ask for a new one once and try again.
    if (response.status === 401 && (await post("/api/auth/refresh", {})).ok) {
      response = await post("/api/reports/create", body);
    }
  } catch {
    throw new Error("Нет связи с сервером. Проверьте интернет и попробуйте снова.");
  }
  if (response.status === 401) throw new Error("Войдите в аккаунт, чтобы отправить сообщение.");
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
  setStatus("Отправляем…");
  try {
    await sendReport({ message: message.value, contact: contact.value, page: location.href });
    message.value = "";
    setStatus("Спасибо! Мы получили сообщение и посмотрим.", "ok");
    setTimeout(() => dialog.open && dialog.close(), 1800);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    submit.disabled = false;
  }
});
