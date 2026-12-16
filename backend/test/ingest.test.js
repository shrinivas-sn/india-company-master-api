'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createDbClient } = require('../src/db');
const { runIngest, fetchWithRetry } = require('../scripts/ingest');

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
