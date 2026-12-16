# India Company Master Data (MCA) Lookup API

Free, keyless, CORS-enabled REST API serving Ministry of Corporate Affairs (MCA) company master records — look up a registered Indian company by 21-character CIN, search by company name prefix, browse by state with cursor pagination, and inspect precomputed state counts.

## Attribution & Licence

Data: Ministry of Corporate Affairs via data.gov.in, Government Open Data License - India.

Source resource: [Registrars of Companies (RoC)-wise Company Master Data](https://www.data.gov.in/resource/registrars-companies-roc-wise-company-master-data) (`4dbe5667-7b6b-41d7-82af-211562424d9a`).

## No Personal Data Rule

Director names, Director Identification Numbers (DINs), and email addresses from MCA21 are **never** collected, stored, or exposed by this API. Only public corporate registry fields (CIN, company name, ROC, category, class, capital, registration date, registered office address, listing/company status, state code, NIC code, and industrial classification) are served.

## Monthly Refresh & Data Lag

- Scheduled monthly refresh runs on the 3rd of each month at `05:17 UTC` (`.github/workflows/monthly-ingest.yml`), upserting only new or changed rows in batches of 500 within an 8,000,000-write safety cap.
- At research time (`2026-12-12`), the upstream `data.gov.in` resource carried `updated_date` **13/10/2026** (3,738,721 rows total, newest incorporation observed 30/12/2025). Fresh incorporations appear only after MCA updates the `data.gov.in` dataset.

## Endpoints

| Method & Path | Description | Limits & Validation |
|---|---|---|
| `GET /v1/company/{cin}` | Exact lookup by 21-char CIN or LLPIN (`ACQ-3882`) | Must match the CIN pattern `^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$` or `^[A-Z]{3}-[0-9]{4}$` (400 if malformed, 404 if absent) |
| `GET /v1/search?name={prefix}` | Case-insensitive company name prefix search | `name` ≥ 3 characters; `limit` default 20, max 50; cursor pagination via `cursor` |
| `GET /v1/companies?state={state}` | Cursor-paged company list for one lower-case state | `state` required (`odisha`, `puducherry` and `chhattisgarh` also accepted); a page may hold fewer than `limit` rows, so follow `next_cursor` until it is null; `limit` default 20, max 50; no other filters in v1 |
| `GET /v1/stats/state` | Precomputed company counts per state | Reads only `state_counts` |
| `GET /meta` | Dataset `source_updated_date`, `row_count`, `ingested_at`, attribution, licence | — |
| `GET /health` | Service health check | `Cache-Control: no-store` |

## Rate limits and retries

No API key or signup required. Each IP can make **100 requests per 15 minutes**; answers served from the CDN cache do not count.

- Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (cached ones may show old values).
- Over the limit: HTTP 429, `error.code` `RATE_LIMITED`, `error.retry_after_seconds` and `Retry-After`. Wait, then continue from the same cursor.
- Bulk reading: use `limit=50`, follow `meta.next_cursor` one request at a time, and keep what you already have.
- HTTP 503 `DB_UNAVAILABLE`: retry after `Retry-After` seconds.

## Local Development

```bash
npm --prefix backend install
npm test
node backend/scripts/ingest.js --fixture backend/test/fixtures/companies.json
npm start
```

<!-- identity:start -->
## Built by

Built and maintained by [Shrinivas Nemagoudar](https://www.shrinivasn.com/) ([GitHub](https://github.com/shrinivas-sn)). Why this API exists, and how to report a bug, a data error or a feature request: [About page](https://india-company-master-api.vercel.app/about).
More free India data APIs by Shrinivas Nemagoudar: [24 more on the About page](https://india-company-master-api.vercel.app/about#more-apis).
<!-- identity:end -->
