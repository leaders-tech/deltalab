/*
This file tests the topic § 2.1 page block: the theory with the rules of a table, the equipment (box and ruler with
magnifiers, never a printed size of the box), filling and checking the table, the volume, and keeping the work.
Edit this file when TablesTopic.tsx, MeasureTable.tsx or RulerView.tsx change.
Copy a test pattern here when you add the block of another olympiad topic.
*/

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { loadSaved, TablesTopic } from "./TablesTopic";
import { trueSize } from "./matchbox";

const READINGS = [
  ["51,5", "52,0", "51,5"],
  ["36,0", "37,0", "36,5"],
  ["15,0", "14,5", "15,0"],
];
const NAMES = ["a", "b", "c"];
const HINTS = ["длина", "ширина", "высота"];

beforeEach(() => {
  localStorage.removeItem("deltalab_olymp_2-1");
});

async function fillTable(means = ["51,7", "36,5", "14,8"]) {
  for (let i = 0; i < 3; i += 1) {
    fireEvent.change(screen.getByLabelText(`Обозначение величины, столбец «${HINTS[i]}»`), { target: { value: NAMES[i] } });
    await userEvent.selectOptions(screen.getByLabelText(`Единица измерения, столбец «${HINTS[i]}»`), "mm");
    for (let n = 0; n < 3; n += 1) {
      fireEvent.change(screen.getByLabelText(`${NAMES[i]}, измерение ${n + 1}`), { target: { value: READINGS[i][n] } });
    }
    fireEvent.change(screen.getByLabelText(`${NAMES[i]}, среднее`), { target: { value: means[i] } });
    fireEvent.change(screen.getByLabelText(`${NAMES[i]}, приборная погрешность`), { target: { value: "0,5" } });
  }
}

describe("TablesTopic", () => {
  it("explains the four rules of a table and that the volume is not in it", () => {
    render(<TablesTopic />);
    expect(screen.getByRole("heading", { name: "Как оформить таблицу" })).toBeInTheDocument();
    expect(screen.getByText(/Подписаны все столбцы и строки/)).toBeInTheDocument();
    expect(screen.getByText(/до половины цены деления прибора/)).toBeInTheDocument();
    expect(screen.getByText(/Объём — косвенное измерение/)).toBeInTheDocument();
    expect(screen.getByText(/По книге А\. И\. Слободянюка/)).toBeInTheDocument();
  });

  it("gives the box and the ruler with two magnifiers, and never prints a size of the box", async () => {
    const { container } = render(<TablesTopic />);
    expect(screen.getByRole("img", { name: "Спичечный коробок и линейка" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Лупа: левый край" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Лупа: правый край" })).toBeInTheDocument();
    const ruler = screen.getByRole("slider", { name: /Линейка/ });
    const before = container.querySelector(".olymp-scene g[transform]")!.getAttribute("transform");
    fireEvent.keyDown(ruler, { key: "ArrowRight", shiftKey: true });
    expect(container.querySelector(".olymp-scene g[transform]")!.getAttribute("transform")).not.toBe(before);

    for (const dim of ["a", "b", "c"] as const) {
      await userEvent.click(screen.getByRole("button", { name: new RegExp(dim === "a" ? "Длина" : dim === "b" ? "Ширина" : "Высота") }));
      const text = container.textContent ?? "";
      for (const shown of [trueSize(dim).toFixed(1), trueSize(dim).toFixed(1).replace(".", ",")]) {
        expect(text).not.toContain(shown);
      }
    }
  });

  it("checks the table: first the mistakes, then that everything is right", async () => {
    render(<TablesTopic />);
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    let list = screen.getByText(/Подпишите каждый столбец/).closest("ul")!;
    expect(list).toHaveClass("olymp-check");

    await fillTable();
    fireEvent.change(screen.getByLabelText("a, измерение 2"), { target: { value: "52" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    list = screen.getByText(/«52» в столбце «a»/).closest("ul")!;
    expect(within(list).getByText("Все столбцы подписаны.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("a, измерение 2"), { target: { value: "52,0" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    expect(screen.getByText("Таблица оформлена правильно. Теперь посчитайте объём.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Очистить всё" }));
    expect(screen.queryByText("Таблица оформлена правильно. Теперь посчитайте объём.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("длина, измерение 1")).toHaveValue("");
  });

  it("adds and removes measurement rows (at least three)", async () => {
    render(<TablesTopic />);
    expect(screen.getByRole("button", { name: "Убрать последнее" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Добавить измерение" }));
    expect(screen.getByLabelText("длина, измерение 4")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Убрать последнее" }));
    expect(screen.queryByLabelText("длина, измерение 4")).not.toBeInTheDocument();
  });

  it("checks the volume against the means of the table and keeps the work after a reload", async () => {
    const { unmount } = render(<TablesTopic />);
    await fillTable();
    const volume = screen.getByLabelText(/Объём/, { selector: "input" });
    fireEvent.change(volume, { target: { value: "30" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить объём" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Это не произведение средних");

    fireEvent.change(volume, { target: { value: "28,0" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить объём" }));
    expect(screen.getByText(/Настоящий объём коробка попадает в ваш интервал/)).toBeInTheDocument();

    unmount();
    render(<TablesTopic />);
    expect(screen.getByLabelText("b, измерение 2")).toHaveValue("37,0");
    expect(screen.getByLabelText(/Объём/, { selector: "input" })).toHaveValue("28,0");
  });
});

describe("loadSaved", () => {
  it("starts an empty table from broken or missing data", () => {
    for (const raw of [null, "", "{", "[]", '{"columns":[1,2]}']) {
      const saved = loadSaved(raw);
      expect(saved.columns).toHaveLength(3);
      expect(saved.columns[0].values).toEqual(["", "", ""]);
      expect(saved.volumeUnit).toBe("cm3");
    }
  });

  it("keeps up to ten rows and drops unknown units", () => {
    const columns = [0, 1, 2].map(() => ({ name: "a", unit: "inch", values: Array.from({ length: 14 }, () => "1,0"), mean: "", instrument: "" }));
    const saved = loadSaved(JSON.stringify({ columns, volume: "1", volumeUnit: "mm3" }));
    expect(saved.columns[0].values).toHaveLength(10);
    expect(saved.columns[0].unit).toBe("");
    expect(saved.volumeUnit).toBe("mm3");
  });
});
