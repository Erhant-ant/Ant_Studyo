import { expect, test } from "@playwright/test";

test("Phase 1 foundation renders cleanly with zero console errors, theme switch, and local CRUD", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text());
    }
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Ant Academic Studio" })).toBeVisible();
  await expect(page.getByText("http://127.0.0.1:11434")).toBeVisible();

  // Verify no horizontal overflow at viewport width
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);

  // Create and search a Turkish document
  await page.getByLabel("Belge Başlığı").fill("Tez Giriş Taslağı");
  await page
    .getByLabel("Örnek Akademik Metin")
    .fill("İstatistiksel anlamlılık (p < 0.05) doğrulanmıştır.");
  await page.getByRole("button", { name: "Yerel Depoya Kaydet" }).click();

  await expect(page.getByRole("heading", { level: 3, name: "Tez Giriş Taslağı" })).toBeVisible();

  // Toggle dark theme and verify attribute
  await page.getByLabel("Tema").selectOption("obsidian-slate");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian-slate");

  // Toggle English locale
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("Local Runtime & Security Posture")).toBeVisible();

  expect(errors).toEqual([]);
});
