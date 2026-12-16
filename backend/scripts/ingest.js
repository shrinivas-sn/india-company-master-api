'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createDbClient, initSchema, normalizeRecord } = require('../src/db');

const RESOURCE_ID = '4dbe5667-7b6b-41d7-82af-211562424d9a';
const BASE_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
const PAGE_LIMIT = 1000;
const BATCH_SIZE = 500;
const PACE_MS = 1000;
const MAX_WRITE_BUDGET = 8000000;
const RETRY_WAITS_MS = [5000, 15000, 45000, 60000, 90000];
const MAX_ATTEMPTS = 6; // first try plus 5 retries

const DEFAULT_STATES = [
  'andaman and nicobar islands',
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chandigarh',
  'chattisgarh',
  'dadra & nagar haveli',
  'daman and diu',
  'delhi',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jammu & kashmir',
  'jharkhand',
  'karnataka',
  'kerala',
  'ladakh',
  'lakshadweep',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'orissa',
  'pondicherry',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
];

const LARGEST_STATES = [
  'maharashtra', 'delhi', 'west bengal', 'uttar pradesh', 'karnataka', 'tamil nadu',
  'telangana', 'gujarat', 'haryana', 'rajasthan', 'kerala', 'madhya pradesh',
];

function shardStates(index, count) {
  const ordered = [...LARGEST_STATES, ...DEFAULT_STATES.filter((s) => !LARGEST_STATES.includes(s))];
  // Snake order (0123 3210) so one shard does not get every biggest state.
  return ordered.filter((_, i) => {
    const pos = i % (2 * count);
    return (pos < count ? pos : 2 * count - 1 - pos) === index;
  });
}

const PROGRESS_SQL = `CREATE TABLE IF NOT EXISTS ingest_progress (
  run_id TEXT NOT NULL,
  state TEXT NOT NULL,
  next_offset INTEGER NOT NULL,
  done INTEGER NOT NULL,
  source_updated_date TEXT,
  PRIMARY KEY (run_id, state)
)`;

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

async function fetchWithRetry(url, { fetchImpl = fetch, sleep = defaultSleep, waits = RETRY_WAITS_MS, maxAttempts = MAX_ATTEMPTS, headers = {} } = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(30000), headers });
      if (res.ok) {
        return await res.json();
      }
      const err = new Error(`HTTP ${res.status} ${res.statusText || ''}`.trim());
      err.status = res.status;
      if (attempt === maxAttempts || !isRetryableStatus(res.status)) {
        throw err;
      }
    } catch (err) {
      if (attempt === maxAttempts || (typeof err.status === 'number' && !isRetryableStatus(err.status))) {
        throw err;
      }
    }
    const waitMs = waits[attempt - 1] ?? waits[waits.length - 1];
    await sleep(waitMs);
  }
}

function buildUpstreamRequest({ apiKey, relayUrl = '', relaySecret = '', state = null, limit = PAGE_LIMIT, offset = 0 }) {
  const cleanRelay = String(relayUrl || '').trim();
  if (cleanRelay) {
    const cleanSecret = String(relaySecret || '').trim();
    if (!cleanSecret) {
      throw new Error('INGEST_RELAY_SECRET is required when DATA_GOV_RELAY_URL is set');
    }
    const url = new URL(cleanRelay);
    url.searchParams.set('resource', RESOURCE_ID);
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('limit', String(limit));
    if (state) url.searchParams.set('state', state);
    return {
      url: url.href,
      headers: {
        authorization: `Bearer ${cleanSecret}`,
        'x-data-gov-api-key': apiKey,
      },
    };
  }

  const url = new URL(BASE_URL);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('offset', String(offset));
  if (state) url.searchParams.set('filters[CompanyStateCode]', state);
  return { url: url.href, headers: {} };
}

async function discoverStates(apiKey, retryOpts, { relayUrl = '', relaySecret = '' } = {}) {
  const req = buildUpstreamRequest({ apiKey, relayUrl, relaySecret, limit: 1, offset: 0 });
  const payload = await fetchWithRetry(req.url, { ...retryOpts, headers: req.headers });
  const exposed = Array.isArray(payload?.field_exposed) ? payload.field_exposed : [];
  const stateField = exposed.find((f) => f?.id === 'CompanyStateCode' || f?.name === 'CompanyStateCode');
  if (Array.isArray(stateField?.options) && stateField.options.length > 0) {
    return stateField.options.map((o) => String(o.value ?? o).trim().toLowerCase()).filter(Boolean);
  }
  return DEFAULT_STATES;
}

const UPSERT_SQL = `INSERT INTO companies (
  cin, company_name, name_key, company_roc_code, company_category,
  company_sub_category, company_class, authorized_capital, paidup_capital,
  company_registration_date, registered_office_address, listing_status,
  company_status, company_state_code, company_indian_foreign, nic_code,
  company_industrial_classification
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(cin) DO UPDATE SET
  company_name = excluded.company_name,
  name_key = excluded.name_key,
  company_roc_code = excluded.company_roc_code,
  company_category = excluded.company_category,
  company_sub_category = excluded.company_sub_category,
  company_class = excluded.company_class,
  authorized_capital = excluded.authorized_capital,
  paidup_capital = excluded.paidup_capital,
  company_registration_date = excluded.company_registration_date,
  registered_office_address = excluded.registered_office_address,
  listing_status = excluded.listing_status,
  company_status = excluded.company_status,
  company_state_code = excluded.company_state_code,
  company_indian_foreign = excluded.company_indian_foreign,
  nic_code = excluded.nic_code,
  company_industrial_classification = excluded.company_industrial_classification
WHERE companies.company_name IS NOT excluded.company_name
   OR companies.name_key IS NOT excluded.name_key
   OR companies.company_roc_code IS NOT excluded.company_roc_code
   OR companies.company_category IS NOT excluded.company_category
   OR companies.company_sub_category IS NOT excluded.company_sub_category
   OR companies.company_class IS NOT excluded.company_class
   OR companies.authorized_capital IS NOT excluded.authorized_capital
   OR companies.paidup_capital IS NOT excluded.paidup_capital
   OR companies.company_registration_date IS NOT excluded.company_registration_date
   OR companies.registered_office_address IS NOT excluded.registered_office_address
   OR companies.listing_status IS NOT excluded.listing_status
   OR companies.company_status IS NOT excluded.company_status
   OR companies.company_state_code IS NOT excluded.company_state_code
   OR companies.company_indian_foreign IS NOT excluded.company_indian_foreign
   OR companies.nic_code IS NOT excluded.nic_code
   OR companies.company_industrial_classification IS NOT excluded.company_industrial_classification`;

function recordArgs(r) {
  return [
    r.cin,
    r.company_name,
    r.name_key,
    r.company_roc_code,
    r.company_category,
    r.company_sub_category,
    r.company_class,
    r.authorized_capital,
    r.paidup_capital,
    r.company_registration_date,
    r.registered_office_address,
    r.listing_status,
    r.company_status,
    r.company_state_code,
    r.company_indian_foreign,
    r.nic_code,
    r.company_industrial_classification,
  ];
}

async function upsertBatch(client, batch, { writeBudget, currentWritten }) {
  const statements = [];
  for (const raw of batch) {
    const r = normalizeRecord(raw);
    if (!r.cin || !r.company_name) continue;
    statements.push({ sql: UPSERT_SQL, args: recordArgs(r) });
  }
  if (statements.length === 0) return 0;
  if (currentWritten >= writeBudget) {
    throw new Error(`Write budget exceeded (${currentWritten} >= ${writeBudget}); stopping before Turso limit`);
  }
  const results = await client.batch(statements, 'write');
  const batchWritten = results.reduce((sum, res) => sum + Number(res?.rowsAffected || 0), 0);
  if (currentWritten + batchWritten > writeBudget) {
    throw new Error(`Write budget exceeded (${currentWritten + batchWritten} > ${writeBudget}); stopping before Turso limit`);
  }
  return batchWritten;
}

async function runIngest({
  db,
  apiKey = (process.env.DATA_GOV_API_KEY || '').trim(),
  relayUrl = (process.env.DATA_GOV_RELAY_URL || '').trim(),
  relaySecret = (process.env.INGEST_RELAY_SECRET || '').trim(),
  fixturePath = null,
  limitStates = null,
  states = null,
  fetchImpl = fetch,
  sleep = defaultSleep,
  paceMs = PACE_MS,
  batchSize = BATCH_SIZE,
  writeBudget = MAX_WRITE_BUDGET,
  waits = RETRY_WAITS_MS,
  maxAttempts = MAX_ATTEMPTS,
  runId = new Date().toISOString(),
  deadlineMs = null,
  finalize = true,
} = {}) {
  const ownClient = !db;
  const client = db || createDbClient();
  try {
    await initSchema(client);
    let rowsWritten = 0;
    let sourceUpdatedDate = null;

    if (fixturePath) {
      const absFixture = path.isAbsolute(fixturePath) ? fixturePath : path.resolve(process.cwd(), fixturePath);
      const rawRows = JSON.parse(fs.readFileSync(absFixture, 'utf8'));
      const rows = Array.isArray(rawRows) ? rawRows : rawRows.records || [];
      let filtered = rows;
      if (limitStates && limitStates > 0) {
        const seen = new Set();
        filtered = rows.filter((r) => {
          const st = String(r.CompanyStateCode || '').toLowerCase();
          if (seen.size < limitStates || seen.has(st)) {
            seen.add(st);
            return true;
          }
          return false;
        });
      }
      for (let i = 0; i < filtered.length; i += batchSize) {
        const batch = filtered.slice(i, i + batchSize);
        rowsWritten += await upsertBatch(client, batch, { writeBudget, currentWritten: rowsWritten });
      }
      sourceUpdatedDate = '2026-10-13';
    } else {
      if (!apiKey) {
        throw new Error('DATA_GOV_API_KEY is required when not running with --fixture');
      }
      const retryOpts = { fetchImpl, sleep, waits, maxAttempts };
      let stateList = states || (await discoverStates(apiKey, retryOpts, { relayUrl, relaySecret }));
      if (limitStates && limitStates > 0) {
        stateList = stateList.slice(0, limitStates);
      }

      await client.execute(PROGRESS_SQL);
      const saved = await client.execute({ sql: 'SELECT * FROM ingest_progress WHERE run_id = ?', args: [runId] });
      const progress = new Map(saved.rows.map((r) => [r.state, r]));
      const startedAt = Date.now();
      const outOfTime = () => deadlineMs !== null && Date.now() - startedAt > deadlineMs;
      const failures = [];
      let complete = true;
      let pages = 0;

      const loadState = async (state) => {
        let offset = Number(progress.get(state)?.next_offset || 0);
        let updated = progress.get(state)?.source_updated_date || null;
        while (true) {
          if (outOfTime()) return false;
          const req = buildUpstreamRequest({ apiKey, relayUrl, relaySecret, state, limit: PAGE_LIMIT, offset });
          const payload = await fetchWithRetry(req.url, { ...retryOpts, headers: req.headers });
          if (payload?.updated_date) updated = String(payload.updated_date);
          const records = Array.isArray(payload?.records) ? payload.records : [];
          const total = Number(payload?.total || 0);
          if (records.length === 0 && total > offset) {
            throw new Error(`empty page at offset ${offset} of ${total}`);
          }
          for (let i = 0; i < records.length; i += batchSize) {
            const batch = records.slice(i, i + batchSize);
            rowsWritten += await upsertBatch(client, batch, { writeBudget, currentWritten: rowsWritten });
          }
          offset += records.length;
          pages += 1;
          const done = records.length === 0 || (total > 0 ? offset >= total : records.length < PAGE_LIMIT);
          if (done) {
            await client.execute({
              sql: 'INSERT OR REPLACE INTO state_counts (state, total) SELECT ?, COUNT(*) FROM companies WHERE company_state_code = ?',
              args: [state, state],
            });
          }
          await client.execute({
            sql: 'INSERT OR REPLACE INTO ingest_progress (run_id, state, next_offset, done, source_updated_date) VALUES (?, ?, ?, ?, ?)',
            args: [runId, state, offset, done ? 1 : 0, updated],
          });
          if (done) {
            console.log(`done: ${state} (${offset} rows)`);
            return true;
          }
          if (paceMs > 0) await sleep(paceMs);
        }
      };

      for (const state of stateList) {
        if (Number(progress.get(state)?.done || 0) === 1) continue;
        try {
          if (!(await loadState(state))) {
            complete = false;
            break;
          }
        } catch (err) {
          if (/write budget/i.test(err.message)) throw err;
          console.error(`failed: ${state}: ${err.message}`);
          failures.push(`${state}: ${err.message}`);
        }
        if (paceMs > 0) await sleep(paceMs);
      }

      if (failures.length > 0) {
        const err = new Error(`${failures.length} state(s) failed; ${failures.join('; ')}`);
        err.progressed = pages > 0;
        throw err;
      }
      if (!complete || !finalize) return { complete, rowsWritten };

      const dates = await client.execute({
        sql: 'SELECT MAX(source_updated_date) AS d FROM ingest_progress WHERE run_id = ?',
        args: [runId],
      });
      sourceUpdatedDate = dates.rows[0]?.d || null;
    }

    // Recompute state_counts and write meta only after all states finish cleanly.
    await client.execute('DELETE FROM state_counts');
    await client.execute(
      'INSERT INTO state_counts (state, total) SELECT company_state_code, COUNT(*) FROM companies WHERE company_state_code IS NOT NULL GROUP BY company_state_code'
    );
    const countRes = await client.execute('SELECT COUNT(*) AS cnt FROM companies');
    const rowCount = Number(countRes.rows[0]?.cnt || 0);
    const ingestedAt = new Date().toISOString();

    await client.execute({
      sql: "INSERT OR REPLACE INTO meta (key, value) VALUES ('source_updated_date', ?), ('row_count', ?), ('ingested_at', ?)",
      args: [sourceUpdatedDate || '', String(rowCount), ingestedAt],
    });

    return { complete: true, rowsWritten, rowCount, sourceUpdatedDate, ingestedAt };
  } finally {
    if (ownClient) client.close();
  }
}

function parseCliArgs(argv) {
  const args = { fixturePath: null, limitStates: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--fixture' && argv[i + 1]) {
      args.fixturePath = argv[++i];
    } else if (argv[i] === '--limit-states' && argv[i + 1]) {
      args.limitStates = Number(argv[++i]);
    } else if (argv[i] === '--run-id' && argv[i + 1]) {
      args.runId = argv[++i];
    } else if (argv[i] === '--max-minutes' && argv[i + 1]) {
      args.deadlineMs = Number(argv[++i]) * 60000;
    } else if (argv[i] === '--shard' && argv[i + 1]) {
      const [index, count] = argv[++i].split('/').map(Number);
      args.states = shardStates(index, count);
      args.finalize = false;
    } else if (argv[i] === '--retry-later') {
      args.retryLater = true;
    } else if (argv[i] === '--finalize') {
      // Every state should already be done; this only writes counts and meta.
      args.states = DEFAULT_STATES;
    }
  }
  return args;
}

if (require.main === module) {
  const cli = parseCliArgs(process.argv.slice(2));
  runIngest(cli)
    .then((res) => {
      console.log(`rows written: ${res.rowsWritten}`);
      console.log(`complete: ${res.complete !== false}`);
      if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `complete=${res.complete !== false}\n`);
      }
    })
    .catch((err) => {
      if (cli.retryLater && err.progressed) {
        console.log(`::warning::Loaded part of the data; the next scheduled run continues. ${err.message}`);
        return;
      }
      console.error(err.message || err);
      process.exit(1);
    });
}

module.exports = { runIngest, fetchWithRetry, shardStates, DEFAULT_STATES, MAX_WRITE_BUDGET, upsertBatch };
