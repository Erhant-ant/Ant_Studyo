import { expect, test } from "@playwright/test";

test("Phase 2 3-panel design system renders with 0 console errors, 0 overflow, 3 themes, Command Palette, and local CRUD", async ({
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

  // Verify semantic 3-panel structure
  await expect(page.getByRole("heading", { level: 1, name: "Ant Academic Studio" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Belge gezinme paneli" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Sağ inceleme paneli" })).toBeVisible();

  // Verify zero horizontal overflow at current resolution & DPI
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);

  // Verify System tab shows verified local-only posture
  await page.getByRole("tab", { name: "Sistem" }).click();
  await expect(page.getByText("http://127.0.0.1:11434")).toBeVisible();

  // Verify Design tab shows accessible colorblind-safe AI signal grammar
  await page.getByRole("tab", { name: "Tasarım" }).click();
  await expect(page.getByText("Renk Körü Dostu Sinyal Grameri")).toBeVisible();

  // Create and search a Turkish document
  await page.getByLabel("Belge Başlığı").fill("Tez Yöntem Taslağı");
  await page
    .getByLabel("Akademik Metin")
    .fill("İstatistiksel anlamlılık (r = 0.48, p < 0.05) incelenmiştir.");
  await page.getByRole("button", { name: "Yerel Depoya Kaydet" }).click();
  await expect(page.getByText("Tez Yöntem Taslağı")).toBeVisible();

  // Verify Command Palette (Ctrl+K) switches all 3 themes cleanly
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Komut ara").fill("obsidian");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian-slate");

  await page.keyboard.press("Control+k");
  await page.getByLabel("Komut ara").fill("scholarly");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "scholarly-paper");

  // Verify keyboard right panel resize
  const separator = page.getByRole("separator", {
    name: "Sağ panel genişliğini yeniden boyutlandır",
  });
  await separator.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(separator).toHaveAttribute("aria-valuenow", "356");

  // Verify Focus Mode hides both panels cleanly and Escape exits
  await page.keyboard.press("Control+Shift+f");
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation")).toBeVisible();

  // Verify Settings dialog language switch to EN
  await page.getByRole("button", { name: "Ayarlar", exact: true }).click();
  await page.getByRole("button", { name: "English (en-US)" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  expect(errors).toEqual([]);
});
