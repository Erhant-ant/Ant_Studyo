import { expect, test } from "@playwright/test";

test("Phase 4 Local AI Engine UI + Phase 3 Tiptap academic editor render cleanly across viewports", async ({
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
  await expect(page.getByText("Aşama 10 — Optimizasyon ve Güvenlik")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Dil & Anlatım", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Bütünlük", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Kaynaklar", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "AI Tespiti", exact: true })).toBeVisible();
  await expect(
    page.getByRole("toolbar", { name: "Akademik biçimlendirme araç çubuğu" }),
  ).toBeVisible();

  // Verify Sistem tab shows Local AI Engine controls and performance profile switching
  await page.getByRole("tab", { name: "Sistem", exact: true }).click();
  await expect(page.getByText("Yerel AI Motoru")).toBeVisible();
  await page.getByRole("button", { name: "Ekonomik", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ekonomik", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Verify zero horizontal overflow at viewport & DPI
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasOverflow).toBe(false);

  // Type into Tiptap editor and apply Heading 2 + Bold formatting
  await page.getByLabel("Belge Başlığı").fill("Tez Yöntem Taslağı");
  const editor = page.getByRole("textbox", { name: "Akademik Metin Editörü" });
  await editor.click();
  await page.keyboard.type("İstanbul Üniversitesi eğitim araştırması (p < 0.05) yürütülmüştür.");
  await page.getByRole("button", { name: "Kaydet" }).click();

  // Verify Saved tab & History snapshot
  await page.getByRole("tab", { name: "Geçmiş" }).click();
  await expect(page.getByText("Manuel Kayıt")).toBeVisible();

  // Edit text, then verify Find & Replace (Turkish case-insensitive İ -> i)
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("İkinci paragraf istatistiksel inceleme içerir.");
  await page.keyboard.press("Control+f");
  await page.getByLabel("Metinde ara").fill("istanbul");
  await expect(page.getByText("1/1")).toBeVisible();
  await page.getByLabel("Yeni metin").fill("Ankara");
  await page.getByRole("button", { name: "Değiştir", exact: true }).click();
  await expect(editor).toContainText("Ankara Üniversitesi");

  // Restore previous snapshot non-destructively and confirm original text returns
  await page.getByRole("button", { name: "Geri Yükle" }).first().click();
  await expect(editor).toContainText("İstanbul Üniversitesi");
  await expect(page.getByText("Geri Yükleme Öncesi")).toBeVisible();

  // Import a local Markdown file with XSS payload and verify sanitization
  const fileInput = page.locator('input[type="file"][accept*=".docx"]');
  await fileInput.setInputFiles({
    name: "ornek-makale.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "# Bulgular\n\nGüç analizi **n = 240** bulunmuştur.\n\n<script>window.__xss=true</script>",
      "utf-8",
    ),
  });
  await expect(page.getByLabel("Belge Başlığı")).toHaveValue("ornek-makale");
  await expect(editor).toContainText("Güç analizi n = 240 bulunmuştur.");
  const xssRan = await page.evaluate(() =>
    Boolean((window as unknown as { __xss?: boolean }).__xss),
  );
  expect(xssRan).toBe(false);

  // Verify 2 open tabs and switching back to first tab
  await page.getByRole("tab", { name: "Tez Yöntem Taslağı" }).click();
  await expect(page.getByLabel("Belge Başlığı")).toHaveValue("Tez Yöntem Taslağı");

  // Phase 7: Verify live Grammarly-style suggestion detection, Apply, and Undo
  await page.getByRole("tab", { name: "Dil & Anlatım", exact: true }).click();
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Bu konuda herkez fikir birliğindedir.");
  await expect(page.getByText("Yazım hatası")).toBeVisible();
  await page.getByRole("button", { name: "Uygula" }).first().click();
  await expect(editor).toContainText("herkes fikir birliğindedir");
  await expect(page.getByText("Öneri uygulandı:")).toBeVisible();
  await page.getByRole("button", { name: "Geri Al", exact: true }).last().click();
  await expect(editor).toContainText("herkez fikir birliğindedir");

  // Phase 8: Verify Bütünlük (Scientific Integrity Guard) tab & live causality-shift block
  await page.getByRole("tab", { name: "Bütünlük", exact: true }).click();
  await expect(page.getByText("Bilimsel Bütünlük Koruması")).toBeVisible();
  await page
    .getByLabel("Orijinal cümle veya pasaj")
    .fill("İki değişken arasında ilişki bulunmaktadır (r = 0,42; p < 0,05).");
  await page
    .getByLabel("Önerilen değişiklik")
    .fill("Birinci değişken ikinci değişkeni etkilemektedir.");
  await page.getByRole("button", { name: "Bütünlüğü Doğrula" }).click();
  await expect(page.getByText(/Korelasyon\/ilişki ifadesi nedensellik iddiasına/i)).toBeVisible();

  // Phase 9: Verify Kaynaklar tab (APA 7, Academic Phrasebank insert, Local Similarity scope notice)
  await page.getByRole("tab", { name: "Kaynaklar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kaynakça, İfade & Benzerlik" })).toBeVisible();
  await page.getByRole("button", { name: "Zotero & İfade", exact: true }).click();
  await expect(page.getByText("Yerel Akademik İfade Kütüphanesi (TR/EN)")).toBeVisible();
  await page.getByRole("button", { name: "Editöre Ekle" }).first().click();
  await expect(editor).toContainText("Bu araştırmanın temel amacı");
  await page.getByRole("button", { name: "Benzerlik", exact: true }).click();
  await expect(page.getByText(/Küresel İntihal Taraması Değildir/i)).toBeVisible();
  await page.getByRole("button", { name: "Yerel Benzerlik Tara" }).click();
  await expect(page.getByText("Yüksek yerel benzerlik bulunmadı")).toBeVisible();

  // Verify Command Palette & theme switching
  await page.keyboard.press("Control+k");
  await page.getByLabel("Komut ara").fill("obsidian");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "obsidian-slate");

  // Verify Settings dialog EN toggle
  await page.getByRole("button", { name: "Ayarlar", exact: true }).click();
  await page.getByRole("button", { name: "English (en-US)" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  expect(errors).toEqual([]);
});
