'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createDbClient, initSchema, normalizeRecord } = require('../src/db');
const { createApp } = require('../src/app');

const FIXTURES = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'companies.json'), 'utf8')
);

async function seedFixtureDb(client) {
  await initSchema(client);
  for (const raw of FIXTURES) {
    const r = normalizeRecord(raw);
    await client.execute({
      sql: `INSERT OR REPLACE INTO companies (
        cin, company_name, name_key, company_roc_code, company_category,
        company_sub_category, company_class, authorized_capital, paidup_capital,
        company_registration_date, registered_office_address, listing_status,
        company_status, company_state_code, company_indian_foreign, nic_code,
        company_industrial_classification
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        r.cin, r.company_name, r.name_key, r.company_roc_code, r.company_category,
        r.company_sub_category, r.company_class, r.authorized_capital, r.paidup_capital,
        r.company_registration_date, r.registered_office_address, r.listing_status,
        r.company_status, r.company_state_code, r.company_indian_foreign, r.nic_code,
        r.company_industrial_classification,
      ],
    });
  }
  await client.execute('DELETE FROM state_counts');
  await client.execute(
    'INSERT INTO state_counts (state, total) SELECT company_state_code, COUNT(*) FROM companies GROUP BY company_state_code'
  );
  await client.execute({
    sql: "INSERT OR REPLACE INTO meta (key, value) VALUES ('source_updated_date', ?), ('row_count', ?), ('ingested_at', ?)",
    args: ['2026-10-13', String(FIXTURES.length), '2026-12-16T00:00:00Z'],
  });
}

let server;
let baseUrl;
let dbClient;
let dbDir;
const executedSql = [];

test.before(async () => {
  dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mca-api-test-'));
  dbClient = createDbClient({ url: `file:${path.join(dbDir, 'api.db')}` });
  await seedFixtureDb(dbClient);

  const origExecute = dbClient.execute.bind(dbClient);
  dbClient.execute = (stmt) => {
    executedSql.push(typeof stmt === 'string' ? stmt : stmt.sql);
    return origExecute(stmt);
  };

  const app = createApp({ db: dbClient, rateLimit: false });
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (dbClient) dbClient.close();
  if (dbDir) {
    try {
      fs.rmSync(dbDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 25 });
    } catch {
      // ignore Windows handle release delay
    }
  }
});

test('GET /v1/company/:cin returns exact company record with CORS and no personal fields', async () => {
  const res = await fetch(`${baseUrl}/v1/company/U27900GJ2025PTC166696`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.cin, 'U27900GJ2025PTC166696');
  assert.equal(body.data.company_name, 'EMSGLOB TECHNOLOGIES PRIVATE LIMITED');
  assert.equal(body.data.company_state_code, 'gujarat');
  for (const key of Object.keys(body.data)) {
    assert.equal(/director|din|email/i.test(key), false, `unexpected personal field ${key}`);
  }
});

test('bad CIN is 400', async () => {
  for (const bad of ['INVALID', 'U27900GJ2025PTC16669', 'X27900GJ2025PTC166696']) {
    const res = await fetch(`${baseUrl}/v1/company/${bad}`);
    assert.equal(res.status, 400, bad);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_CIN');
  }
});

test('unknown CIN is 404', async () => {
  const res = await fetch(`${baseUrl}/v1/company/U27900GJ2025PTC999999`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('search needs 3 characters', async () => {
  for (const q of ['', 'ab', '  a  ']) {
    const res = await fetch(`${baseUrl}/v1/search?name=${encodeURIComponent(q)}`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_PARAM');
  }

  const okRes = await fetch(`${baseUrl}/v1/search?name=TEST%20FIXTURE%20ALPHA`);
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.success, true);
  assert.equal(okBody.data.length, 2);
});

test('search limit is capped at 50', async () => {
  const res = await fetch(`${baseUrl}/v1/search?name=TEST&limit=999`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.meta.limit, 50);
  assert.ok(body.data.length <= 50);
});

test('state list pages with a cursor', async () => {
  const first = await fetch(`${baseUrl}/v1/companies?state=gujarat&limit=3`);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.equal(firstBody.success, true);
  assert.equal(firstBody.data.length, 3);
  assert.ok(firstBody.meta.next_cursor);

  const second = await fetch(`${baseUrl}/v1/companies?state=gujarat&limit=3&cursor=${encodeURIComponent(firstBody.meta.next_cursor)}`);
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.success, true);
  assert.equal(secondBody.data.length, 3);

  const page1Cins = new Set(firstBody.data.map((r) => r.cin));
  for (const row of secondBody.data) {
    assert.equal(page1Cins.has(row.cin), false, `duplicate CIN across cursor pages: ${row.cin}`);
  }

  const unknownState = await fetch(`${baseUrl}/v1/companies?state=atlantis`);
  assert.equal(unknownState.status, 404);
  const errBody = await unknownState.json();
  assert.match(errBody.error.message, /gujarat/);
});

test('stats read only state_counts', async () => {
  executedSql.length = 0;
  const res = await fetch(`${baseUrl}/v1/stats/state`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.length, 5);
  assert.ok(executedSql.length > 0);
  assert.ok(executedSql.every((sql) => /\bstate_counts\b/i.test(sql) && !/\bcompanies\b/i.test(sql)));
});

test('meta carries attribution', async () => {
  const res = await fetch(`${baseUrl}/meta`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.source_updated_date, '2026-10-13');
  assert.equal(body.data.row_count, FIXTURES.length);
  assert.match(body.data.attribution, /Ministry of Corporate Affairs via data\.gov\.in/);
  assert.match(body.data.licence, /GODL|Government Open Data License/i);
});

test('an LLPIN is accepted, and looked up like a CIN', async () => {
  const res = await fetch(`${baseUrl}/v1/company/acq-3882`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, 'NOT_FOUND');
});
