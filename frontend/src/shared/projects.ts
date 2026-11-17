/*
This file keeps the list of lab templates and small text helpers for project cards.
Edit this file when a template is added or becomes ready, or when card texts change.
Copy a helper here when another page needs a small formatting function.
*/

export type Template = { id: string; name: string; description: string; ready: boolean };

export const TEMPLATES: Template[] = [
  {
    id: "pendulum",
    name: "Математический маятник",
    description: "Соберите маятник на штативе, измерьте длину и период, постройте T²(l) и найдите g.",
    ready: true,
  },
  { id: "spring", name: "Пружинный маятник", description: "Жёсткость пружины и период колебаний груза.", ready: false },
  { id: "pulley", name: "Блоки", description: "Два груза через блок: ускорение и второй закон Ньютона.", ready: false },
  { id: "incline", name: "Наклонная плоскость", description: "Время спуска бруска и коэффициент трения.", ready: false },
];

const dateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function measurementsLabel(count: number): string {
  const tens = count % 100;
  const ones = count % 10;
  const word = tens >= 11 && tens <= 14 ? "измерений" : ones === 1 ? "измерение" : ones >= 2 && ones <= 4 ? "измерения" : "измерений";
  return count === 0 ? "Нет измерений" : `${count} ${word}`;
}
