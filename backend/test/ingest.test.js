'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createDbClient } = require('../src/db');
const { runIngest, fetchWithRetry, DEFAULT_STATES, upsertBatch } = require('../scripts/ingest');

const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'companies.json');

function tempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mca-ingest-test-'));
  const url = `file:${path.join(dir, 'ingest.db')}`;
  const client = createDbClient({ url });
  return {
    client,
    cleanup() {
      client.close();
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 25 });
      } catch {
        // ignore Windows handle release delay
      }
    },
  };
}

test('ingest writes nothing to meta when a state fails', async () => {
  const { client, cleanup } = tempDb();
  try {
    const fetchImpl = async (url) => {
      const u = new URL(String(url));
      const state = u.searchParams.get('filters[CompanyStateCode]');
      if (state === 'karnataka') {
        return { ok: false, status: 500, statusText: 'Internal Server Error', json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total: 1,
          updated_date: '2026-10-13',
          records: [JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))[0]],
        }),
      };
    };

    await assert.rejects(
      () =>
        runIngest({
          db: client,
          apiKey: 'test-key',
          states: ['gujarat', 'karnataka'],
          fetchImpl,
          sleep: async () => {},
          paceMs: 0,
        }),
      /500/
    );

    const meta = await client.execute('SELECT key, value FROM meta');
    assert.equal(meta.rows.length, 0);
  } finally {
    cleanup();
  }
});

test('ingest stops before the write budget', async () => {
  const { client, cleanup } = tempDb();
  try {
    await assert.rejects(
      () =>
        runIngest({
          db: client,
          fixturePath: FIXTURE_PATH,
          writeBudget: 10,
          batchSize: 5,
        }),
      /write budget/i
    );
    const meta = await client.execute('SELECT key, value FROM meta');
    assert.equal(meta.rows.length, 0);
  } finally {
    cleanup();
  }
});

test('ingest retries a 429 then succeeds', async () => {
  const sleeps = [];
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls < 3) {
      return { ok: false, status: 429, statusText: 'Too Many Requests', json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({ total: 0, records: [] }) };
  };

  const data = await fetchWithRetry('https://api.data.gov.in/resource/test', {
    fetchImpl,
    sleep: async (ms) => sleeps.push(ms),
    waits: [5000, 15000, 45000],
    maxAttempts: 3,
  });
  assert.deepEqual(data, { total: 0, records: [] });
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [5000, 15000]);
});

test('second run with identical fixture writes zero rows', async () => {
  const { client, cleanup } = tempDb();
  try {
    const first = await runIngest({ db: client, fixturePath: FIXTURE_PATH });
    assert.equal(first.rowsWritten, 23);

    const second = await runIngest({ db: client, fixturePath: FIXTURE_PATH });
    assert.equal(second.rowsWritten, 0);

    const counts = await client.execute('SELECT state, total FROM state_counts ORDER BY state');
    assert.equal(counts.rows.length, 5);
    const total = counts.rows.reduce((acc, r) => acc + Number(r.total), 0);
    assert.equal(total, 23);
  } finally {
    cleanup();
  }
});

test('DEFAULT_STATES uses exact data.gov.in codes for all 37 states and UTs', () => {
  for (const code of ['chattisgarh', 'dadra & nagar haveli', 'jammu & kashmir', 'orissa', 'pondicherry']) {
    assert.ok(DEFAULT_STATES.includes(code), `missing ${code}`);
  }
  assert.equal(DEFAULT_STATES.length, 37);
});

test('upsertBatch writes via single client.batch call', async () => {
  const calls = [];
  const fakeClient = {
    async batch(statements, mode) {
      calls.push({ count: statements.length, mode });
      return statements.map(() => ({ rowsAffected: 1 }));
    },
    async transaction() {
      throw new Error('should not use sequential client.transaction loop');
    },
  };
  const rows = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8')).slice(0, 3);
  const written = await upsertBatch(fakeClient, rows, { writeBudget: 100, currentWritten: 0 });
  assert.equal(written, 3);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].mode, 'write');
  assert.equal(calls[0].count, 3);
});

test('runIngest routes requests via relayUrl with bearer secret and x-data-gov-api-key header', async () => {
  const { client, cleanup } = tempDb();
  const seen = [];
  try {
    const fetchImpl = async (url, opts) => {
      seen.push({ url: String(url), headers: opts?.headers || {} });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total: 1,
          updated_date: '2026-10-13',
          records: [JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))[0]],
        }),
      };
    };

    await runIngest({
      db: client,
      apiKey: 'KEY_123',
      relayUrl: 'https://india-company-master-api.vercel.app/api/data-gov',
      relaySecret: 'RELAY_SEC',
      states: ['karnataka'],
      fetchImpl,
      sleep: async () => {},
      paceMs: 0,
    });

    assert.equal(seen.length, 1);
    const u = new URL(seen[0].url);
    assert.equal(u.origin + u.pathname, 'https://india-company-master-api.vercel.app/api/data-gov');
    assert.equal(u.searchParams.get('state'), 'karnataka');
    assert.equal(u.searchParams.has('api-key'), false);
    assert.equal(seen[0].headers.authorization, 'Bearer RELAY_SEC');
    assert.equal(seen[0].headers['x-data-gov-api-key'], 'KEY_123');
  } finally {
    cleanup();
  }
});

test('data-gov relay validates auth, headers, resource, pagination, and sets redirect error', async () => {
  const { createRelay } = require('../../api/data-gov');
  const seen = [];
  const handler = createRelay({
    getSecret: () => 'TOP_SECRET',
    fetchFn: async (url, opts) => {
      seen.push({ url, opts });
      return { ok: true, status: 200, json: async () => ({ total: 1, records: [{ CIN: 'L123' }] }) };
    },
  });

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    return {
      statusCode: () => out.statusCode,
      body: () => out.body,
      setHeader(k, v) { out.headers[k] = v; },
      status(code) { out.statusCode = code; return this; },
      json(obj) { out.body = obj; return obj; },
    };
  };

  const r1 = makeRes();
  await handler({ method: 'POST', headers: {}, query: {} }, r1);
  assert.equal(r1.statusCode(), 405);

  const r2 = makeRes();
  await handler({ method: 'GET', headers: { authorization: 'Bearer WRONG' }, query: {} }, r2);
  assert.equal(r2.statusCode(), 401);

  const r3 = makeRes();
  await handler({
    method: 'GET',
    headers: { authorization: 'Bearer TOP_SECRET', 'x-data-gov-api-key': 'DG_KEY' },
    query: { resource: '4dbe5667-7b6b-41d7-82af-211562424d9a', offset: '0', limit: '100', state: 'karnataka' },
  }, r3);
  assert.equal(r3.statusCode(), 200);
  assert.equal(seen[0].opts.redirect, 'error');
  assert.match(seen[0].url, /api-key=DG_KEY/);
  assert.match(seen[0].url, /filters%5BCompanyStateCode%5D=karnataka/);
});
