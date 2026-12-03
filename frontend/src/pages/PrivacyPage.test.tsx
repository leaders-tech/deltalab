/*
This file tests the privacy page: every section is there and the page says the Google email is not stored.
Edit this file when the privacy page changes.
Do not copy this file.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrivacyPage } from "./PrivacyPage";

describe("PrivacyPage", () => {
  it("shows every section", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Конфиденциальность" })).toBeInTheDocument();
    for (const title of ["Аккаунт", "Ваша работа", "Сообщения о проблемах", "Cookie", "Кому мы передаём данные", "Удаление"]) {
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    }
    expect(screen.getByText(/Почту из Google мы читаем один раз/)).toBeInTheDocument();
  });
});
