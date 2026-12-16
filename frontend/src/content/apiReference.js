export const RATE_LIMIT_GUIDE = [
  'No key or signup. Each IP can make 600 requests in 15 minutes; answers served from the CDN cache do not count.',
  'Every answer from the server carries RateLimit-Limit, RateLimit-Remaining and RateLimit-Reset headers (cached answers may show old values).',
  'Over the limit you get HTTP 429 with error.code RATE_LIMITED, error.retry_after_seconds and a Retry-After header. Wait, then continue from the same cursor.',
  'To fetch a lot, use limit=50, follow meta.next_cursor one request at a time, and keep what you already have.',
  'HTTP 503 with DB_UNAVAILABLE means the database is busy: retry after the Retry-After seconds.',
];

export const API_ENDPOINTS = [
  {
    method: 'GET',
    path: '/v1/company/:cin',
    summary: 'Look up one registered Indian company by its 21-character CIN, or one LLP by its LLPIN (such as ACQ-3882).',
    query: 'Path param: cin (21-character CIN, or LLPIN such as ACQ-3882)',
    example: '/v1/company/U27900GJ2025PTC166696',
    parameters: [
      {
        name: 'cin',
        in: 'path',
        required: true,
        schema: { type: 'string', pattern: '^([LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}|[A-Z]{3}-[0-9]{4})$' },
        description: '21-character CIN, or LLPIN',
      },
    ],
  },
  {
    method: 'GET',
    path: '/v1/search',
    summary: 'Case-insensitive company name prefix search using the normalized name_key index.',
    query: 'name (required, min 3 chars), limit (1-50, default 20), cursor (optional)',
    example: '/v1/search?name=EMSGLOB&limit=20',
    parameters: [
      { name: 'name', in: 'query', required: true, schema: { type: 'string', minLength: 3 }, description: 'Company name prefix (at least 3 characters)' },
      { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 }, description: 'Max rows to return (capped at 50)' },
      { name: 'cursor', in: 'query', required: false, schema: { type: 'string' }, description: 'Opaque pagination cursor from meta.next_cursor' },
    ],
  },
  {
    method: 'GET',
    path: '/v1/companies',
    summary: 'Cursor-paginated list of companies in one state. A page can hold fewer than limit rows, or none; keep following meta.next_cursor until it is null.',
    query: 'state (required, lower-case), limit (1-50, default 20), cursor (optional)',
    example: '/v1/companies?state=gujarat&limit=20',
    parameters: [
      { name: 'state', in: 'query', required: true, schema: { type: 'string' }, description: 'Lower-case MCA CompanyStateCode (see /v1/stats/state)' },
      { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 }, description: 'Max rows to return (capped at 50)' },
      { name: 'cursor', in: 'query', required: false, schema: { type: 'string' }, description: 'Opaque pagination cursor from meta.next_cursor' },
    ],
  },
  {
    method: 'GET',
    path: '/v1/stats/state',
    summary: 'Return precomputed company counts per state from state_counts.',
    query: 'None',
    example: '/v1/stats/state',
    parameters: [],
  },
  {
    method: 'GET',
    path: '/meta',
    summary: 'Dataset freshness, row count, attribution, and GODL-India licence metadata.',
    query: 'None',
    example: '/meta',
    parameters: [],
  },
  {
    method: 'GET',
    path: '/health',
    summary: 'Service health check with no-store cache headers.',
    query: 'None',
    example: '/health',
    parameters: [],
  },
];
