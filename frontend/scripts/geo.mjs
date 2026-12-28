import { withMoreApis } from './more-apis.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_ENDPOINTS, RATE_LIMIT_GUIDE } from '../src/content/apiReference.js';
import { ATTRIBUTION, SITE_NAME } from '../src/content/site.js';

const CONTENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'content');
const IDENTITY = JSON.parse(readFileSync(join(CONTENT_DIR, 'identity.json'), 'utf8'));
const MANIFEST = JSON.parse(readFileSync(join(CONTENT_DIR, '..', '..', '..', 'api.json'), 'utf8'));

export function buildLlmsTxt(...args) {
  return withMoreApis(baseLlmsTxt(...args));
}

function baseLlmsTxt(siteUrl) {
  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> Keyless JSON REST API for Ministry of Corporate Affairs (MCA) company master lookup by CIN, name prefix, and state.`,
    '',
    `Base URL: ${siteUrl}`,
    `Attribution: ${ATTRIBUTION}`,
    '',
    '## Endpoints',
    ...API_ENDPOINTS.map((ep) => `- \`${ep.method} ${ep.path}\` — ${ep.summary}`),
    '',
    '## Rate limits and retries',
    ...RATE_LIMIT_GUIDE.map((line) => `- ${line}`),
    '',
    '## Example requests',
    ...MANIFEST.routes.filter((r) => r.kind === 'api').map((r) => `- ${siteUrl}${r.path}`),
    '',
    '## Machine-Readable Specs',
    `- OpenAPI 3.1: ${siteUrl}/openapi.json`,
    `- Full Agent Reference: ${siteUrl}/llms-full.txt`,
    `- Sitemap: ${siteUrl}/sitemap.xml`,
    '',
    '## About',
    `- About and contact: ${siteUrl}/about`,
    `- Maintainer: ${IDENTITY.person.name} (${IDENTITY.person.url})`,
    `- Source code: ${IDENTITY.project.repo}`,
    '',
  ];
  return lines.join('\n');
}

export function buildLlmsFullTxt(siteUrl) {
  const sections = API_ENDPOINTS.map(
    (ep) =>
      `### ${ep.method} ${ep.path}\n${ep.summary}\nParameters: ${ep.query}\n\n\`\`\`bash\ncurl -s "${siteUrl}${ep.example}"\n\`\`\``,
  );
  return [buildLlmsTxt(siteUrl), '## Detailed Reference', ...sections, ''].join('\n\n');
}

export function buildOpenApiSpec(siteUrl) {
  const paths = {};
  for (const ep of API_ENDPOINTS) {
    const openapiPath = ep.path.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
    const isV1 = openapiPath.startsWith('/v1');
    const hasParams = Boolean(ep.parameters?.length);
    const hasCin = openapiPath.includes('{cin}');
    paths[openapiPath] = {
      get: {
        summary: ep.summary,
        ...(hasParams ? { parameters: ep.parameters } : {}),
        responses: {
          200: {
            description: 'Successful JSON envelope `{ success: true, data, meta }`',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    data: { type: ['array', 'object'] },
                    meta: { type: 'object' },
                  },
                },
              },
            },
          },
          ...(hasParams ? { 400: { description: 'Validation error' } } : {}),
          ...(hasCin ? { 404: { description: 'Company not found' } } : {}),
          ...(isV1 ? { 429: { description: 'Rate limit exceeded (100 requests / 15 min / IP); see Retry-After' } } : {}),
        },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: SITE_NAME,
      version: '1.0.0',
      description: 'Keyless REST API for MCA company master lookup by CIN, name prefix, and state under GODL-India.',
      contact: {
        name: IDENTITY.person.name,
        url: `${siteUrl}/about#contact`,
        email: IDENTITY.contact.primaryEmail,
      },
    },
    servers: [{ url: siteUrl }],
    paths,
  };
}

export function buildSitemapXml(siteUrl, routes) {
  const urls = routes
    .map(
      (r) =>
        `  <url>\n    <loc>${siteUrl}${r === '/' ? '/' : r}</loc>\n    <lastmod>2026-12-16</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${r === '/' ? '1.0' : '0.8'}</priority>\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function writeSeoAndGeoFiles(distDir, siteUrl, routes) {
  writeFileSync(join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`, 'utf8');
  writeFileSync(join(distDir, 'sitemap.xml'), buildSitemapXml(siteUrl, routes), 'utf8');
  writeFileSync(join(distDir, 'llms.txt'), buildLlmsTxt(siteUrl), 'utf8');
  writeFileSync(join(distDir, 'llms-full.txt'), buildLlmsFullTxt(siteUrl), 'utf8');
  writeFileSync(join(distDir, 'openapi.json'), `${JSON.stringify(buildOpenApiSpec(siteUrl), null, 2)}\n`, 'utf8');
}
