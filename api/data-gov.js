'use strict';

// Mumbai (bom1) relay for backend/scripts/ingest.js because US GitHub Actions runners
// hit TCP blocks/timeouts against api.data.gov.in. Requires INGEST_RELAY_SECRET.
const { createHash, timingSafeEqual } = require('node:crypto');

const RESOURCE_ID = '4dbe5667-7b6b-41d7-82af-211562424d9a';
const BASE_URL = 'https://api.data.gov.in/resource';
const MAX_LIMIT = 1000;
const UPSTREAM_TIMEOUT_MS = 20000;

const digest = (text) => createHash('sha256').update(text).digest();
const wholeNumber = (value) => (typeof value === 'string' && /^\d{1,7}$/.test(value.trim()) ? Number(value.trim()) : null);

function createRelay({
  getSecret = () => process.env.INGEST_RELAY_SECRET,
  fetchFn = (...args) => globalThis.fetch(...args),
  log = console.error,
} = {}) {
  return async function relay(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const refuse = (status, code, message) => res.status(status).json({ success: false, error: { code, message } });

    if (req.method !== 'GET') return refuse(405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed.');
    const secret = (getSecret() || '').trim();
    if (!secret) return refuse(503, 'RELAY_NOT_CONFIGURED', 'The relay has no secret set.');

    const auth = req.headers?.authorization;
    if (typeof auth !== 'string' || !timingSafeEqual(digest(auth), digest(`Bearer ${secret}`))) {
      return refuse(401, 'UNAUTHORIZED', 'Missing or wrong relay secret.');
    }

    const rawKey = req.headers['x-data-gov-api-key'];
    const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!apiKey) return refuse(400, 'MISSING_API_KEY', 'Header x-data-gov-api-key is required.');

    const resource = typeof req.query?.resource === 'string' ? req.query.resource.trim() : '';
    if (resource !== RESOURCE_ID) return refuse(400, 'INVALID_RESOURCE', 'Unsupported resource.');

    const offset = wholeNumber(req.query?.offset === undefined ? '0' : String(req.query.offset));
    const limit = wholeNumber(req.query?.limit === undefined ? String(MAX_LIMIT) : String(req.query.limit));
    if (offset === null || limit === null || limit < 1 || limit > MAX_LIMIT) {
      return refuse(400, 'INVALID_PAGE', `offset must be a non-negative integer and limit 1 to ${MAX_LIMIT}.`);
    }

    const url = new URL(`${BASE_URL}/${RESOURCE_ID}`);
    const params = new URLSearchParams({
      'api-key': apiKey,
      format: 'json',
      offset: String(offset),
      limit: String(limit),
    });
    if (typeof req.query?.state === 'string' && req.query.state.trim()) {
      params.set('filters[CompanyStateCode]', req.query.state.trim());
    }
    url.search = params.toString();

    try {
      const upstream = await fetchFn(url.href, {
        redirect: 'error',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        headers: { Accept: 'application/json' },
      });
      if (upstream.status === 401 || upstream.status === 403) return refuse(403, 'KEY_REFUSED', 'data.gov.in refused the key.');
      if (upstream.status === 429) return refuse(429, 'UPSTREAM_BUSY', 'data.gov.in is rate limiting requests.');
      if (!upstream.ok) return refuse(502, 'UPSTREAM_ERROR', `data.gov.in answered HTTP ${upstream.status}.`);
      return res.status(200).json(await upstream.json());
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      log(`data-gov relay failed: ${err?.cause?.code || err?.name || 'unknown'}`);
      return timedOut
        ? refuse(504, 'UPSTREAM_TIMEOUT', 'data.gov.in timed out.')
        : refuse(502, 'UPSTREAM_UNREACHABLE', 'data.gov.in could not be reached.');
    }
  };
}

const handler = createRelay();
handler.createRelay = createRelay;
module.exports = handler;
