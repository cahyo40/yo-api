# yoapi

A local-first, no-account **REST API workspace & typed model generator** — send HTTP requests or paste JSON payloads, inspect responses as formatted JSON, sortable CSV tables, headers, or schema diffs, and generate strongly typed models across **27 languages & schemas**.

Live app: [yo-api.vercel.app](https://yo-api.vercel.app)

## Features

- **27 Target Languages & Formats** — TypeScript, Dart, Go, Python, Kotlin, Swift, Rust, Java, C#, C++, JSON Schema, GraphQL, Zod, and more powered by `quicktype-core`, with per-language generator `Options`.
- **Full REST API Client (`URL` mode)**
  - **Methods & URL:** Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS` via an SSRF-hardened server proxy (`/api/request`).
  - **Params:** Two-way synced URL query parameter table (`?key=value`) with per-row enable toggles.
  - **Headers:** Key-value header editor with `+ Bearer token`, `+ Basic Auth`, and `+ API Key` quick presets, secret masking, and per-row toggles.
  - **Body:** `None`, `JSON` (with `Format JSON`), `Form` (`application/x-www-form-urlencoded` with Postman-style **Key-Value** rows, **Bulk edit** toggle, and automatic `URLSearchParams` encoding), and `Raw`.
- **Response Inspector & Schema Diff**
  - Displays HTTP status badge, response latency (`ms`), and payload size (`B` / `KB`).
  - Switch between syntax-highlighted **JSON**, **CSV** (**Table** view with column sorting & live row filter, **Raw CSV**, and `.csv` export with UTF-8 BOM), **Raw** (graceful non-JSON & `204 No Content` handling), **Headers**, and **Schema Diff** (`Pin baseline` to highlight `added`, `removed`, and `type_changed` fields).
  - One-click **Edit in JSON** handoff and instant code regeneration when switching target languages or options.
- **cURL Import & Export** — Paste any `curl ...` command directly into the URL bar (smart paste) or via the **Import cURL** modal with live preview, and export any request with **Copy cURL**.
- **Local-First Collections, History & Environments**
  - Organize folders & saved requests, browse the last 50 executed requests in **History**, and clear local storage anytime.
  - Manage **Environments** with `{{varName}}` interpolation across URL, params, headers, and body, secret masking, and unresolved-variable highlights.
  - Import & export native workspace JSON or **Postman Collection v2.1** files.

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
- `POST /api/generate` — Generates typed models from raw JSON or a validated remote `GET` JSON endpoint (`code`, `extension`, `sourceJson`).
- `POST /api/request` — Executes validated HTTP requests (`GET`–`OPTIONS`, max `1 MB` request body, `2 MB` response cap, `10s` timeout), returns response metadata (`status`, `statusText`, `durationMs`, `sizeBytes`, `headers`, `bodyText`, `isJson`), and generates typed models when JSON is returned.

## Security Notes

- Remote endpoint fetching validates `http:` / `https:` URLs, restricts to standard ports (`80`/`443`), blocks private/loopback/link-local/metadata IP ranges before and after DNS resolution with pinned lookup, strips hop-by-hop headers, drops custom headers on cross-origin redirects, redacts `set-cookie` response headers, and enforces `1 MB` request / `2 MB` response caps and a `10s` timeout.
- User tokens, cookies, collections, history, and environment variables stay in browser `localStorage` (`yoapi:v1:*`) and are never logged or persisted on the server.
- Environment files (`.env*`), certificates, `.vercel`, and local planning docs (`/docs/`) are excluded via `.gitignore`.

## License

Built by **YoDev**.
