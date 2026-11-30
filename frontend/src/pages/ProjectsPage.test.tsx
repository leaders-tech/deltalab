/* Test v2 creation and explicit legacy copying in the project list.
Edit these checks when project creation or copying changes. Copy the setup for project list tests. */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectsPage } from "./ProjectsPage";
import { AuthContext } from "../app/auth";
import { postJson } from "../shared/api";

vi.mock("../shared/api", () => ({ postJson: vi.fn() }));
const post = vi.mocked(postJson);
const auth = { user: null, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() };
const legacy = { id: 1, title: "Старый", template: "pendulum", template_name: "Маятник", created_at: "", updated_at: "", measurement_count: 0 };
function open() {
  render(<MemoryRouter initialEntries={["/projects"]}><AuthContext.Provider value={auth}><Routes>
    <Route path="/projects" element={<ProjectsPage />} /><Route path="/projects/:id" element={<h2>Открыт проект</h2>} />
  </Routes></AuthContext.Provider></MemoryRouter>);
}

describe("project versions", () => {
  beforeEach(() => post.mockReset());
  it("creates new projects using v2", async () => {
    post.mockResolvedValueOnce({ projects: [] }).mockResolvedValueOnce({ project: { id: 2 } });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Создать новый проект" }));
    await userEvent.click(screen.getByRole("button", { name: /^Создать$/ }));
    expect(post).toHaveBeenCalledWith("/projects/create", expect.objectContaining({ template: "pendulum-v2" }));
    expect(await screen.findByRole("heading", { name: "Открыт проект" })).toBeInTheDocument();
  });
  it("prevents duplicate copies while pending and reports failure", async () => {
    let rejectCopy!: (error: Error) => void;
    post.mockResolvedValueOnce({ projects: [legacy] }).mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectCopy = reject; }));
    open();
    const button = await screen.findByRole("button", { name: "Создать копию в новом дизайне" });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(post.mock.calls.filter(([path]) => path === "/projects/copy")).toHaveLength(1);
    rejectCopy(new Error("Ошибка копирования"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ошибка копирования");
    await waitFor(() => expect(button).toBeEnabled());
  });
});
