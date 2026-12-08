<div align="center">
  <h1>Ant DevBox <em>(Coming Soon — Architecture &amp; Spec Ready)</em></h1>
  <p>
    <strong>100% Air-Gapped Offline Developer Toolbox • Safe Local Alternative to Online JSON, JWT, YAML, SQL, Base64, RegEx, Cron &amp; Hash Websites — Zero Secrets Ever Leave Your Machine</strong>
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
    <img src="https://img.shields.io/badge/Execution-100%25%20Air--Gapped%20Offline-22C55E?style=for-the-badge" alt="100% Air-Gapped Offline" />
    <img src="https://img.shields.io/badge/License-MIT-7C3AED?style=for-the-badge" alt="License: MIT" />
  </p>
</div>

---

## 🖼️ Why Developers Never Paste JWTs Into Random Websites

```mermaid
flowchart LR
    S["Sensitive Data<br/>JWT Tokens • .env • API Payloads • SQL"] --> BOX["Ant DevBox (Client-Side Memory)<br/>Zero Network • Zero Server Logs"]
    BOX --> OUT["Formatted, Decoded, Hashed,<br/>Diffed or Codegen'd Locally"]
    BOX -. "NEVER transmitted over internet" .-> NO["Zero Secret Leakage Risk"]
```

## Planned Core Capabilities (`v1.0`)

- **Formatters & Validators:** JSON, YAML, TOML, SQL, XML, and `.env` prettify/minify + Schema validator + Side-by-side semantic diff viewer.
- **Security & Tokens (100% Air-Gapped):** JWT Header/Payload decoder & local HS256/RS256 verification, SHA-256/512/HMAC/BLAKE2/Bcrypt generators, UUIDv4/UUIDv7/ULID/NanoID batch generators.
- **Converters & Codegen:** Timestamp ↔ ISO-8601/UTC/TR local time, Base64/Base64URL/Hex/URL encoder, JSON ↔ Dart Model / Pydantic v2 Model / TypeScript Interface generator.
- **Text & Pattern Lab:** Live RegEx tester with capture-group highlighting, human-readable Cron parser (`next 10 runs`), Turkish/Kurdish-aware slugify & case converter.
- **Color & CSS Studio:** WCAG AA/AAA contrast checker, HEX ↔ RGB ↔ HSL ↔ OKLCH converter, SVG optimizer & previewer.

> 📐 **Technical Specification:** See **[`SPEC.md`](SPEC.md)** for plugin registry, `Ctrl+K` command palette UX, and testing contract.
