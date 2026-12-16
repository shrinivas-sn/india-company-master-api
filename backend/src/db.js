'use strict';

const { createClient } = require('@libsql/client');

function createDbClient({ url, authToken } = {}) {
  const dbUrl = (url || process.env.TURSO_DATABASE_URL || 'file:./local.db').trim();
  const token = authToken !== undefined ? authToken : (process.env.TURSO_AUTH_TOKEN || '').trim() || undefined;
  return createClient({
    url: dbUrl,
    ...(token ? { authToken: token } : {}),
  });
}

// The exact CompanyStateCode spellings data.gov.in uses.
const DEFAULT_STATES = [
  'andaman and nicobar islands',
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chandigarh',
  'chattisgarh',
  'dadra & nagar haveli',
  'daman and diu',
  'delhi',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jammu & kashmir',
  'jharkhand',
  'karnataka',
  'kerala',
  'ladakh',
  'lakshadweep',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'orissa',
  'pondicherry',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
];

const STATE_ALIASES = {
  odisha: 'orissa',
  puducherry: 'pondicherry',
  chhattisgarh: 'chattisgarh',
  'andaman & nicobar islands': 'andaman and nicobar islands',
  'jammu and kashmir': 'jammu & kashmir',
  'dadra and nagar haveli': 'dadra & nagar haveli',
};

function normalizeNameKey(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function prefixBounds(prefix) {
  const lo = normalizeNameKey(prefix);
  if (!lo) return ['', '\u{10FFFF}'];
  // Whole code points: half an emoji is not a valid upper bound.
  const chars = Array.from(lo);
  let next = chars.pop().codePointAt(0) + 1;
  if (next >= 0xd800 && next <= 0xdfff) next = 0xe000;
  return [lo, chars.join('') + String.fromCodePoint(Math.min(next, 0x10ffff))];
}

// Not part of initSchema: building it writes one row per company.
async function createStateIndex(client) {
  await client.execute('CREATE INDEX IF NOT EXISTS idx_companies_state ON companies(company_state_code, cin)');
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS companies (
    cin TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    company_roc_code TEXT,
    company_category TEXT,
    company_sub_category TEXT,
    company_class TEXT,
    authorized_capital TEXT,
    paidup_capital TEXT,
    company_registration_date TEXT,
    registered_office_address TEXT,
    listing_status TEXT,
    company_status TEXT,
    company_state_code TEXT,
    company_indian_foreign TEXT,
    nic_code TEXT,
    company_industrial_classification TEXT
  ) WITHOUT ROWID`,
  'CREATE INDEX IF NOT EXISTS idx_companies_name_key ON companies(name_key)',
  `CREATE TABLE IF NOT EXISTS state_counts (
    state TEXT PRIMARY KEY,
    total INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
  )`,
];

async function initSchema(client) {
  for (const sql of SCHEMA_STATEMENTS) {
    await client.execute(sql);
  }
}

function strOrNull(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function normalizeRecord(raw) {
  const cin = String(raw?.CIN ?? raw?.cin ?? '').trim().toUpperCase();
  const companyName = String(raw?.CompanyName ?? raw?.company_name ?? '').trim();
  return {
    cin,
    company_name: companyName,
    name_key: normalizeNameKey(companyName),
    company_roc_code: strOrNull(raw?.CompanyROCcode ?? raw?.company_roc_code),
    company_category: strOrNull(raw?.CompanyCategory ?? raw?.company_category),
    company_sub_category: strOrNull(raw?.CompanySubCategory ?? raw?.company_sub_category),
    company_class: strOrNull(raw?.CompanyClass ?? raw?.company_class),
    authorized_capital: strOrNull(raw?.AuthorizedCapital ?? raw?.authorized_capital),
    paidup_capital: strOrNull(raw?.PaidupCapital ?? raw?.paidup_capital),
    company_registration_date: strOrNull(raw?.CompanyRegistrationdate_date ?? raw?.company_registration_date),
    registered_office_address: strOrNull(raw?.Registered_Office_Address ?? raw?.registered_office_address),
    listing_status: strOrNull(raw?.Listingstatus ?? raw?.listing_status),
    company_status: strOrNull(raw?.CompanyStatus ?? raw?.company_status),
    company_state_code: strOrNull(raw?.CompanyStateCode ?? raw?.company_state_code)?.toLowerCase() ?? null,
    company_indian_foreign: strOrNull(raw?.['CompanyIndian/Foreign Company'] ?? raw?.company_indian_foreign),
    nic_code: strOrNull(raw?.nic_code),
    company_industrial_classification: strOrNull(
      raw?.CompanyIndustrialClassification ?? raw?.company_industrial_classification
    ),
  };
}

function rowToCompany(row) {
  if (!row) return null;
  return {
    cin: row.cin,
    company_name: row.company_name,
    company_roc_code: row.company_roc_code,
    company_category: row.company_category,
    company_sub_category: row.company_sub_category,
    company_class: row.company_class,
    authorized_capital: row.authorized_capital,
    paidup_capital: row.paidup_capital,
    company_registration_date: row.company_registration_date,
    registered_office_address: row.registered_office_address,
    listing_status: row.listing_status,
    company_status: row.company_status,
    company_state_code: row.company_state_code,
    company_indian_foreign: row.company_indian_foreign,
    nic_code: row.nic_code,
    company_industrial_classification: row.company_industrial_classification,
  };
}

module.exports = {
  createDbClient,
  initSchema,
  createStateIndex,
  DEFAULT_STATES,
  STATE_ALIASES,
  normalizeNameKey,
  prefixBounds,
  normalizeRecord,
  rowToCompany,
};
