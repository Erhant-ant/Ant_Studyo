# Technical Specification — Ant FileDrop

## 1. Architectural Layout

```text
apps/ant-filedrop/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── drop.py           # Ephemeral session PIN, QR metadata, chunked upload/download
│   │   │   ├── recorder.py       # Local FFmpeg screen/region/audio start/stop status
│   │   │   └── ws.py             # Live LAN peer transfer & approval notifications
│   │   ├── core/                 # Explicit LAN bind toggle, PIN verification, rate limiting
│   │   └── services/
│   │       ├── transfer.py       # Chunked streaming disk writer + SHA-256 manifest
│   │       └── screen_capture.py # shell=False FFmpeg screen + WASAPI audio wrapper
│   └── tests/
└── frontend/
    └── lib/features/             # Send/Receive QR Hub, Peer Browser Drop UI, Screen Recorder
```

## 2. Threat Model & Network Opt-In Guardrails

Unlike purely loopback (`127.0.0.1`) apps, LAN sharing intentionally listens on a private RFC1918 interface **only while an active drop session is open**:

1. **Explicit Opt-In Bind:** Server starts on `127.0.0.1` for management; LAN listener activates exclusively while "Receive / Share" session is active and automatically closes when stopped or timed out.
2. **Time-Limited PIN + Approval Gate:** Every connecting peer browser must enter a rotating 6-digit PIN (rate-limited: 5 failures trigger lockout) AND recipient confirms filename/size before disk write begins.
3. **Integrity & Storage Safety:** Reuses Ant Studyo's `sanitize_component`, `is_forbidden_path`, disk space guard, and streaming SHA-256 checksums.
