# ADR-0001: Tauri 2 + Rust Çekirdeği ve Python `stdin/stdout` NDJSON Alt Süreç Mimarisi

- **Durum:** Önerildi (Aşama 0 — Kullanıcı Onayına Sunuluyor)
- **Tarih:** 2026-12-09
- **İlgili Belgeler:** `ARCHITECTURE.md`, `SECURITY.md`, `PERFORMANCE.md`

## Bağlam
Ant Academic Studio'nun Windows 11 (16 GB RAM, 4 GB VRAM) üzerinde hızlı açılan, boşta düşük RAM tüketen, %100 yerel çalışan ve Python 3.13.16 AI ekosistemini (`PyTorch`, `Transformers`, `Sentence Transformers`, `ONNX Runtime`) güvenle çalıştıran bir masaüstü mimarisine ihtiyacı vardır.

## Karar
1. Masaüstü kabuğu için **Tauri 2 + Rust + WebView2** seçilmiştir (Electron reddedildi).
2. Yerel veri saklama ve arama için gömülü **SQLite + FTS5** seçilmiştir (Docker/Redis/PostgreSQL/Tantivy reddedildi).
3. Rust çekirdeği ile Python AI çalışanı arasındaki varsayılan iletişim **ayrı bir yerel HTTP sunucusu yerine `shell=False` alt süreç (`stdin/stdout` NDJSON mesajlaşması)** olacaktır.
4. `FastAPI`/`Uvicorn` kurulu AI ortamında mevcut olsa da başlangıçta HTTP portu açılmaz; yalnızca ileride harici çoklu istemci bağlantısı gerekirse `127.0.0.1` + rastgele port + oturum belirteci (`X-AAS-Token`) korumasıyla ayrı bir ADR altında değerlendirilir.

## Sonuçlar
- **Artılar:** Port çakışması ve Windows güvenlik duvarı uyarısı yok; yerel SSRF/CSRF saldırı yüzeyi kapalı; uygulama kapandığında veya iş iptal edildiğinde Python süreci kesin olarak sonlandırılır; uygulama boşta açıldığında Python başlatılmadığı için `< 220 MB` RAM hedefine ulaşılır.
- **Eksiler:** Rust tarafında NDJSON çerçeveleme, standart hata (`stderr`) günlük ayıklama ve beklenmedik süreç çökmesinde kontrollü yeniden başlatma mantığı yazılmalıdır.
