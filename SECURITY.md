# Security Policy

## Local-First Security Guarantees

All **Ant Studyo** tools are engineered for **personal, local, single-user execution**:

- **Loopback-Only Listeners:** Servers bind strictly to `127.0.0.1` (never `0.0.0.0`) unless explicitly configured in an upcoming LAN tool like `ant-filedrop` with opt-in user confirmation.
- **No Telemetry, Ads, or Analytics:** Zero outbound tracking beacons or third-party scripts.
- **Verified Binary Tooling:** Downloaded external binaries (such as FFmpeg in `ant-audio-converter`) undergo explicit **SHA-256 checksum verification**.
- **Strict Subprocess Isolation:** External CLI calls forbid `shell=True`, validate inputs against SSRF/path-traversal/injection, and restrict local filesystem browsing away from OS/program/source roots.
- **DRM & Platform Compliance:** Ant Studyo builds open-source software strictly for lawful personal media and local files. We reject contributions that implement DRM circumvention, authentication/paywall bypassing, CAPTCHA breaking, or credential/cookie harvesting.

## Supported Versions

| App | Version | Security Updates |
| :--- | :--- | :---: |
| `ant-audio-converter` | `1.0.x` | ✅ Supported |
| Planned apps (`ant-pdf-studio`, `ant-image-forge`, `ant-devbox`, `ant-filedrop`) | Spec stage | Pre-release |

## Reporting a Vulnerability

**Please do not open public GitHub Issues for undisclosed security vulnerabilities.**

Instead:
1. Open a private report via **[GitHub Security Advisories](https://github.com/Erhant-ant/Ant_Studyo/security/advisories/new)** on this repository.
2. Include affected app (`apps/<name>`), reproduction steps, potential impact, and any suggested patch.
3. Expect an initial acknowledgment within 72 hours and a coordinated fix/advisory once verified.
