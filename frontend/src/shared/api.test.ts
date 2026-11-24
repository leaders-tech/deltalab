/*
This file tests the shared browser API helper and its path-based request contract.
Edit this file when API base paths, the session refresh, or how bodies are sent change.
Copy this file when you add tests for another small shared browser helper.
*/

import { afterEach, describe, expect, it, vi } from "vitest";

describe("shared api helper", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("prefixes JSON requests with the configured API base path once", async () => {
    vi.stubEnv("VITE_BACKEND_URL", "/api/");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: { saved: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { postJson } = await import("./api");
    const data = await postJson<{ saved: boolean }>("/projects/list");

    expect(data).toEqual({ saved: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/projects/list",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
  });

  it("builds full API URLs for beacons", async () => {
    const { apiUrl } = await import("./api");
    expect(apiUrl("/projects/save")).toBe("/api/projects/save");
    expect(apiUrl("projects/save")).toBe("/api/projects/save");
  });

  it("turns connection failures into a readable ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const { postJson, ApiError } = await import("./api");
    await expect(postJson("/projects/list")).rejects.toBeInstanceOf(ApiError);
    await expect(postJson("/projects/list")).rejects.toMatchObject({
      status: 0,
      code: "network_error",
      message: "Нет связи с сервером. Проверьте интернет и попробуйте снова.",
    });
  });

  it.each([
    ["", "empty_response"],
    ["<html>Gateway error</html>", "invalid_json"],
  ])("reports invalid server responses without a JSON parsing crash", async (body, code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 502 })));
    const { postJson } = await import("./api");
    await expect(postJson("/projects/list")).rejects.toMatchObject({ status: 502, code });
  });

  it("refreshes the login cookie once and repeats a request that got 401", async () => {
    const jsonResponse = (status: number, payload: unknown) =>
      new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { ok: false, error: { code: "not_authenticated", message: "Login is required." } }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true, data: { user: { id: 1 } } }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true, data: { notes: [] } }));
    vi.stubGlobal("fetch", fetchMock);

    const { postJson } = await import("./api");
    await expect(postJson("/projects/list")).resolves.toEqual({ notes: [] });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/projects/list", "/api/auth/refresh", "/api/projects/list"]);
  });

  it("does not try to refresh after a 401 from an auth endpoint", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: false, error: { code: "not_authenticated", message: "Login is required." } }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const { postJson } = await import("./api");
    await expect(postJson("/auth/me")).rejects.toMatchObject({ status: 401, code: "not_authenticated" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the original 401 error when the refresh also fails", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(
        async () => new Response(JSON.stringify({ ok: false, error: { code: "not_authenticated", message: "Login is required." } }), { status: 401 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { postJson } = await import("./api");
    await expect(postJson("/projects/list")).rejects.toMatchObject({ status: 401, message: "Login is required." });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sends FormData as multipart without a JSON header and repeats it after a refresh", async () => {
    const jsonResponse = (status: number, payload: unknown) =>
      new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { ok: false, error: { code: "not_authenticated", message: "Login is required." } }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true, data: { user: { id: 1 } } }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true, data: { id: 7, files: 0 } }));
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("message", "Шар не тянется");
    const { postJson } = await import("./api");
    await expect(postJson("/reports/create", form)).resolves.toEqual({ id: 7, files: 0 });
    const [firstUrl, firstInit] = fetchMock.mock.calls[0];
    const [lastUrl, lastInit] = fetchMock.mock.calls[2];
    expect(firstUrl).toBe("/api/reports/create");
    expect(lastUrl).toBe("/api/reports/create");
    expect(firstInit.body).toBe(form);
    expect(lastInit.body).toBe(form);
    expect(firstInit.headers).toBeUndefined();
  });

  it("downloads a file and reads its name, or throws the JSON error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("PK", { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="r.zip"' } }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: { code: "too_large", message: "Слишком много." } }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const { postForFile } = await import("./api");
    const file = await postForFile("/admin/reports/archive", { ids: [1], text: "x" });
    expect(file.filename).toBe("r.zip");
    expect(await file.blob.text()).toBe("PK");
    await expect(postForFile("/admin/reports/archive", { ids: [1], text: "x" })).rejects.toMatchObject({
      status: 400,
      code: "too_large",
      message: "Слишком много.",
    });
  });
});
