import { expect, test } from "@playwright/test";

test("guests can explore the example and reach sign-in without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Проверка отчётов по практике");
  await page.getByRole("button", { name: "Остановить анимацию" }).click();
  await expect(page.getByRole("button", { name: "Включить анимацию" })).toBeVisible();
  await page.getByRole("link", { name: "Смотреть демо" }).click();
  await expect(page).toHaveURL(/#demo$/);
  await page.getByRole("button", { name: "Проверить пример" }).click();
  await expect(page.getByText("В документе 10 мм")).toBeVisible();
  await page.getByRole("button", { name: "Показать сводку" }).click();
  await expect(page.getByText("Проверено 12 работ")).toBeVisible();
  await page.getByRole("button", { name: "Сначала" }).click();
  await expect(page.getByRole("button", { name: "Проверить пример" })).toBeVisible();

  await page.getByText("Как получить доступ?").click();
  await expect(page.getByText(/Обратитесь к администратору вашего университета/)).toBeVisible();
  await page.getByRole("link", { name: "Войти в кабинет" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email")).toBeVisible();
  await page.getByRole("link", { name: /PracticeFlow/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/groups");
  await expect(page).toHaveURL(/\/login$/);
});

test("mobile landing respects reduced motion and language preferences", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  const language = page.getByRole("combobox");
  await language.selectOption("kk");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Практика есебін тексеру");
  await language.selectOption("en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Review internship reports");
  await expect(page.getByRole("button", { name: "Pause animation" })).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("link", { name: "Get started" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("guests can compare formatting and browse the sample group slides", async ({ page }) => {
  await page.goto("/");
  const report = page.getByRole("region", { name: "Что видно в отчёте" });
  await expect(report.getByText("14 пт")).toBeVisible();
  await report.getByRole("button", { name: "Левое поле" }).click();
  await expect(report.getByText("10 мм")).toBeVisible();
  await expect(report.getByText("20 мм")).toBeVisible();
  const spacing = report.getByRole("button", { name: "Межстрочный интервал" });
  await spacing.click();
  await expect(spacing).toHaveAttribute("aria-pressed", "true");
  await expect(report.getByText("1,5")).toBeVisible();

  await page.getByRole("link", { name: "Сводка по группе" }).click();
  await expect(page).toHaveURL(/#slides$/);
  const slides = page.getByRole("region", { name: "Разбор ошибок на занятии" });
  const next = slides.getByRole("button", { name: "Следующий слайд" });
  await next.click();
  await expect(slides.getByText("Пример со второй страницы")).toBeVisible();
  await expect(slides.getByText("20 мм")).toBeVisible();
  await next.click();
  await expect(slides.getByText("Совет преподавателя")).toBeVisible();
  await next.click();
  await expect(slides.getByText("1 / 3")).toBeVisible();
  await slides.getByRole("button", { name: "Предыдущий слайд" }).click();
  await expect(slides.getByText("3 / 3")).toBeVisible();
  await page.getByText("Попадут ли имена студентов в презентацию?").click();
  await expect(page.getByText(/Перед скачиванием просмотрите свой текст/)).toBeVisible();
});
