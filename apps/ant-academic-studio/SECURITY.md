# Güvenlik ve Gizlilik Mimarisi (`SECURITY.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Aşama:** Aşama 0 — Tehdit Modeli ve Güvenlik Politikası  
**Tarih:** 2026-12-09  

---

## 1. Değiştirilemez Gizlilik İlkeleri (Local-First)

Varsayılan kurulum ve çalışma düzeninde:
- **Hesap ve kimlik doğrulama zorunluluğu yoktur.**
- **Bulut bağlantısı, telemetri, çökme raporu SaaS'ı, analitik SDK'sı ve reklam yoktur.**
- **Harici font/ikon/script CDN'i yoktur** (tüm `.woff2` fontlar ve ikonlar yerel paketlenir; katı CSP uygulanır).
- **Kullanıcı belgeleri asla harici sunuculara gönderilmez.**
- **İsteğe bağlı çevrimiçi özellikler (Aşama 9 Crossref / OpenAlex tekil DOI doğrulaması):** Varsayılan olarak **KAPALIDIR**. Yalnızca kullanıcının açık onayıyla, yalnızca tekil DOI veya kaynak başlığı gönderilir; belge metninin tamamı asla dışarı çıkmaz.

---

## 2. Tehdit Modeli ve Somut Önlemler

| Tehdit Sınıfı | Saldırı Yüzeyi | Zorunlu Önlem | Doğrulama Aşaması |
| :--- | :--- | :--- | :---: |
| **XSS & HTML Enjeksiyonu** | İçe aktarılan DOCX/HTML/Markdown veya yapıştırılan zengin metin | Tiptap şema beyaz listesi + yerel `DOMPurify` (veya native Sanitizer API) ile katı arındırma; katı CSP (`default-src 'self'; script-src 'self'; connect-src 'self'`). | Aşama 2–3 & 10 |
| **Prompt Injection** | Belge metni içine gizlenmiş `"Ignore previous instructions..."` komutları (Ollama `qwen3.5:4b`) | Sistem yönergesi ile kullanıcı metnini katı yapısal sınırlarla ayırma, `format` JSON Schema zorlaması, LLM'e hiçbir dosya/araç/komut yetkisi vermeme, her çıktıyı `Scientific Integrity Guard` ve Zod ile doğrulama. | Aşama 4, 7, 8 & 10 |
| **Path Traversal** | Dosya açma/dışa aktarma, DOCX/ZIP içindeki `../` girdileri | Kanonik yol doğrulaması (`canonicalize` + `starts_with` kapsama kontrolü), `..`, mutlak yol ve null byte reddi; Windows yasaklı aygıt adları (`CON`, `NUL`, `PRN` vb.) reddi. | Aşama 1, 3 & 10 |
| **Zip Bomb & Zararlı DOCX/PDF** | Yüksek sıkıştırma oranlı `.docx` (ZIP) veya derin XML entity (Billion Laughs) dosyaları | Sıkıştırılmamış azami bayt sınırı (`MAX_UNCOMPRESSED_BYTES`), azami girdi sayısı (`MAX_FILES`), sıkıştırma oranı tavanı (`MAX_COMPRESSION_RATIO`), DTD/harici XML entity tamamen kapalı. | Aşama 3 & 10 |
| **SQL Injection** | Belge başlığı, arama sorgusu, FTS5 sorgusu, kişisel sözlük | Tüm SQLite sorgularında %100 parametreli sorgular (`rusqlite` params); FTS5 kullanıcı girdisinin özel operatör kaçışı (sanitization). | Aşama 1, 3 & 10 |
| **Büyük Dosya / Bozuk Unicode DoS** | 100 MB+ metin, milyonlarca birleşen karakter, eşleşmeyen surrogate | Açılışta boyut/karakter sınırı uyarısı, geçersiz UTF-8 reddi, chunking ile sınırlı bellek kullanımı, iptal edilebilir görev kuyruğu. | Aşama 3–5 & 10 |
| **Güvensiz Shell / Komut Enjeksiyonu** | Rust → Python worker başlatma | Asla `cmd /C`, `powershell -Command` veya `shell=True` kullanılmaz; doğrudan yürütülebilir yol + argüman dizisi (`Command::new(python_path).args([...])`). | Aşama 4 & 10 |
| **Yetkisiz Ağ Erişimi (SSRF / Model İndirme)** | Ollama bağlantısı ve Hugging Face model yükleme | Ollama URL'si katı biçimde `http://127.0.0.1:11434` veya `http://localhost:11434` ile sınırlandırılır; dış host reddedilir. Hugging Face yüklemesinde `local_files_only=True` ve `HF_HUB_OFFLINE=1` zorunludur. | Aşama 4 & 10 |
| **Model Tedarik Zinciri & Pickle RCE** | Hugging Face model yükleme | **`trust_remote_code=False` zorunludur.** Yalnız `safetensors` ağırlıkları tercih edilir (`use_safetensors=True`); `MODEL_REGISTRY.md` içindeki bilinen snapshot hash ve SHA-256 bütünlük doğrulaması yapılır. | Aşama 4–5 & 10 |
| **Tauri IPC Aşırı Yetki** | Frontend → Rust komutları | Tauri 2 `capabilities` dosyasında yalnızca tanımlı komutlar ve kullanıcı dosya seçici (dialog) kapsamındaki yollar yetkilendirilir; geniş `fs:allow-all` veya `shell:allow-execute` verilmez. | Aşama 1 & 10 |

---

## 3. Depo ve Veri Hijyeni Kuralları

- Kullanıcının kişisel tez dosyaları, araştırma verileri, anket katılımcı kayıtları, yerel SQLite veritabanları, model ağırlıkları (`.safetensors`, `.bin`, `.gguf`, `.onnx`) ve API anahtarları **asla Git deposuna eklenmez**.
- Her commit öncesi monorepo kökündeki `.\scripts\verify-repo.ps1` çalıştırılarak yerel kullanıcı profil yolu (`USERPROFILE`), gizli anahtar ve derleme/veritabanı artığı sızıntısı olmadığı doğrulanır.
- Hata günlükleri (logs) hiçbir zaman kullanıcının belge içeriğini ham olarak diske yazmaz; yalnızca anonim hata kodları, süreler ve teknik yığın izleri kaydedilir.
