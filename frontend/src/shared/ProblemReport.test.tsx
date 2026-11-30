/*
This file tests the "Сообщить о проблеме" button and form of the React app, and the shared file limits.
Edit this file when the report form, its messages, or the attachment limits change.
Copy a test pattern here when you add another small form that sends files.
*/

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../app/auth";
import type { User } from "./types";
import { ApiError } from "./api";
import { ProblemReport, reportErrorText } from "./ProblemReport";
import { addFiles, dragHasFiles, fileBadge, MAX_FILE_BYTES, namePastedFiles, previewKind, sizeText } from "./reportFiles";

const postJson = vi.fn();
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  postJson: (...args: unknown[]) => postJson(...args),
}));

const student: User = {
  id: 3,
  username: "student",
  is_admin: false,
  is_owner: false,
  created_at: "2026-11-24T08:00:00+00:00",
  updated_at: "2026-11-24T08:00:00+00:00",
};

function renderReport(user: User | null) {
  return render(
    <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
      <ProblemReport />
    </AuthContext.Provider>,
  );
}

function fileOfSize(name: string, bytes: number, type = "image/png") {
  return new File([new Uint8Array(bytes)], name, { type });
}

// jsdom has no object URLs for files; the browser does.
const createObjectURL = vi.fn((file: File) => `blob:${file.name}`);
const revokeObjectURL = vi.fn();
Object.assign(URL, { createObjectURL, revokeObjectURL });

/** A drag carrying files from the computer, as the browser makes it. */
function fileDrag(files: File[]) {
  return { dataTransfer: { types: ["Files"], files, dropEffect: "none" } };
}

describe("ProblemReport", () => {
  beforeEach(() => {
    postJson.mockReset();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
  });

  it("shows a preview of each attached file: the picture, the video, or its type (report #20)", async () => {
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    await userEvent.upload(within(dialog).getByLabelText("Прикрепить файлы"), [
      fileOfSize("screen.png", 10),
      fileOfSize("clip.mp4", 10, "video/mp4"),
      fileOfSize("log.txt", 10, "text/plain"),
    ]);
    const list = within(dialog).getByRole("list", { name: "Прикреплённые файлы" });
    expect(within(list).getByRole("img", { name: "Предпросмотр: screen.png" })).toHaveAttribute("src", "blob:screen.png");
    expect(list.querySelector("video")).toHaveAttribute("src", "blob:clip.mp4");
    expect(within(list).getByText("TXT")).toHaveClass("report-badge");
    await userEvent.click(within(dialog).getByRole("button", { name: "Убрать файл screen.png" }));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:screen.png");
  });

  it("attaches files dragged onto the form and shows where to drop them (report #20)", async () => {
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    const backdrop = dialog.parentElement!;
    const files = [fileOfSize("drop.png", 2048)];
    fireEvent.dragEnter(within(dialog).getByLabelText("Сообщение"), fileDrag(files));
    expect(dialog).toHaveClass("dragging");
    expect(dialog).toHaveAttribute("data-drop-text", "Отпустите, чтобы прикрепить");
    fireEvent.dragOver(backdrop, fileDrag(files));
    fireEvent.drop(backdrop, fileDrag(files));
    expect(dialog).not.toHaveClass("dragging");
    const list = within(dialog).getByRole("list", { name: "Прикреплённые файлы" });
    expect(within(list).getByText("drop.png · 2 КБ")).toBeInTheDocument();
    // Dragging selected text is not a file drop.
    fireEvent.dragEnter(dialog, { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(dialog).not.toHaveClass("dragging");
  });

  it("is hidden from guests", () => {
    renderReport(null);
    expect(screen.queryByRole("button", { name: "Сообщить о проблеме" })).not.toBeInTheDocument();
  });

  it("shows the corner button to logged-in users", () => {
    renderReport(student);
    expect(screen.getByRole("button", { name: "Сообщить о проблеме" })).toHaveClass("report-open");
  });

  it("asks for a real message before sending", async () => {
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    await userEvent.type(within(dialog).getByLabelText("Сообщение"), "ой");
    await userEvent.click(within(dialog).getByRole("button", { name: "Отправить" }));
    expect(within(dialog).getByText("Опишите проблему хотя бы парой слов.")).toBeInTheDocument();
    expect(postJson).not.toHaveBeenCalled();
  });

  it("sends the message, contact, page address and files as a form", async () => {
    postJson.mockResolvedValueOnce({ id: 1, files: 1 });
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    await userEvent.type(within(dialog).getByLabelText("Сообщение"), "Шар не тянется мышкой");
    await userEvent.type(within(dialog).getByLabelText(/Как с вами связаться/), "@tester");
    await userEvent.upload(within(dialog).getByLabelText("Прикрепить файлы"), fileOfSize("screen.png", 2048));
    const list = within(dialog).getByRole("list", { name: "Прикреплённые файлы" });
    expect(within(list).getByText("screen.png · 2 КБ")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Отправить" }));
    expect(await within(dialog).findByText("Спасибо! Мы получили сообщение и посмотрим.")).toBeInTheDocument();

    const [path, form] = postJson.mock.calls[0] as [string, FormData];
    expect(path).toBe("/reports/create");
    expect(form.get("message")).toBe("Шар не тянется мышкой");
    expect(form.get("contact")).toBe("@tester");
    expect(form.get("page")).toBe(window.location.href);
    expect((form.getAll("files") as File[]).map((file) => file.name)).toEqual(["screen.png"]);
    expect(within(dialog).getByLabelText("Сообщение")).toHaveValue("");
    expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("removes a picked file and refuses a file over 5 МБ", async () => {
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    const input = within(dialog).getByLabelText("Прикрепить файлы");
    await userEvent.upload(input, [fileOfSize("a.png", 10), fileOfSize("b.png", 10)]);
    const list = within(dialog).getByRole("list", { name: "Прикреплённые файлы" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(within(dialog).getByRole("button", { name: "Убрать файл a.png" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    await userEvent.upload(input, fileOfSize("big.mp4", MAX_FILE_BYTES + 1, "video/mp4"));
    expect(within(dialog).getByText("Файл «big.mp4» больше 5 МБ.")).toBeInTheDocument();
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  });

  it("shows the server error and keeps the text", async () => {
    postJson.mockRejectedValueOnce(new ApiError(400, "bad_file", "Файл «app.exe» нельзя прикрепить."));
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    const dialog = screen.getByRole("dialog", { name: "Что-то не так?" });
    await userEvent.type(within(dialog).getByLabelText("Сообщение"), "Что-то сломалось");
    await userEvent.click(within(dialog).getByRole("button", { name: "Отправить" }));
    expect(await within(dialog).findByText("Файл «app.exe» нельзя прикрепить.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Сообщение")).toHaveValue("Что-то сломалось");
  });

  it("closes with the button and with Escape", async () => {
    renderReport(student);
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    await userEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("turns server errors into clear Russian text", () => {
    expect(reportErrorText(new ApiError(401, "not_authenticated", "Login is required."))).toBe("Войдите в аккаунт, чтобы отправить сообщение.");
    expect(reportErrorText(new ApiError(413, "invalid_json", "x"))).toBe("Файлы слишком большие. Уберите часть файлов.");
    expect(reportErrorText(new Error("boom"))).toBe("Не удалось отправить. Попробуйте позже.");
  });
});

describe("report file limits", () => {
  it("knows which files get a picture preview and badges the rest", () => {
    expect(previewKind(fileOfSize("a.png", 1))).toBe("image");
    expect(previewKind(fileOfSize("a.webm", 1, "video/webm"))).toBe("video");
    expect(previewKind(fileOfSize("a.pdf", 1, "application/pdf"))).toBe("other");
    expect(fileBadge(fileOfSize("report.pdf", 1, "application/pdf"))).toBe("PDF");
    expect(fileBadge(fileOfSize("noext", 1, "text/plain"))).toBe("PLAI");
    expect(dragHasFiles({ dataTransfer: { types: ["Files"] } as unknown as DataTransfer })).toBe(true);
    expect(dragHasFiles({ dataTransfer: null })).toBe(false);
  });

  it("keeps at most 5 files and 10 МБ together", () => {
    const five = Array.from({ length: 5 }, (_, i) => fileOfSize(`${i}.png`, 10));
    expect(addFiles(five, [fileOfSize("6.png", 10)])).toEqual({ files: five, error: "Можно прикрепить не больше 5 файлов." });
    const big = [fileOfSize("a.mp4", 4 * 1024 * 1024), fileOfSize("b.mp4", 4 * 1024 * 1024)];
    const result = addFiles(big, [fileOfSize("c.mp4", 3 * 1024 * 1024)]);
    expect(result.error).toBe("Файлы вместе больше 10 МБ.");
    expect(result.files).toHaveLength(2);
  });

  it("writes sizes in KB and MB with a decimal comma", () => {
    expect(sizeText(10)).toBe("1 КБ");
    expect(sizeText(1.5 * 1024 * 1024)).toBe("1,5 МБ");
  });

  it("names pasted screenshots by the time", () => {
    const at = new Date(2026, 10, 24, 19, 5, 7);
    const named = namePastedFiles([fileOfSize("image.png", 1), fileOfSize("image.png", 1), fileOfSize("photo.jpg", 1, "image/jpeg")], at);
    expect(named.map((file) => file.name)).toEqual(["скриншот-19-05-07.png", "скриншот-19-05-07-2.png", "photo.jpg"]);
  });
});
