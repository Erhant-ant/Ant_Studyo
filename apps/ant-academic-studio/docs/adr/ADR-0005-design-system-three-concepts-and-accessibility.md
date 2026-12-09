# ADR-0005: Üç Özgün Tema Konsepti, WCAG 2.2 AA/AAA ve Yerel Font Lisans Politikası

- **Durum:** Önerildi (Aşama 0 — Kullanıcı Onayına Sunuluyor)
- **Tarih:** 2026-12-09
- **İlgili Belgeler:** `DESIGN_SYSTEM.md`, `LICENSES.md`, `TEST_PLAN.md`

## Bağlam
Arayüz kalitesi projenin birincil gereksinimlerinden biridir. Başlangıç renk paleti üzerinde yapılan WCAG 2.2 kontrast testinde `#059669` renginin beyaz üzerinde `3.77:1` (normal metin için yetersiz), `#FACC15` sarısının ise metin olarak erişilemez olduğu tespit edilmiştir. Ayrıca `Times New Roman` Monotype/Microsoft mülkiyetinde tescilli bir fonttur ve uygulama içine yeniden dağıtılamaz.

## Karar
1. **Üç Özgün Tema Tek Token Sözleşmesiyle:** `Emerald Desk (Light)`, `Obsidian Slate (Dark)` ve `Scholarly Paper` CSS custom properties üzerinden tek sistemde sunulur; ek tema bakım maliyeti sıfıra yakın tutulur.
2. **İyileştirilmiş Kontrast Kuralları:** İkincil metin `#64748B` yerine `#475569` (`7.58:1` AAA) olarak yükseltilir; `#059669` yalnızca büyük ikon/kenarlık aksanı olarak kullanılır; AI sarı vurgusu daima yumuşak dolgu (`#FEF9C3`) + koyu metin (`#182522`) + koyu kehribar etiket (`#854D0E`) + kesikli alt çizgi/ikon ile birlikte gösterilir.
3. **Font Lisans Güvenliği:** `Inter`, `Source Serif 4`, `JetBrains Mono` ve `Liberation Serif` **SIL OFL 1.1** ile yerel `.woff2` olarak paketlenir (sıfır CDN). `Times New Roman` dosyaları **asla paketlenmez**; Tez Modunda CSS font yığını `font-family: "Times New Roman", "Liberation Serif", Georgia, serif` olarak tanımlanır (Windows'ta yerel sistem fontunu, diğer durumlarda metrik eşdeğer OFL fontu kullanır).

## Sonuçlar
- **Artılar:** Tam telif güvenliği, sıfır ağ çağrısı, WCAG 2.2 AA/AAA ve renk körlüğü uyumluluğu.
- **Eksiler:** `Times New Roman` yüklü olmayan ortamlarda metrik eşdeğer `Liberation Serif` devreye girer (sayfa/satır kırılımı uyumlu kalır).
