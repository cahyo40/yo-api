# yoapi

Convert raw JSON payloads or live API endpoints into strongly typed models across **27 languages & schemas**, with built-in JSON response inspection and RFC 4180 **CSV conversion & download**.

Live app: [yo-api.vercel.app](https://yo-api.vercel.app)

## Features

- **27 Target Languages & Formats** — TypeScript, Dart, Go, Python, Kotlin, Swift, Rust, Java, C#, C++, JSON Schema, GraphQL, Zod, and more powered by `quicktype-core`.
- **JSON & Live URL Modes**
  - **JSON mode:** Paste or format JSON with syntax highlighting, live line numbers, and sample payload loader.
  - **URL mode:** Fetch public `http://` / `https://` `GET` JSON endpoints with optional custom headers (`+ Bearer token` preset with masked input), SSRF-hardened server proxy, and live endpoint response viewer.
- **CSV Conversion & Export** — Switch any fetched API endpoint response to **CSV** view (with automatic wrapper extraction such as `.data` / `.items` / `.results`, dot-notation flattening for nested objects, and row/column counts) or download directly as `.csv` (UTF-8 BOM for Excel).
- **Per-Language Generator Options** — Dedicated `Options` modal dialog to customize language-specific flags (e.g. null-safety, freezed, coder methods, naming conventions) without crowding the workspace.
- **Instant Copy & File Download** — Copy generated code or download with the target language extension, plus quick "Edit in JSON" handoff from URL responses.

## Tech Stack

- **Framework:** Next.js 16.5 (App Router, Turbopack) + React 19 + TypeScript 5.9
- **Styling:** Tailwind CSS v4
- **Code Generation:** `quicktype-core` 26
- **Testing:** Node built-in test runner (`node --test`)

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start local development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (`tests/*.test.ts`) |

## API Routes

- `GET /api/languages` — Returns the supported target languages catalog and per-language option metadata.
- `POST /api/generate` — Generates typed models from raw JSON or a validated remote `GET` JSON endpoint (with SSRF protection, 2 MB response cap, and 10s timeout), returning `code` and `sourceJson`.

## Security Notes

- Remote endpoint fetching validates protocols (`http`/`https`), blocks private/loopback/link-local IP ranges, enforces a 10s timeout and 2 MB payload limit, and strips hop-by-hop headers.
- Environment files (`.env*`), certificates, and local planning docs are excluded via `.gitignore`.

## License

Built by **YoDev**.
