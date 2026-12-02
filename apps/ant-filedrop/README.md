# Ant FileDrop *(Coming Soon — Architecture & Spec Ready)*

> **Status:** 🚧 Planned — Architecture & Engineering Specification Published  
> **Replaces Paid Software:** WeTransfer Pro, AirDrop (Windows ↔ Android/iOS/Linux), Loom / Bandicam paid screen recorders  
> **Privacy Model:** Local LAN direct streaming (no cloud staging servers) + local FFmpeg capture.

🇹🇷 **Türkçe Özet:** **Ant FileDrop**, aynı Wi-Fi/LAN ağındaki bilgisayar ve telefonlar arasında boyut sınırı olmadan doğrudan dosya/pano aktarımı yapan (WeTransfer/AirDrop alternatifi) ve ayrıca masaüstünde reklamsız, filigransız yerel ekran + ses kaydı alabilen (Loom alternatifi) açık kaynak uygulamadır.

---

## Core Capabilities (Planned v1.0)

- **Zero-Cloud LAN Drop:** Generate a local QR code / ephemeral PIN URL so any phone or laptop on the same LAN sends/receives multi-GB files directly via browser — no mobile app install required on peers.
- **Explicit Pairing & Confirmation:** Every incoming file transfer requires receiver PIN/approval on screen before writing bytes to disk.
- **Clipboard & Text Bridge:** Instant encrypted short text/link handoff across devices on your local Wi-Fi.
- **Local Screen & Audio Studio:** Integrated **FFmpeg** (`gdigrab` / `ddagrab` + WASAPI audio) recorder producing clean MP4/WebM/GIF clips with zero watermarks or recording time limits.

## Planned Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **LAN Core & Streaming** | Python 3.13, FastAPI, Chunked Streaming, TLS (self-signed ephemeral fingerprint), WebSockets | Handles multi-GB files in fixed RAM footprint |
| **Screen Capture Engine** | Bundled SHA-256 verified FFmpeg (`shell=False`) | Hardware-friendly local capture without paid SaaS telemetry |
| **UI** | Flutter Web (Material 3 + QR display + transfer progress & recorder controls) | Clean desktop/mobile responsive peer web UI |

See **[SPEC.md](SPEC.md)** for threat model, PIN rate-limiting, LAN bind opt-in security, and test plan.
