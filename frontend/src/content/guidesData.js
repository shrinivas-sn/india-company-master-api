export const GUIDES = [
  {
    id: 'cin-lookup-and-format-validation',
    title: 'CIN Lookup and 21-Character Format Validation',
    summary: 'How to validate and look up Indian Corporate Identification Numbers via GET /v1/company/{cin} without API keys.',
    readTime: '4 min read',
    category: 'Lookup & Validation',
    date: '2026-12-16',
    keywords: ['mca cin lookup api', 'cin validation regex', 'indian company master api', 'company cin number search', 'cin verification api'],
    sections: [
      {
        heading: 'CIN Structure Checked by the API',
        content: 'Every CIN is a 21-character uppercase identifier matching ^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$. Malformed CINs return HTTP 400 with error code INVALID_CIN; valid-format CINs absent from the dataset return HTTP 404.',
      },
      {
        heading: 'Sample Lookup Request',
        code: 'curl -s "https://india-company-master-api.vercel.app/v1/company/U27900GJ2025PTC166696"',
      },
      {
        heading: 'Privacy & Scope Boundaries',
        content: 'Responses include public corporate fields such as company name, ROC, capital, registration date, address, and industrial classification. Director names, DINs, and email addresses are not stored or served.',
      },
    ],
  },
  {
    id: 'llpin-lookup',
    title: 'LLPIN Lookup: Find an Indian LLP by Number',
    summary: 'Look up an Indian Limited Liability Partnership by LLPIN, such as ACQ-3882, with GET /v1/company/{llpin} and no API key.',
    readTime: '2 min read',
    category: 'Lookup & Validation',
    date: '2026-12-16',
    keywords: ['llpin lookup', 'llp search by llpin', 'llpin number format', 'llp master data api'],
    sections: [
      {
        heading: 'LLPIN Format',
        content: 'An LLPIN is three letters, a hyphen and four digits, for example ACQ-3882. The same endpoint that takes a CIN takes an LLPIN. A valid LLPIN that is not in the dataset returns HTTP 404.',
      },
      {
        heading: 'Sample Request',
        code: 'curl -s "https://india-company-master-api.vercel.app/v1/company/ACQ-3882"',
      },
    ],
  },
  {
    id: 'name-prefix-search-and-cursor-paging',
    title: 'Company Name Prefix Search and Cursor Pagination',
    summary: 'Using GET /v1/search?name= and GET /v1/companies?state= with keyset cursors and the 50-row page cap.',
    readTime: '5 min read',
    category: 'Search & Pagination',
    date: '2026-12-16',
    keywords: ['mca company search api', 'cursor pagination rest api', 'company name prefix india'],
    sections: [
      {
        heading: 'Indexed Prefix Matching',
        content: 'The name parameter must be at least 3 characters after collapsing spaces. Queries match against the upper-cased name_key index, and limit is capped at 50 rows per page to avoid full-table scans.',
      },
      {
        heading: 'Paging Through Results',
        code: 'curl -s "https://india-company-master-api.vercel.app/v1/search?name=EMSGLOB&limit=20"',
      },
      {
        heading: 'State Browsing Without Extra Filters',
        content: 'To page through companies in one state, use GET /v1/companies?state=gujarat&limit=20 and pass meta.next_cursor on subsequent calls. Status, class, and ROC filters are not supported in v1.',
      },
    ],
  },
  {
    id: 'data-freshness-godl-and-state-counts',
    title: 'Dataset Freshness, Precomputed State Counts, and GODL Attribution',
    summary: 'Inspecting /v1/stats/state and /meta to track upstream MCA lag and GODL-India attribution.',
    readTime: '4 min read',
    category: 'Operations & Governance',
    date: '2026-12-16',
    keywords: ['godl india attribution', 'mca company counts by state', 'data.gov.in mca lag'],
    sections: [
      {
        heading: 'Precomputed State Counts',
        content: 'GET /v1/stats/state reads only the precomputed state_counts table so aggregate dashboards never scan millions of company rows.',
      },
      {
        heading: 'Checking Freshness and Attribution',
        code: 'curl -s "https://india-company-master-api.vercel.app/meta"',
      },
      {
        heading: 'Understanding Upstream Lag',
        content: 'Monthly ingestion pulls state-by-state from data.gov.in under GODL-India. Because the upstream dataset is updated periodically by MCA, live MCA21 filings and financial statements are not included.',
      },
    ],
  },
];
