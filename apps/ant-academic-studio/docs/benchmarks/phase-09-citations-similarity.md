# Aşama 9 Gerçek Ölçümleri — Akademik Kaynakça, APA 7, Zotero, Yerel İfade Kütüphanesi ve Yerel Benzerlik (`phase-09-citations-similarity.md`)

**Proje:** Ant Academic Studio (`apps/ant-academic-studio`)  
**Tarih:** 2026-12-09  
**Donanım:** Windows 11 Pro • Intel Core i5-12450H • 16 GB RAM • RTX 3050 4 GB VRAM  
**AI Ortamı:** `%LOCALAPPDATA%\AntAcademicAI\.venv` (`Python 3.13.16`, `torch 2.15.0+cpu`, `sentence-transformers 6.3.0`, `httpx 0.29.0`)

---

## 1. Gerçek Çevrim Dışı `MiniLM-L12-v2` Yerel Benzerlik Ölçümü (`balanced` profil)

Aktif belgede `5` akademik paragraf (`P0` Türkçe atıfsız yeniden ifade, `P1`–`P2` birebir yinelenen paragraf, `P3` İngilizce tırnak içi alıntılı ve atıflı pasaj, `P4` alakasız kontrol paragrafı) ile yerel kütüphanede `2` belge (`TR` ve `EN`, toplam `7` paragraf tek toplu `batch` kodlama) karşılaştırılmıştır:

| Ölçüm | Gerçek Değer | Not |
| :--- | :---: | :--- |
| Soğuk tarama (`torch` + `MiniLM-L12-v2` ilk yükleme dahil) | **`12.790 ms`** | Yalnız `local_files_only=True`, `trust_remote_code=False` |
| Sıcak tarama (model bellekteyken 7 paragraf + skorlama) | **`62 ms`** | Tek toplu (`batch`) 384-boyutlu gömme |
| Başlangıç Python worker RAM (RSS) | `42,5 MB` | `torch` henüz yüklenmeden |
| Zirve RAM (MiniLM bellekte) | `1.119,8 MB` | 16 GB RAM bütçesi içinde güvenli |
| `unload_all` sonrası RAM | **`431,7 MB`** | **`688,1 MB` RAM anında serbest bırakıldı** |

### Hibrit (`MiniLM-L12-v2` + `4-Gram Jaccard` + Alıntı/Atıf) Sınıflandırma Bulguları

| Senaryo | Kapsam | `MiniLM` Kosinüs | `4-Gram` Jaccard | Doğrudan Alıntı | Atıflı | Sınıflandırma Sonucu |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `P1 ↔ P2` (Birebir belge içi yineleme) | `self_duplicate` | **`1,0000`** | `1,0000` | Hayır | Hayır | `duplicate_paragraph` ✅ |
| `P3 ↔ EN Yerel Belge` (Tırnak + `(Smith, 2024)`) | `local_library` | **`0,9176`** | `0,8000` | **Evet** | **Evet** | `direct_quote_overlap` ✅ |
| `P0 ↔ TR Yerel Belge` (Atıfsız Türkçe yeniden ifade) | `local_library` | **`0,8359`** | **`0,0000`** | Hayır | Hayır | **`uncited_high_similarity`** ✅ |
| `P4` (Alakasız kontrol — Kuzey Atlantik akıntıları) | Kontrol | Eşik altı | `0,0000` | Hayır | Hayır | **0 yanlış pozitif** ✅ |

**Ampirik Bulgu:** `P0` Türkçe yeniden ifade senaryosunda tek başına `4-gram` sözcük çakışması **`0,0000`** (sıfır eşleşme) döndürürken, çevrim dışı çok dilli `MiniLM-L12-v2` anlamsal çakışmayı **`0,8359`** ile yakalayıp atıfsız yüksek benzerlik olarak işaretlemiştir. Tırnak içi ve atıflı `P3` pasajı ise `direct_quote_overlap` olarak ayrıştırılmıştır.

---

## 2. Gizlilik, Güvenlik ve Bilimsel Dürüstlük Doğrulamaları

- **Küresel İntihal İddiası Yok:** Her tarama çıktısında ve `Benzerlik` sekmesinde yalnızca aktif belge ile kullanıcının yerel SQLite belgelerinin karşılaştırıldığı, Turnitin/iThenticate kapalı veri tabanlarının eşdeğeri olmadığı açıkça belirtilir.
- **Opt-in Crossref / OpenAlex DOI Doğrulama Kilidi:** Varsayılan olarak kapalıdır (`explicit_user_consent=False` hem Rust `queue/mod.rs`, hem Python `doi_lookup.py`, hem de istemci onay kutusu düzeyinde zorunlu kilitlidir). İzin verildiğinde yalnızca sözdizimi doğrulanan tek bir DOI (`10.xxxx/...`) gönderilir; belge metni asla dışarı aktarılmaz.
- **Sahte Kaynak İddiası Yok:** Başarısız veya `404` dönen Crossref/OpenAlex yanıtları asla kaynağın sahte olduğunu iddia etmez (`HONESTY_NOTE`).
- **Sıfır Yeni Bağımlılık:** `Cargo.toml`, `package.json` ve `%LOCALAPPDATA%\AntAcademicAI\.venv` üzerinde hiçbir yeni paket kurulmadan BibTeX (`.bib`), RIS (`.ris`), CSL-JSON (`.json`), APA 7 çapraz denetimi ve 54 özgün TR/EN akademik ifade kalıbı eklendi.

---

## 3. Gerçek Masaüstü (Tauri 2 Debug EXE) ve Paket Ölçümleri

| Ölçüm | Değer | Not |
| :--- | :---: | :--- |
| Vite üretim ön yüz paketi (`dist/`) | `1.187,89 kB` JS (`366,17 kB` gzip) • `36,31 kB` CSS (`7,85 kB` gzip) | `11,86 sn` derleme (DOCX kodekleri hâlâ tembel yüklemeyle ayrıdır) |
| Tauri 2 Debug EXE boyutu | `15,44 MB` | `src-tauri/target/debug/ant-academic-studio.exe` |
| Gerçek Tauri pencere açılışı | **`2.063 ms`** | Soğuk/sıcak açılışta 0 Python süreci |
| Boşta Rust ana süreç RAM (Private / WorkingSet) | **`4,32 MB`** / `27,98 MB` | `NEW_PYTHON_SPAWNED=0` |
| Canlı SQLite şema göçü (`v3 → v4`) | Başarılı (`references_library` oluşturuldu, `13` tablo) | `%LOCALAPPDATA%\com.antstudyo.academic-studio\ant-academic-studio.sqlite3` |
| Playwright 3-DPI E2E (`1366@100%`, `1920@125%`, `2560@150%`) | **`3/3` başarılı (`23,0 sn`)** | 0 konsol hatası, 0 yatay taşma |
