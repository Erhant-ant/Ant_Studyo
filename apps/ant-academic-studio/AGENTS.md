# AGENTS.md — Ant Academic Studio Mühendislik ve Agent Kuralları

Bu belge, `apps/ant-academic-studio` üzerinde çalışan tüm insan geliştiriciler ve AI kodlama ajanları (Codex, Antigravity vb.) için bağlayıcı mimari, güvenlik, kalite ve teslimat kurallarını tanımlar.

---

## 1. Kapsam ve Monorepo Sınırları

- **Yalnızca bu dizinde çalış:** `apps/ant-academic-studio/`.
- **Kesinlikle dokunma:** `apps/ant-pdf-studio`, `apps/ant-audio-converter`, `apps/ant-devbox`, `apps/ant-filedrop`, `apps/ant-image-forge` ve **Dokuz Taş** projesi.
- **Git kuralları:** Geliştirme ayrı dalda (`feat/ant-academic-studio`) yapılır. Kullanıcı onayı olmadan `main` dalına merge, force push, `git reset --hard` veya kontrolsüz dosya silme yapılmaz.
- **Ortam bütünlüğü:** Sistem Python (`3.15.0`), Rust, Cargo, Flutter ve diğer global araçlar değiştirilmez; global paket kurulumu/güncellemesi yapılmaz. Mevcut AI ortamını (`%LOCALAPPDATA%\AntAcademicAI\.venv`) değiştirmeden önce bağımlılık analizi yap ve kullanıcı onayı al.

---

## 2. Değiştirilemez Ürün ve Bilimsel Dürüstlük Kuralları

1. **Sıfır Sahte Özellik:** Çalışmayan buton, sahte analiz sonucu, doldurma istatistik veya doğrulanmamış başarı yüzdesi kesinlikle yasaktır. Sol panelde yalnızca tamamlanmış özellikler gösterilir.
2. **%100 Local-First Gizlilik:** Hesap, bulut yüklemesi, telemetri, reklam ve harici CDN yasaktır. Ollama bağlantısı yalnızca `127.0.0.1:11434` ile sınırlıdır. Hugging Face modelleri yalnız `local_files_only=True` ve `trust_remote_code=False` ile yüklenir.
3. **Bilimsel AI Dedektörü Dürüstlüğü:**
   - AI dedektörü asla kesin yazarlık kanıtı olarak gösterilmez.
   - Belge güven skoru (A) ile metin bölümü dağılımı (B) birbirinden ayrı tutulur.
   - Kalibre edilmemiş softmax skorları gerçek olasılık olarak sunulmaz.
   - İkili sınıflandırıcılardan (`BERTurk`, `XLM-R`) basit ortalama ile kesin karar veya doğrulanmamış `Mixed %` uydurulmaz.
   - Kısa metinlerde (`Insufficient Text`) skor uydurulmaz.
4. **Scientific Integrity Guard & Anti-Evasion:**
   - Her düzenleme önerisi sayı, p-değeri, atıf, DOI, olumsuzluk, nedensellik-ilişki ve alt-dize varlığı açısından doğrulanır.
   - Kullanıcı onayı olmadan belge metni değiştirilmez.
   - AI dedektörünü atlatmaya yönelik "humanizer" veya otomatik metin bozma döngüsü **kesinlikle yasaktır**.
   - `deepseek-v4-pro-9b-heretic:latest` akademik düzenleme motorunda varsayılan olarak kullanılmaz.
5. **Türkçe ve İngilizce Birinci Sınıf Destek:** Kullanıcıya görünen metinler i18n kataloglarından (`tr-TR`, `en-US`) gelir; Türkçe `I/İ/ı/i` büyük-küçük harf kuralları bozulmaz.

---

## 3. Aşamalı Geliştirme ve Zorunlu Doğrulama Protokolü

- Aynı anda birden fazla büyük aşamaya başlanmaz. Her aşama sonunda kullanıcı onayı alınarak bir sonraki aşamaya geçilir.
- Her küçük özellikten sonra `TEST_PLAN.md` içindeki 13 adımlı doğrulama protokolü çalıştırılır.
- Mock testlerin geçmesi gerçek AI modelinin çalıştığı anlamına gelmez; Aşama 4+ sonrası gerçek yerel inference testleri zorunludur.
- Her commit öncesi monorepo kökündeki hijyen betiği çalıştırılır:
  ```powershell
  .\scripts\verify-repo.ps1
  ```
- **Kritik Hijyen Kuralı:** Hiçbir metin, kod veya doküman dosyasına kişisel yerel profil yolu (`C:\Users\<kullanıcı>`) yazılmaz; daima `%LOCALAPPDATA%` / `%USERPROFILE%` kullanılır. Model ağırlıkları, SQLite veritabanları ve kullanıcının kişisel tez/araştırma verileri asla Git'e eklenmez.

---

## 4. Kalıcı Dokümantasyon Haritası (Yeni Oturum Başlangıç Noktası)

Sonraki geliştirme oturumları karar bağlamını aşağıdaki dosyalardan okur:
- Yol haritası & ilerleme: `ROADMAP.md`, `CHANGELOG.md`, `FEATURE_MATRIX.md`
- Mimari & kararlar: `ARCHITECTURE.md`, `docs/adr/ADR-0001..0005.md`
- Tasarım & UX: `DESIGN_SYSTEM.md`
- Güvenlik, performans, test & modeller: `SECURITY.md`, `PERFORMANCE.md`, `TEST_PLAN.md`, `MODEL_REGISTRY.md`, `LICENSES.md`, `KNOWN_ISSUES.md`
- Aşama 0 araştırma raporları:
  - `docs/research/competitor-analysis.md`
  - `docs/research/user-feedback-analysis.md`
  - `docs/research/academic-literature-review.md`
  - `docs/research/feature-comparison.md`
  - `docs/research/feature-adoption-matrix.md`
  - `docs/research/technology-evaluation.md`
  - `docs/research/source-register.md`
  - `docs/benchmarks/README.md`
