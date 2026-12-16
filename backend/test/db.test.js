'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createDbClient, initSchema, normalizeNameKey, prefixBounds } = require('../src/db');

function tempDbUrl() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mca-db-test-'));
  return { dir, url: `file:${path.join(dir, 'test.db')}` };
}

function cleanupTempDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 25 });
  } catch {
    // Windows native file handles may release on process exit
  }
}

test('db creates the schema twice without error', async () => {
  const { dir, url } = tempDbUrl();
  const client = createDbClient({ url });
  try {
    await initSchema(client);
    await initSchema(client);
    const indexes = await client.execute("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='companies'");
    const names = indexes.rows.map((r) => r.name);
    assert.ok(names.includes('idx_companies_name_key'));
    assert.equal(names.filter((n) => !n.startsWith('sqlite_autoindex')).length, 1, 'only one secondary index allowed');
  } finally {
    client.close();
    cleanupTempDir(dir);
  }
});

test('a CIN lookup uses the primary key (EXPLAIN QUERY PLAN mentions the primary key)', async () => {
  const { dir, url } = tempDbUrl();
  const client = createDbClient({ url });
  try {
    await initSchema(client);
    const plan = await client.execute({
      sql: 'EXPLAIN QUERY PLAN SELECT * FROM companies WHERE cin = ?',
      args: ['U27900GJ2025PTC166696'],
    });
    const detail = plan.rows.map((r) => String(r.detail || '')).join(' ');
    assert.match(detail, /PRIMARY KEY|SEARCH companies/i);
    assert.doesNotMatch(detail, /\bSCAN companies\b/i);
  } finally {
    client.close();
    cleanupTempDir(dir);
  }
});

test('a name-prefix search uses name_key (plan mentions the index)', async () => {
  const { dir, url } = tempDbUrl();
  const client = createDbClient({ url });
  try {
    await initSchema(client);
    const [lo, hi] = prefixBounds(normalizeNameKey('EMSGLOB'));
    const plan = await client.execute({
      sql: 'EXPLAIN QUERY PLAN SELECT * FROM companies WHERE name_key >= ? AND name_key < ? ORDER BY name_key, cin LIMIT 20',
      args: [lo, hi],
    });
    const detail = plan.rows.map((r) => String(r.detail || '')).join(' ');
    assert.match(detail, /idx_companies_name_key/i);
    assert.doesNotMatch(detail, /\bSCAN companies\b/i);
  } finally {
    client.close();
    cleanupTempDir(dir);
  }
});
