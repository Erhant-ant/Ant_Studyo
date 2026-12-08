<div align="center">
  <h1>Ant FileDrop <em>(Coming Soon — Architecture &amp; Spec Ready)</em></h1>
  <p>
    <strong>Free Local Wi-Fi File Transfer (Cross-OS AirDrop &amp; WeTransfer Pro Alternative) + Ad-Free, Watermark-Free Local Screen &amp; Audio Recorder (Loom Alternative)</strong>
  </p>

  <p>
    <a href="README.md"><strong>🇬🇧 English (Primary)</strong></a>
    &nbsp;|&nbsp;
    <a href="README.tr.md">🇹🇷 Türkçe</a>
    &nbsp;|&nbsp;
    <a href="../../README.md">🏠 Back to Ant_Studyo Suite</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Status-Spec%20Published-F59E0B?style=for-the-badge" alt="Status: Spec Published" />
    <img src="https://img.shields.io/badge/Transfer-Direct%20LAN%20QR%20%2B%20PIN-06B6D4?style=for-the-badge" alt="Direct LAN QR + PIN" />
    <img src="https://img.shields.io/badge/Recorder-Zero%20Watermarks-22C55E?style=for-the-badge" alt="Zero Watermarks" />
  </p>
</div>

---

## 🖼️ Planned Visual Workflow

```mermaid
flowchart LR
    PC["PC (Windows / Linux / macOS)<br/>Opens Ant FileDrop"] --> QR["Shows Local Wi-Fi QR Code<br/>+ One-Time Security PIN"]
    QR --> PH["Any Phone or Laptop Browser<br/>(Android • iOS • Windows — No App Needed!)"]
    PH --> XFER["Direct Multi-GB File &amp; Clipboard Drop<br/>Zero Cloud • Full Wi-Fi Speed"]
```

## 📊 Paid Software Replaced

| Feature | **Ant FileDrop (Planned v1.0)** | WeTransfer Pro | Apple AirDrop | Loom / Bandicam |
| :--- | :---: | :---: | :---: | :---: |
| **File Size Limit** | **Unlimited (Local Wi-Fi Speed)** | 2 GB Free / Paid Limit | Apple Devices Only | Paid Plans |
| **Windows ↔ Android ↔ iOS ↔ Linux** | ✅ Works in Any Browser | ✅ Via Cloud Upload | ❌ Apple Only | — |
| **Zero Cloud Servers (Private LAN)** | ✅ Direct Peer Transfer | ❌ Cloud Staging | ✅ Local | ❌ Cloud Hosting |
| **Screen &amp; Audio Recording** | ✅ Built-In FFmpeg (0 Watermarks) | ❌ No | ❌ No | ⚠️ Time Limits / Watermark |

## Planned Core Capabilities (`v1.0`)

- **Zero-Cloud LAN Drop:** Generate a local QR code + ephemeral PIN URL so any phone or laptop on your Wi-Fi sends/receives multi-GB files directly via browser — zero mobile app install required.
- **Explicit Pairing & Confirmation:** Every incoming transfer requires receiver PIN/approval on screen before writing bytes to disk.
- **Clipboard & Text Bridge:** Instant local text/link handoff between phone and PC.
- **Local Screen & Audio Studio:** Integrated SHA-256 verified **FFmpeg** (`gdigrab` / `ddagrab` + WASAPI audio) recorder producing clean MP4/WebM/GIF clips with zero watermarks or time limits.

> 📐 **Technical Specification:** See **[`SPEC.md`](SPEC.md)** for threat model, PIN rate-limiting, LAN opt-in security, and test plan.
