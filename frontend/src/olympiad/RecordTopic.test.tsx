/*
This file tests the topic § 2.3 page block: the rules and the examples, the exercise with the numbers of the slip,
checking a record (every right part is named, every mistake has its message), moving between the exercises, keeping the
work in this browser, reading broken saved work and clearing it.
Edit this file when RecordTopic.tsx or recordCheck.ts change.
Copy a test pattern here when you add the block of another olympiad topic.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { loadSaved, RecordTopic } from "./RecordTopic";

const STORAGE_KEY = "deltalab_olymp_2-3";

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!);

async function write(value: string, error: string, unit: string, power = "") {
  await userEvent.clear(screen.getByLabelText("Число"));
  await userEvent.clear(screen.getByLabelText("Погрешность"));
  await userEvent.clear(screen.getByLabelText("Показатель степени общего множителя"));
  if (value) await userEvent.type(screen.getByLabelText("Число"), value);
  if (error) await userEvent.type(screen.getByLabelText("Погрешность"), error);
  if (power) await userEvent.type(screen.getByLabelText("Показатель степени общего множителя"), power);
  await userEvent.selectOptions(screen.getByLabelText("Единица"), unit);
}

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

describe("RecordTopic", () => {
  it("explains the three parts of a record, the rounding and gives examples", () => {
    render(<RecordTopic />);
    expect(screen.getByRole("heading", { name: "Как записывают результат" })).toBeInTheDocument();
    expect(screen.getByText(/Полная запись состоит из трёх частей/)).toBeInTheDocument();
    expect(screen.getByText(/Погрешность округляют до одной значащей цифры/)).toBeInTheDocument();
    expect(screen.getByText(/Если эта цифра — единица, оставляют две/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Примеры" })).toBeInTheDocument();
    expect(screen.getByText(/§ 2\.3\./)).toBeInTheDocument();
  });

  it("shows the numbers of the slip and the first exercise, and the calculator window says so without WebGL", async () => {
    const { container } = render(<RecordTopic />);
    // The table is built after the physics engine has loaded; without WebGL it then says so.
    expect(await screen.findByText(/WebGL/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("Задача 1 из 6")).toBeInTheDocument();
    expect(screen.getByText("Верных записей: 0 из 6")).toBeInTheDocument();
    expect(container.textContent).toMatch(/87,4519/);
    expect(container.textContent).toMatch(/2,718/);
    expect(screen.getByRole("button", { name: "← Предыдущая" })).toBeDisabled();
  });

  it("accepts the right record and counts it", async () => {
    render(<RecordTopic />);
    await write("87", "3", "см³");
    await userEvent.click(screen.getByRole("button", { name: "Проверить запись" }));
    expect(screen.getByText("Погрешность округлена верно.")).toBeInTheDocument();
    expect(screen.getByText("Число записано до того же разряда, что и погрешность.")).toBeInTheDocument();
    expect(screen.getByText("Единица указана верно.")).toBeInTheDocument();
    expect(screen.getByText(/Запись верна/)).toBeInTheDocument();
    expect(screen.getByText("Верных записей: 1 из 6")).toBeInTheDocument();
    expect(saved().solved[0]).toBe(true);
    expect(saved().answers[0]).toMatchObject({ value: "87", error: "3", unit: "cm3" });
  });

  it("names each mistake and hides the verdict as soon as the answer changes", async () => {
    render(<RecordTopic />);
    await write("87,4519", "2,718", "");
    await userEvent.click(screen.getByRole("button", { name: "Проверить запись" }));
    expect(screen.getByText(/Погрешность не округлена/)).toBeInTheDocument();
    expect(screen.getByText(/В числе больше знаков после запятой/)).toBeInTheDocument();
    expect(screen.getByText(/Единица не та/)).toBeInTheDocument();
    expect(screen.queryByText(/Запись верна/)).not.toBeInTheDocument();
    expect(screen.getByText("Верных записей: 0 из 6")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Погрешность"), "1");
    expect(screen.queryByText(/Погрешность не округлена/)).not.toBeInTheDocument();
  });

  it("takes a common factor and checks the relative error when it is written", async () => {
    render(<RecordTopic />);
    await userEvent.click(screen.getByRole("button", { name: "Следующая →" }));
    await userEvent.click(screen.getByRole("button", { name: "Следующая →" }));
    expect(screen.getByText("Задача 3 из 6")).toBeInTheDocument();
    await write("7,38", "0,18", "Гц", "3");
    await userEvent.type(screen.getByLabelText(/Относительная погрешность/), "2,4");
    await userEvent.click(screen.getByRole("button", { name: "Проверить запись" }));
    expect(screen.getByText("Относительная погрешность найдена верно.")).toBeInTheDocument();
    expect(screen.getByText(/Запись верна/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Относительная погрешность/));
    await userEvent.type(screen.getByLabelText(/Относительная погрешность/), "24");
    await userEvent.click(screen.getByRole("button", { name: "Проверить запись" }));
    expect(screen.getByText(/Относительная погрешность — это погрешность, делённая на число/)).toBeInTheDocument();
  });

  it("keeps the work after a reload and clears all of it", async () => {
    const { unmount } = render(<RecordTopic />);
    await userEvent.click(screen.getByRole("button", { name: "Следующая →" }));
    await write("0,842", "0,015", "м");
    await userEvent.click(screen.getByRole("button", { name: "Проверить запись" }));
    unmount();
    render(<RecordTopic />);
    expect(screen.getByText("Задача 2 из 6")).toBeInTheDocument();
    expect(screen.getByLabelText("Число")).toHaveValue("0,842");
    expect(screen.getByText("Верных записей: 1 из 6")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Очистить всё" }));
    expect(screen.getByText("Задача 1 из 6")).toBeInTheDocument();
    expect(screen.getByText("Верных записей: 0 из 6")).toBeInTheDocument();
    expect(saved().answers.every((item: { value: string }) => item.value === "")).toBe(true);
  });

  it("starts again from anything broken in the saved work", () => {
    expect(loadSaved("{broken")).toEqual(loadSaved(null));
    const state = loadSaved(JSON.stringify({ index: 99, answers: [null, { value: 5, unit: "parsec", error: "3" }], solved: [true, "yes"] }));
    expect(state.index).toBe(5);
    expect(state.answers).toHaveLength(6);
    expect(state.answers[0]).toEqual({ value: "", error: "", power: "", unit: "", eps: "" });
    expect(state.answers[1]).toEqual({ value: "", error: "3", power: "", unit: "", eps: "" });
    expect(state.solved).toEqual([true, false, false, false, false, false]);
  });
});
