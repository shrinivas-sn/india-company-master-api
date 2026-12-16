import { GUIDES } from './guidesData.js';

const PAGE_META = {
  '/': {
    title: 'India MCA Company Lookup API — Keyless CIN & Name Search',
    description: 'Free, keyless REST API for Ministry of Corporate Affairs (MCA) company lookup by CIN, name prefix, and state under GODL-India.',
  },
  '/docs': {
    title: 'API Docs — India MCA Company Master Lookup API',
    description: 'Complete endpoint reference, query limits, cursor pagination, and JSON envelopes for the India MCA Company Master API.',
  },
  '/playground': {
    title: 'Interactive Playground — India MCA Company Lookup API',
    description: 'Test live CIN lookups, company name prefix queries, and state-level company counts in your browser with copyable cURL examples.',
  },
  '/cin-decoder': {
    title: 'CIN Decoder & LLPIN Format Check — India MCA',
    description: 'Decode an Indian company CIN into listing status, industry code, state, year and registration number, or check an LLPIN format.',
  },
  '/guides': {
    title: 'Developer Guides — India MCA Company Master Lookup API',
    description: 'Guides for CIN validation, indexed company name prefix search, cursor pagination, and GODL-India attribution.',
  },
  '/status': {
    title: 'Service Status & Freshness — India MCA Company Lookup API',
    description: 'Live API health diagnostics, upstream dataset updated date, row counts, and GODL-India attribution details.',
  },
  '/about': {
    title: 'About & Contact — India MCA Company Master Lookup API',
    description: 'Why the India MCA Company Master Lookup API exists, how data.gov.in records are processed without personal data, and how to report issues.',
  },
  '/404': {
    title: 'Page Not Found — India MCA Company Master Lookup API',
    description: 'The requested page does not exist on the India MCA Company Master Lookup API portal. Browse API docs, guides, or status.',
  },
};

export function metaForPath(route) {
  if (PAGE_META[route]) return PAGE_META[route];
  if (route.startsWith('/guides/')) {
    const slug = route.slice('/guides/'.length);
    const guide = GUIDES.find((g) => g.id === slug);
    if (guide) {
      return {
        title: `${guide.title.slice(0, 40)} — India MCA API`,
        description: guide.summary,
        guide,
      };
    }
  }
  return PAGE_META['/404'];
}
