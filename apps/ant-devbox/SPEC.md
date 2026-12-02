# Technical Specification — Ant DevBox

## 1. Architectural Layout

```text
apps/ant-devbox/
└── frontend/
    ├── lib/
    │   ├── core/
    │   │   ├── registry/         # Declarative DevToolPlugin descriptor & Ctrl+K command palette
    │   │   ├── crypto/           # Pure Dart / WebCrypto offline primitives (zero network calls)
    │   │   └── codegen/          # JSON -> Dart / Pydantic / TypeScript AST generators
    │   └── tools/
    │       ├── formatters/       # JSON, YAML, XML, SQL, Diff
    │       ├── encoders/         # Base64, URL, JWT, HTML entities, QR SVG
    │       ├── generators/       # UUID v4/v7, ULID, Password entropy, Hash/HMAC
    │       ├── text/             # Regex lab, Cron explainer, Case/Slugify
    │       └── graphics/         # WCAG contrast analyzer, Color spaces, SVG preview
    └── test/                     # Unit tests for every pure transform + UI widget tests
```

## 2. Key Engineering Contracts

1. **Declarative Tool Registry:** Adding a new utility requires only registering one `DevToolPlugin` entry (ID, category, TR/EN labels, search keywords, builder widget) — automatically indexed in `Ctrl+K` quick launcher and Favorites.
2. **Zero Outbound Network Guarantee:** `Content-Security-Policy: default-src 'self'; connect-src 'none';` guarantees the runtime browser tab **cannot** leak pasted JWTs or keys over XHR/fetch/WebSockets even accidentally.
3. **Bilingual Parity:** Complete Turkish & English ARB translations plus locale-aware number/date formatting.
