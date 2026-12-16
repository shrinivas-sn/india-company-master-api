'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createDbClient, initSchema, createStateIndex, prefixBounds } = require('../src/db');
const { createApp } = require('../src/app');

const cinOf = (n) => `U${String(n).padStart(5, '0')}KA2020PTC000001`;

async function seed() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mca-perf-'));
  const db = createDbClient({ url: `file:${path.join(dir, 'p.db')}` });
  await initSchema(db);
  // 30 companies; every tenth one is in goa, the rest in delhi.
  for (let n = 1; n <= 30; n += 1) {
    await db.execute({
      sql: 'INSERT INTO companies (cin, company_name, name_key, company_state_code) VALUES (?, ?, ?, ?)',
      args: [cinOf(n), `ACME ${n}`, `ACME ${String(n).padStart(2, '0')}`, n % 10 === 0 ? 'goa' : 'delhi'],
    });
  }
  return db;
}

async function serve(db, options = {}) {
  const sql = [];
  const spy = { execute: (s) => (sql.push(s.sql || s), db.execute(s)) };
  const server = http.createServer(createApp({ db: spy, rateLimit: false, ...options }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const get = async (url) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`);
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
  return { get, sql, close: () => new Promise((r) => server.close(r)) };
}

async function allCins(get, url) {
  const cins = [];
  let cursor = '';
  for (let i = 0; i < 50; i += 1) {
    const { body } = await get(`${url}${cursor ? `&cursor=${cursor}` : ''}`);
    cins.push(...body.data.map((r) => r.cin));
    cursor = body.meta.next_cursor;
    if (!cursor) return cins;
  }
  throw new Error('cursor never ended');
}

test('without a state index, a state page reads a bounded window and misses nothing', async () => {
  const db = await seed();
  const s = await serve(db, { scanWindow: 7 });
  assert.deepEqual(await allCins(s.get, '/v1/companies?state=goa&limit=2'), [cinOf(10), cinOf(20), cinOf(30)]);
  assert.ok(s.sql.filter((q) => /FROM companies/.test(q) && !/ IN \(/.test(q)).every((q) => /LIMIT/.test(q) && !/company_state_code = \?/.test(q)));
  await s.close();
});

test('with the state index, the same listing uses it', async () => {
  const db = await seed();
  await createStateIndex(db);
  const s = await serve(db);
  assert.deepEqual(await allCins(s.get, '/v1/companies?state=goa&limit=2'), [cinOf(10), cinOf(20), cinOf(30)]);
  assert.ok(s.sql.some((q) => /INDEXED BY idx_companies_state/.test(q)));
  await s.close();
});

test('later search pages start at the cursor, not at the start of the prefix', async () => {
  const db = await seed();
  const s = await serve(db);
  assert.equal((await allCins(s.get, '/v1/search?name=acme&limit=4')).length, 30);
  const q = s.sql.filter((x) => /name_key/.test(x)).at(-1);
  const plan = await db.execute({ sql: `EXPLAIN QUERY PLAN ${q}`, args: ['A', 'B', 'A', 'x', 5] });
  assert.match(plan.rows.map((r) => r.detail).join(' '), /idx_companies_name_key/);
  assert.match(q, /\(name_key, cin\) > \(\?, \?\)/);
  await s.close();
});

test('a repeated lookup, including a miss, reaches the database once and is CDN cacheable', async () => {
  const s = await serve(await seed());
  for (const url of [`/v1/company/${cinOf(1)}`, `/v1/company/${cinOf(999)}`]) {
    await s.get(url);
    const before = s.sql.length;
    const res = await s.get(`${url.toLowerCase().replace('/v1/company', '/v1/company')}?x=1`);
    assert.equal(s.sql.length, before, url);
    assert.match(res.headers.get('vercel-cdn-cache-control'), /s-maxage=\d+, stale-while-revalidate/);
  }
  await s.close();
});

test('errors are not cached, and a database failure is a 503', async () => {
  const s = await serve({ execute: async () => { throw new Error('quota exceeded'); } });
  const res = await s.get(`/v1/company/${cinOf(1)}`);
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(res.headers.get('retry-after'));
  assert.equal(res.headers.get('vercel-cdn-cache-control'), null);
  await s.close();
});

test('state spellings, unfinished states and oversized input', async () => {
  const s = await serve(await seed());
  assert.equal((await s.get('/v1/companies?state=Odisha')).status, 200);
  assert.equal((await s.get('/v1/companies?state=atlantis')).status, 404);
  assert.equal((await s.get(`/v1/search?name=${'a'.repeat(201)}`)).status, 400);
  assert.equal((await s.get(`/v1/search?name=acme&cursor=${'a'.repeat(700)}`)).status, 400);
  assert.equal(prefixBounds('AB\u{1F600}')[1], 'AB\u{1F601}');
  await s.close();
});

test('a rate-limited caller is told the limit, how long to wait and how to fetch more', async () => {
  const s = await serve(await seed(), { rateLimit: true, rateLimitMax: 2 });
  const first = await s.get(`/v1/company/${cinOf(1)}`);
  assert.ok(first.headers.get('ratelimit-remaining'));
  await s.get(`/v1/company/${cinOf(2)}`);
  const res = await s.get(`/v1/company/${cinOf(3)}`);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(Number(res.headers.get('retry-after')) > 0);
  assert.match(res.headers.get('access-control-expose-headers'), /Retry-After/);
  const e = res.body.error;
  assert.equal(e.code, 'RATE_LIMITED');
  assert.ok(e.retry_after_seconds > 0 && e.retry_after_seconds <= 900);
  assert.equal(e.limit, 2);
  assert.equal(e.window_seconds, 900);
  assert.ok(e.tips.length > 0);
  assert.equal((await s.get('/health')).status, 200);
  await s.close();
});
