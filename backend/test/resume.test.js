'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createDbClient } = require('../src/db');
const { runIngest, fetchWithRetry, shardStates, DEFAULT_STATES } = require('../scripts/ingest');

function tempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mca-resume-test-'));
  return createDbClient({ url: `file:${path.join(dir, 'r.db')}` });
}

const row = (n, state) => ({ CIN: `U${String(n).padStart(20, '0')}`, CompanyName: `CO ${n}`, CompanyStateCode: state });

// Serves `sizes[state]` rows, one per page. `fail` returns true to answer 504.
function upstream(sizes, seen, fail = () => false) {
  return async (url) => {
    const u = new URL(String(url));
    const state = u.searchParams.get('filters[CompanyStateCode]');
    const offset = Number(u.searchParams.get('offset'));
    seen.push(`${state}:${offset}`);
    if (fail(state, offset)) return { ok: false, status: 504, json: async () => ({}) };
    const base = state === 'goa' ? 0 : 100;
    const records = offset < sizes[state] ? [row(base + offset, state)] : [];
    return { ok: true, status: 200, json: async () => ({ total: sizes[state], records, updated_date: '2026-10-13' }) };
  };
}

const opts = (db, extra) => ({ db, apiKey: 'k', sleep: async () => {}, paceMs: 0, states: ['goa', 'sikkim'], runId: 'backfill', ...extra });
const metaRows = async (db) => (await db.execute('SELECT * FROM meta')).rows.length;

test('a failed run resumes from its saved offset, and finished states are counted', async () => {
  const db = tempDb();
  const first = [];
  const failing = upstream({ goa: 2, sikkim: 3 }, first, (s, o) => s === 'sikkim' && o === 2);
  await assert.rejects(() => runIngest(opts(db, { fetchImpl: failing })), /504/);
  const counts = (await db.execute('SELECT state, total FROM state_counts')).rows.map((r) => [r.state, Number(r.total)]);
  assert.deepEqual(counts, [['goa', 2]]);
  assert.equal(await metaRows(db), 0);

  const second = [];
  const res = await runIngest(opts(db, { fetchImpl: upstream({ goa: 2, sikkim: 3 }, second) }));
  assert.deepEqual(second, ['sikkim:2']);
  assert.equal(res.complete, true);
  assert.equal(res.rowCount, 5);
  assert.equal(res.sourceUpdatedDate, '2026-10-13');
  db.close();
});

test('a state that keeps failing does not block the states after it', async () => {
  const db = tempDb();
  const seen = [];
  const fetchImpl = upstream({ goa: 1, sikkim: 1 }, seen, (s) => s === 'goa');
  await assert.rejects(() => runIngest(opts(db, { fetchImpl })), /goa/);
  assert.ok(seen.includes('sikkim:0'));
  db.close();
});

test('an empty page before the reported total is an error, not a finished state', async () => {
  const db = tempDb();
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ total: 5, records: [] }) });
  await assert.rejects(() => runIngest(opts(db, { fetchImpl, states: ['goa'] })), /empty page/);
  assert.equal(await metaRows(db), 0);
  db.close();
});

test('the deadline stops cleanly without writing meta', async () => {
  const db = tempDb();
  const res = await runIngest(opts(db, { fetchImpl: upstream({ goa: 1, sikkim: 1 }, []), deadlineMs: -1 }));
  assert.equal(res.complete, false);
  assert.equal(await metaRows(db), 0);
  db.close();
});

test('the default is 5 retries', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return { ok: false, status: 502, json: async () => ({}) };
  };
  await assert.rejects(() => fetchWithRetry('https://x.test', { fetchImpl, sleep: async () => {} }), /502/);
  assert.equal(calls, 6);
});

test('shards cover every state exactly once', () => {
  const all = [0, 1, 2, 3].flatMap((i) => shardStates(i, 4));
  assert.deepEqual([...all].sort(), [...DEFAULT_STATES].sort());
});

test('a failure after some pages loaded is marked as progressed; with none it is not', async () => {
  const db = tempDb();
  const some = upstream({ goa: 1, sikkim: 1 }, [], (s) => s === 'sikkim');
  await assert.rejects(() => runIngest(opts(db, { fetchImpl: some })), (e) => e.progressed === true);
  const none = upstream({ goa: 1, sikkim: 1 }, [], () => true);
  await assert.rejects(() => runIngest(opts(db, { fetchImpl: none })), (e) => e.progressed === false);
  db.close();
});
