'use strict';

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { createDbClient, normalizeNameKey, prefixBounds, rowToCompany, DEFAULT_STATES, STATE_ALIASES } = require('./db');
const { createCache } = require('./cache');

const CIN_RE = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const LLPIN_RE = /^[A-Z]{3}-[0-9]{4}$/;
const ATTRIBUTION = 'Data: Ministry of Corporate Affairs via data.gov.in, Government Open Data License - India';
const LICENCE = 'Government Open Data License - India (GODL)';
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_NAME_LENGTH = 200;
const MAX_CURSOR_LENGTH = 600;
const SCAN_WINDOW = 5000; // rows one state page may read while there is no state index
const DB_TIMEOUT_MS = 8000;
// Per IP, counted per server instance. Responses served by the CDN never reach the count.
const RATE_LIMIT = 600;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_TIPS = [
  'Wait retry_after_seconds, then continue from the same cursor; nothing is lost.',
  'Ask for limit=50 to get the most rows per request.',
  'Follow meta.next_cursor instead of starting again from the first page.',
  'Keep responses you already have: the data changes about once a month.',
];

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const COMPANY_COLUMNS = [
  'cin',
  'company_name',
  'name_key',
  'company_roc_code',
  'company_category',
  'company_sub_category',
  'company_class',
  'authorized_capital',
  'paidup_capital',
  'company_registration_date',
  'registered_office_address',
  'listing_status',
  'company_status',
  'company_state_code',
  'company_indian_foreign',
  'nic_code',
  'company_industrial_classification',
].join(', ');

// Browsers keep a response for 5 minutes; Vercel's CDN keeps it for cdnSeconds, serves it
// while refreshing, and keeps serving it if the database is down.
function cacheable(res, cdnSeconds) {
  res.set('Cache-Control', 'public, max-age=300');
  res.set('Vercel-CDN-Cache-Control', `public, s-maxage=${cdnSeconds}, stale-while-revalidate=${DAY}, stale-if-error=${7 * DAY}`);
}

function sendError(res, status, code, message) {
  res.set('Cache-Control', 'no-store');
  return res.status(status).json({
    success: false,
    error: { code, message },
  });
}

function parseLimit(raw) {
  if (raw === undefined || raw === '') return { value: DEFAULT_LIMIT };
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    return { error: 'Query parameter "limit" must be a positive integer.' };
  }
  const num = Number(raw.trim());
  if (num < 1) return { error: 'Query parameter "limit" must be at least 1.' };
  return { value: Math.min(MAX_LIMIT, num) };
}

function encodeCursor(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function decodeCursor(raw, expectedKeys) {
  if (!raw) return null;
  if (typeof raw !== 'string' || raw.length > MAX_CURSOR_LENGTH) throw new Error('Invalid cursor');
  const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid cursor');
  for (const key of expectedKeys) {
    if (typeof parsed[key] !== 'string' || !parsed[key]) throw new Error('Invalid cursor');
  }
  return parsed;
}

function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const db = options.db || createDbClient();

  app.use(
    cors({
      origin: '*',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept'],
      exposedHeaders: ['Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
      maxAge: DAY,
    })
  );

  if (options.rateLimit !== false) {
    app.use(
      rateLimit({
        windowMs: RATE_WINDOW_MS,
        limit: options.rateLimitMax || RATE_LIMIT,
        standardHeaders: true,
        legacyHeaders: false,
        skip: (req) => req.path === '/health',
        handler: (req, res, _next, opts) => {
          const resetAt = req.rateLimit?.resetTime?.getTime() ?? Date.now() + RATE_WINDOW_MS;
          const wait = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
          res.set('Cache-Control', 'no-store');
          res.set('Retry-After', String(wait));
          res.status(429).json({
            success: false,
            error: {
              code: 'RATE_LIMITED',
              message: `You reached ${opts.limit} requests in 15 minutes. Try again in ${wait} seconds.`,
              limit: opts.limit,
              window_seconds: RATE_WINDOW_MS / 1000,
              retry_after_seconds: wait,
              tips: RATE_TIPS,
            },
          });
        },
      })
    );
  }

  const cached = createCache();
  const scanWindow = options.scanWindow || SCAN_WINDOW;

  // One timeout, one retry for a dropped connection, and a 503 when the database cannot answer.
  async function query(sql, args = []) {
    for (let attempt = 1; ; attempt += 1) {
      let timer;
      try {
        return await Promise.race([
          db.execute({ sql, args }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('database timeout')), DB_TIMEOUT_MS);
          }),
        ]);
      } catch (err) {
        const dropped = /fetch failed|ECONNRESET|socket|network/i.test(`${err.message} ${err.cause?.code || ''}`);
        if (attempt === 1 && dropped) continue;
        console.error(err);
        const unavailable = new Error('The database is not available. Try again shortly.');
        unavailable.status = 503;
        throw unavailable;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const readMeta = () =>
    cached('meta', 5 * MINUTE * 1000, async () => {
      const res = await query('SELECT key, value FROM meta');
      const map = Object.fromEntries(res.rows.map((r) => [r.key, r.value]));
      return {
        source_updated_date: map.source_updated_date || null,
        row_count: map.row_count !== undefined ? Number(map.row_count) : null,
        ingested_at: map.ingested_at || null,
        attribution: ATTRIBUTION,
        licence: LICENCE,
      };
    });

  const readStats = () =>
    cached('stats', 5 * MINUTE * 1000, async () => {
      const res = await query('SELECT state, total FROM state_counts ORDER BY state');
      return res.rows.map((r) => ({ state: r.state, total: Number(r.total) }));
    });

  const hasStateIndex = () =>
    cached('state-index', 10 * MINUTE * 1000, async () => {
      const res = await query("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_companies_state'");
      return res.rows.length > 0;
    });

  // While the first load is still running, a record can appear at any time.
  const dataTtl = async (full) => ((await readMeta()).row_count === null ? 5 * MINUTE : full);

  const handleMeta = async (req, res, next) => {
    try {
      const meta = await readMeta();
      cacheable(res, await dataTtl(HOUR));
      return res.status(200).json({
        success: true,
        data: meta,
        meta: {
          latest_fetched_at: meta.ingested_at,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data: {
        name: 'India Company Master Data (MCA) Lookup API',
        status: 'ok',
      },
      meta: { timestamp: new Date().toISOString() },
    });
  });

  app.get('/', (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: 'India Company Master Data (MCA) Lookup API',
        version: '1.0.0',
        status: 'healthy',
        attribution: ATTRIBUTION,
        endpoints: [
          'GET /v1/company/{cin}',
          'GET /v1/search?name={prefix}',
          'GET /v1/companies?state={state}',
          'GET /v1/stats/state',
          'GET /meta',
          'GET /health',
        ],
      },
      meta: { timestamp: new Date().toISOString() },
    });
  });

  app.get('/meta', handleMeta);
  app.get('/v1/meta', handleMeta);

  const v1 = express.Router();

  v1.use((req, res, next) => {
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v !== 'string') {
        return sendError(res, 400, 'INVALID_PARAM', `Parameter "${k}" must be a single string value.`);
      }
    }
    next();
  });

  v1.get('/company/:cin', async (req, res, next) => {
    try {
      const cin = String(req.params.cin || '').trim().toUpperCase();
      if (!CIN_RE.test(cin) && !LLPIN_RE.test(cin)) {
        return sendError(
          res,
          400,
          'INVALID_CIN',
          'Use a 21-character CIN (^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$) or an LLPIN (^[A-Z]{3}-[0-9]{4}$).'
        );
      }
      const company = await cached(`company:${cin}`, 5 * MINUTE * 1000, async () => {
        const result = await query(`SELECT ${COMPANY_COLUMNS} FROM companies WHERE cin = ?`, [cin]);
        return rowToCompany(result.rows[0]);
      });
      if (!company) {
        cacheable(res, await dataTtl(HOUR));
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: `Company with CIN "${cin}" was not found.` },
        });
      }
      cacheable(res, await dataTtl(DAY));
      return res.status(200).json({
        success: true,
        data: company,
        meta: { count: 1 },
      });
    } catch (err) {
      return next(err);
    }
  });

  v1.get('/search', async (req, res, next) => {
    try {
      const prefix = normalizeNameKey(req.query.name || '');
      if (prefix.length > MAX_NAME_LENGTH) {
        return sendError(res, 400, 'INVALID_PARAM', `Query parameter "name" must be at most ${MAX_NAME_LENGTH} characters.`);
      }
      if (prefix.length < 3) {
        return sendError(res, 400, 'INVALID_PARAM', 'Query parameter "name" must be at least 3 characters.');
      }
      const limitParsed = parseLimit(req.query.limit);
      if (limitParsed.error) {
        return sendError(res, 400, 'INVALID_PARAM', limitParsed.error);
      }
      const limit = limitParsed.value;

      let cursor = null;
      if (req.query.cursor) {
        try {
          cursor = decodeCursor(req.query.cursor, ['name_key', 'cin']);
        } catch {
          return sendError(res, 400, 'INVALID_PARAM', 'Invalid cursor.');
        }
      }

      const [lo, hi] = prefixBounds(prefix);
      const key = `search:${JSON.stringify([prefix, limit, cursor?.name_key, cursor?.cin])}`;
      const rows = await cached(key, 5 * MINUTE * 1000, async () => {
        // A later page starts the index range at the cursor, so earlier pages are not re-read.
        const result = cursor
          ? await query(
              `SELECT ${COMPANY_COLUMNS} FROM companies
               WHERE name_key >= ? AND name_key < ? AND (name_key, cin) > (?, ?)
               ORDER BY name_key, cin LIMIT ?`,
              [cursor.name_key > lo ? cursor.name_key : lo, hi, cursor.name_key, cursor.cin, limit + 1]
            )
          : await query(
              `SELECT ${COMPANY_COLUMNS} FROM companies WHERE name_key >= ? AND name_key < ? ORDER BY name_key, cin LIMIT ?`,
              [lo, hi, limit + 1]
            );
        return result.rows;
      });
      const slice = rows.slice(0, limit);
      const last = slice[slice.length - 1];
      const nextCursor = rows.length > limit && last ? encodeCursor({ name_key: last.name_key, cin: last.cin }) : null;

      cacheable(res, await dataTtl(DAY));
      return res.status(200).json({
        success: true,
        data: slice.map(rowToCompany),
        meta: {
          count: slice.length,
          limit,
          name: prefix,
          next_cursor: nextCursor,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  v1.get('/companies', async (req, res, next) => {
    try {
      const asked = String(req.query.state || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const rawState = Object.hasOwn(STATE_ALIASES, asked) ? STATE_ALIASES[asked] : asked;
      if (!rawState) {
        return sendError(res, 400, 'MISSING_PARAM', 'Query parameter "state" is required.');
      }

      const limitParsed = parseLimit(req.query.limit);
      if (limitParsed.error) {
        return sendError(res, 400, 'INVALID_PARAM', limitParsed.error);
      }
      const limit = limitParsed.value;

      // The fixed list, not state_counts: a state still loading is not an unknown state.
      if (!DEFAULT_STATES.includes(rawState)) {
        return sendError(
          res,
          404,
          'UNKNOWN_STATE',
          `Unknown state "${asked.slice(0, 60)}". Valid states: ${DEFAULT_STATES.join(', ')}`
        );
      }

      let cursor = null;
      if (req.query.cursor) {
        try {
          cursor = decodeCursor(req.query.cursor, ['cin']);
        } catch {
          return sendError(res, 400, 'INVALID_PARAM', 'Invalid cursor.');
        }
      }

      const after = cursor?.cin || '';
      const key = `state:${JSON.stringify([rawState, limit, after])}`;
      const page = await cached(key, 5 * MINUTE * 1000, async () => {
        if (await hasStateIndex()) {
          const result = await query(
            `SELECT ${COMPANY_COLUMNS} FROM companies INDEXED BY idx_companies_state
             WHERE company_state_code = ? AND cin > ? ORDER BY cin LIMIT ?`,
            [rawState, after, limit + 1]
          );
          const rows = result.rows.slice(0, limit);
          return { rows, next: result.rows.length > limit ? rows[rows.length - 1].cin : null };
        }
        // No index yet: look at a fixed window of rows instead of the whole table.
        const window = (await query('SELECT cin, company_state_code FROM companies WHERE cin > ? ORDER BY cin LIMIT ?', [after, scanWindow])).rows;
        const matches = window.filter((r) => r.company_state_code === rawState).map((r) => r.cin);
        const cins = matches.slice(0, limit);
        let next = null;
        if (matches.length > limit) next = cins[cins.length - 1];
        else if (window.length === scanWindow) next = window[window.length - 1].cin;
        if (cins.length === 0) return { rows: [], next };
        const result = await query(
          `SELECT ${COMPANY_COLUMNS} FROM companies WHERE cin IN (${cins.map(() => '?').join(', ')}) ORDER BY cin`,
          cins
        );
        return { rows: result.rows, next };
      });
      const slice = page.rows;
      const nextCursor = page.next ? encodeCursor({ cin: page.next }) : null;

      cacheable(res, await dataTtl(DAY));
      return res.status(200).json({
        success: true,
        data: slice.map(rowToCompany),
        meta: {
          count: slice.length,
          limit,
          state: rawState,
          next_cursor: nextCursor,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  v1.get('/stats/state', async (req, res, next) => {
    try {
      const rows = await readStats();
      cacheable(res, await dataTtl(HOUR));
      return res.status(200).json({
        success: true,
        data: rows,
        meta: { count: rows.length },
      });
    } catch (err) {
      return next(err);
    }
  });

  app.use('/v1', v1);

  app.use((req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'Endpoint not found.');
  });

  app.use((err, req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status === 503) {
      res.set('Retry-After', '30');
      return sendError(res, 503, 'DB_UNAVAILABLE', err.message);
    }
    if (status >= 500) console.error(err);
    sendError(res, status, status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST', status >= 500 ? 'Internal server error.' : err.message);
  });

  return app;
}

module.exports = { createApp, CIN_RE, ATTRIBUTION, LICENCE };
