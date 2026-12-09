# Aşama 7 — Akademik Düzenleme ve Bağlamsal Kelime Önerici Ölçümleri (`phase-07-writing-assistant.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Ölçüm Tarihi:** 2026-12-09  
**Referans Donanım:** Windows 11 Pro (`10.0.26200`) • Intel Core i5-12450H • 16 GB RAM • NVIDIA RTX 3050 4 GB VRAM  
**Motorlar:** Deterministik TR/EN Dil ve Okunabilirlik Motoru + Localhost Ollama `qwen3.5:4b` (`think: false`, `temperature: 0.1`, `num_ctx: 4096`, JSON Schema, `anti-evasion`)

---

## 1. Gerçek Localhost `qwen3.5:4b` Ölçümleri (`balanced` & `economic` Profilleri)

| Görev | Dil | Profil | Süre (`ms`) | Hız (`tok/sn`) | Geçerli JSON | Doğrulanan Öneri / Alternatif | Elenen Hayalet | Python RSS (`MB`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `academic_review` (TR akademik paragraf) | `tr-TR` | `article` | `99.505 ms` *(soğuk VRAM yükleme dahil)* | `8,83` | `true` | `3` (tümü metinde birebir eşleşti) | `0` | `46,19 MB` |
| `academic_review` (EN akademik paragraf) | `en-US` | `article` | `10.362 ms` *(sıcak model)* | `13,05` | `true` | `1` (metinde birebir eşleşti) | `0` | `46,80 MB` |
| `word_synonyms` (`"etkili"` — düzeltilmiş TR istemi) | `tr-TR` | `thesis` | `59.189 ms` *(soğuk `economic` yükleme dahil)* | `12,33` | `true` | `4` Türkçe alternatif (`yararlı`, `başarıya yol açan`, `etkin`, `önemli`) | — | `45,94 MB` |
| `word_synonyms` (`"important"`) | `en-US` | `article` | `34.100 ms` *(sıcak model)* | `11,23` | `true` | `4` İngilizce alternatif (`crucial`, `vital`, `imperative`, `significant`) | — | `48,06 MB` |

### GPU VRAM & Bellek Geri Kazanımı (`nvidia-smi`)
- **Başlangıç boşta VRAM:** `0 MB`
- **Aktif `qwen3.5:4b` zirve VRAM:** `2.583 MB` (`4.096 MiB` bütçe içinde)
- **`unload_all(include_ollama=True)` sonrası VRAM:** **`0 MB`** (`ollama_unloaded: true`)

---

## 2. Gerçek Model Testlerinden Çıkarılan Mühendislik Bulguları ve Düzeltmeler

1. **`num_predict` JSON Kesilmesi Önlemi:** İlk gerçek `word_synonyms` testinde `640` token sınırı uzun Türkçe JSON çıktısında kapanış karakterinden önce kesilmeye yol açtı (`json_valid=false`). İstemler kısa ve yoğun (`3–4` öneri, `<= 10–12` kelime/alan) hâle getirilip `num_predict=896` tavanı verilerek `%100` geçerli JSON sağlandı.
2. **Türkçe Kelime Önerici Dil Karışması Düzeltmesi:** İlk TR `word_synonyms` koşusunda `"term"` alanı İngilizce sözcükler (`effective`, `successful`) döndürdü. Sistem isteminde `"term"` alanının kesinlikle Türkçe olması, İngilizce karşılığın yalnızca `"cross_lingual_equivalent"` alanına yazılması zorunlu kılındı; sonraki gerçek koşuda 4/4 geçerli Türkçe alternatif (`yararlı`, `başarıya yol açan`, `etkin`, `önemli`) ve her 3 grup (`academic`, `simpler`, `contextual`) eksiksiz üretildi.
3. **Türkçe Sondan Eklemeli Nedensellik Düzenli İfadesi:** Birim testte `etkilemektedir` örneğiyle yakalanan `\b` sınır hatası düzeltilerek ekli Türkçe fiil biçimleri (`etkile\w*`, `neden ol\w*`, `yol aç\w*`, `ilişki\w*`) kapsandı.
4. **Aşama 8 Hazırlığı (Gözlemlenen Anlam İnceliği):** `tr_review` örneğinde `qwen3.5:4b` sayısal ifadeleri (`r = 0,44; p < 0,05; n = 160`) eksiksiz korudu ancak metinde açıkça yer almayan `"pozitif bir ilişki"` nitelemesini ekledi. Bu gerçek bulgu, Aşama 8'deki tam **Scientific Integrity Guard** (`MiniLM` anlamsal koruma + iddia gücü/yön doğrulaması) katmanının neden zorunlu olduğunu doğrulamaktadır.

---

## 3. Masaüstü Derleme ve Paket Ölçümleri

- **Vite üretim paketi (`dist/`):** Ana paket `1.089,16 kB` JS (`338,10 kB` gzip) • `35,62 kB` CSS (`7,76 kB` gzip) • `10,53 sn` derleme (DOCX kodekleri hâlâ tembel yüklemeyle ayrıdır).
- **Gerçek Tauri 2 Debug EXE (`15,23 MB`):** Pencere açılışı **`1.897 ms`**, boşta Rust Private RAM **`4,41 MB`** (WorkingSet `30,68 MB`), başlangıçta yeni başlatılan Python süreci **`0`**.
- **Playwright 3-DPI E2E & Görsel Denetim:** `1366×768 @ %100` (`7,0 sn`), `1920×1080 @ %125` (`5,3 sn`), `2560×1440 @ %150` (`6,5 sn`) — `3/3` başarılı, `0` konsol hatası, `0` yatay taşma.
