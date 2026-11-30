/* Checks the manual mechanics record and example gate. Edit when task workflow changes; copy for similar lab panels. */
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { defaultTaskData, MechanicsTasks, taskIds } from "./Tasks";

function TestTask() {
  const [data, setData] = useState(defaultTaskData);
  return <MechanicsTasks taskId="spring" data={data} onChange={setData} />;
}
describe("mechanics tasks", () => {
  it("starts with a blank record and gates the example until the student's result is complete", () => {
    expect(taskIds).toHaveLength(4);
    expect(defaultTaskData().rows).toEqual([]);
    expect(defaultTaskData().columns).toEqual([]);
    render(<TestTask />);
    expect(screen.queryByText("Разобранный пример")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Добавить столбец" }));
    fireEvent.change(screen.getByLabelText("Столбец 1"), { target: { value: "масса" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить строку" }));
    fireEvent.change(screen.getByLabelText("масса 1"), { target: { value: "0,2" } });
    expect(screen.getByDisplayValue("0,2")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Значение"), { target: { value: "10" } });
    fireEvent.change(screen.getAllByLabelText("Единица")[1], { target: { value: "Н/м" } });
    fireEvent.change(screen.getByLabelText("Вывод"), { target: { value: "Линейная зависимость" } });
    expect(screen.getByText("Разобранный пример")).toBeInTheDocument();
  });
});
