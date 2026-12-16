# SEO Plan — India Company Master Data (MCA) Lookup API

- **Property:** `https://india-company-master-api.vercel.app`
- **Created:** 2026-12-16
- **Primary query intent:** Keyless Indian MCA company lookup by CIN, company name prefix, and state.

## Pages & Titles

| Route | Target intent |
|---|---|
| `/` | India MCA Company Lookup API — Keyless CIN & Name Search |
| `/docs` | API Reference — `/v1/company/{cin}`, `/v1/search`, `/v1/companies`, `/v1/stats/state`, `/meta` |
| `/playground` | Interactive browser query builder for CIN, prefix search, state list, and state stats |
| `/guides` | Technical guides index |
| `/cin-decoder` | CIN decoder, CIN number format, LLPIN format check |
| `/guides/llpin-lookup` | LLPIN lookup, LLP search by number |
| `/guides/cin-lookup-and-format-validation` | CIN 21-character regex validation & lookup |
| `/guides/name-prefix-search-and-cursor-paging` | Indexed name prefix search & keyset cursor pagination |
| `/guides/data-freshness-godl-and-state-counts` | Precomputed state counts, GODL-India attribution, upstream lag |
| `/status` | Live `/health` and `/meta` diagnostics |
| `/about` | Source provenance, no-personal-data boundary, maintainer & contact |

## Invariants

- All routes statically prerendered via `vite build --ssr` + `scripts/prerender.mjs`, verified by `scripts/verify-seo.mjs --dist dist`.
- `dist/404.html` emitted with `noindex, follow`; `vercel.json` uses explicit rewrites only and `"framework": "vite"`.
- `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, `openapi.json`, and `og-image.png` emitted on build.
