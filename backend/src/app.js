'use strict';

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { createDbClient, normalizeNameKey, prefixBounds, rowToCompany } = require('./db');

const CIN_RE = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const LLPIN_RE = /^[A-Z]{3}-[0-9]{4}$/;
const ATTRIBUTION = 'Data: Ministry of Corporate Affairs via data.gov.in, Government Open Data License - India';
const LICENCE = 'Government Open Data License - India (GODL)';
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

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

function sendError(res, status, code, message) {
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
  if (typeof raw !== 'string') throw new Error('Invalid cursor');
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
    })
  );

  if (options.rateLimit !== false) {
    app.use(
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: options.rateLimitMax || 100,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests. Rate limit is 100 requests per 15 minutes.',
          },
        },
      })
    );
  }

  async function readMeta() {
    const res = await db.execute('SELECT key, value FROM meta');
    const map = Object.fromEntries(res.rows.map((r) => [r.key, r.value]));
    return {
      source_updated_date: map.source_updated_date || null,
      row_count: map.row_count !== undefined ? Number(map.row_count) : null,
      ingested_at: map.ingested_at || null,
      attribution: ATTRIBUTION,
      licence: LICENCE,
    };
  }

  const handleMeta = async (req, res, next) => {
    try {
      const meta = await readMeta();
      res.set('Cache-Control', 'public, max-age=3600');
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
      const result = await db.execute({
        sql: `SELECT ${COMPANY_COLUMNS} FROM companies WHERE cin = ?`,
        args: [cin],
      });
      if (result.rows.length === 0) {
        return sendError(res, 404, 'NOT_FOUND', `Company with CIN "${cin}" was not found.`);
      }
      res.set('Cache-Control', 'public, max-age=3600');
      return res.status(200).json({
        success: true,
        data: rowToCompany(result.rows[0]),
        meta: { count: 1 },
      });
    } catch (err) {
      return next(err);
    }
  });

  v1.get('/search', async (req, res, next) => {
    try {
      const prefix = normalizeNameKey(req.query.name || '');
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
      let sql;
      let args;
      if (cursor) {
        sql = `SELECT ${COMPANY_COLUMNS} FROM companies
               WHERE name_key >= ? AND name_key < ?
                 AND (name_key > ? OR (name_key = ? AND cin > ?))
               ORDER BY name_key, cin LIMIT ?`;
        args = [lo, hi, cursor.name_key, cursor.name_key, cursor.cin, limit + 1];
      } else {
        sql = `SELECT ${COMPANY_COLUMNS} FROM companies
               WHERE name_key >= ? AND name_key < ?
               ORDER BY name_key, cin LIMIT ?`;
        args = [lo, hi, limit + 1];
      }

      const result = await db.execute({ sql, args });
      const hasMore = result.rows.length > limit;
      const slice = hasMore ? result.rows.slice(0, limit) : result.rows;
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last ? encodeCursor({ name_key: last.name_key, cin: last.cin }) : null;

      res.set('Cache-Control', 'public, max-age=3600');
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
      const rawState = String(req.query.state || '').trim().toLowerCase();
      if (!rawState) {
        return sendError(res, 400, 'MISSING_PARAM', 'Query parameter "state" is required.');
      }

      const limitParsed = parseLimit(req.query.limit);
      if (limitParsed.error) {
        return sendError(res, 400, 'INVALID_PARAM', limitParsed.error);
      }
      const limit = limitParsed.value;

      const statesRes = await db.execute('SELECT state FROM state_counts ORDER BY state');
      const validStates = statesRes.rows.map((r) => r.state);
      if (!validStates.includes(rawState)) {
        return sendError(
          res,
          404,
          'UNKNOWN_STATE',
          `Unknown state "${rawState}". Valid states: ${validStates.join(', ')}`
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

      const sql = cursor
        ? `SELECT ${COMPANY_COLUMNS} FROM companies WHERE company_state_code = ? AND cin > ? ORDER BY cin LIMIT ?`
        : `SELECT ${COMPANY_COLUMNS} FROM companies WHERE company_state_code = ? ORDER BY cin LIMIT ?`;
      const args = cursor ? [rawState, cursor.cin, limit + 1] : [rawState, limit + 1];

      const result = await db.execute({ sql, args });
      const hasMore = result.rows.length > limit;
      const slice = hasMore ? result.rows.slice(0, limit) : result.rows;
      const last = slice[slice.length - 1];
      const nextCursor = hasMore && last ? encodeCursor({ cin: last.cin }) : null;

      res.set('Cache-Control', 'public, max-age=3600');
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
      const result = await db.execute('SELECT state, total FROM state_counts ORDER BY state');
      const rows = result.rows.map((r) => ({ state: r.state, total: Number(r.total) }));
      res.set('Cache-Control', 'public, max-age=3600');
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
    if (status >= 500) console.error(err);
    sendError(res, status, status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST', status >= 500 ? 'Internal server error.' : err.message);
  });

  return app;
}

module.exports = { createApp, CIN_RE, ATTRIBUTION, LICENCE };
