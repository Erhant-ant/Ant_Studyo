# Ant DevBox *(Coming Soon — Architecture & Spec Ready)*

> **Status:** 🚧 Planned — Architecture & Engineering Specification Published  
> **Replaces Paid / Risky Sites:** Online JSON/JWT/Base64/Regex/Hash sites (plus commercial DevToys extensions)  
> **Privacy Model:** 100% Client-Side Offline Execution — sensitive JWTs, `.env` configs, and private keys **never touch any network or server**.

🇹🇷 **Türkçe Özet:** **Ant DevBox**, geliştiricilerin günlük işlerinde JWT token, API anahtarı veya JSON verilerini bilmeden yabancı web sitelerine yapıştırma riskini ortadan kaldıran; **IT-Tools** ve **DevToys** yaklaşımıyla tamamen tarayıcı/yerel bellekte (offline) çalışan kapsamlı geliştirici araç kutusudur.

---

## Core Capabilities (Planned v1.0)

- **Formatters & Validators:** JSON, YAML, TOML, SQL, XML, and `.env` prettify/minify + Schema validator + Side-by-side semantic diff viewer.
- **Security & Tokens (100% Air-Gapped):** JWT Header/Payload decoder & local HS256/RS256 verification, SHA-256/512/HMAC/BLAKE2/Bcrypt generators, UUIDv4/UUIDv7/ULID/NanoID batch generators.
- **Converters:** Timestamp ↔ ISO-8601/UTC/TR local time, Base64/Base64URL/Hex/Percent URL encoder, JSON ↔ Dart Model / Pydantic v2 Model / TypeScript Interface codegen.
- **Text & Pattern Lab:** Live RegEx tester with capture-group highlighting, Cron expression human-readable parser (`next 10 runs`), Turkish/Kurdish-aware slugify & case converter.
- **Color & CSS Studio:** Contrast checker (WCAG AA/AAA), HEX ↔ RGB ↔ HSL ↔ OKLCH converter, SVG optimizer & previewer.

## Planned Architecture

- **Pure Client-Side Engine:** Built in **Flutter Web + Dart** (`--no-web-resources-cdn`, bundled Inter + JetBrains Mono OFL fonts) with optional static serving or single-binary launcher — zero backend database persistence for secrets.

See **[SPEC.md](SPEC.md)** for tool plugin registry interface, keyboard-palette (`Ctrl+K`) UX, and testing contract.
