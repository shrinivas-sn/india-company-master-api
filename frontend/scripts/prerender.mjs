import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GUIDES } from '../src/content/guidesData.js';
import { metaForPath } from '../src/content/pageMeta.js';
import { SITE_NAME } from '../src/content/site.js';
import { writeSeoAndGeoFiles } from './geo.mjs';
import { resolveSiteUrl } from './site-url.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(ROOT, 'frontend', 'dist');
const SSR_DIR = join(ROOT, 'frontend', 'dist-ssr');
const IDENTITY = JSON.parse(readFileSync(join(ROOT, 'frontend', 'src', 'content', 'identity.json'), 'utf8'));
const PERSON_REF = {
  '@type': 'Person',
  '@id': IDENTITY.person.id,
  name: IDENTITY.person.name,
  url: IDENTITY.person.url,
  sameAs: IDENTITY.person.sameAs,
};

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildJsonLd(siteUrl, route, meta) {
  if (meta.guide) {
    return {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: meta.guide.title,
      description: meta.guide.summary,
      datePublished: meta.guide.date,
      image: `${siteUrl}/og-image.png`,
      author: PERSON_REF,
      publisher: { '@type': 'Organization', name: SITE_NAME },
      url: `${siteUrl}${route}`,
    };
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'WebAPI',
    name: SITE_NAME,
    description: meta.description,
    url: `${siteUrl}${route}`,
    documentation: `${siteUrl}/docs`,
    creator: PERSON_REF,
    provider: PERSON_REF,
  };
}

function buildHeadTags(siteUrl, route, meta, isNotFound) {
  const canonicalUrl = `${siteUrl}${route === '/' ? '/' : route}`;
  const ogImage = `${siteUrl}/og-image.png`;
  const title = escapeHtml(meta.title);
  const desc = escapeHtml(meta.description);
  const robots = isNotFound ? 'noindex, follow' : 'index, follow';
  const jsonLd = JSON.stringify(buildJsonLd(siteUrl, route, meta)).replace(/</g, '\\u003c');
  const websiteLd =
    route === '/' && !isNotFound
      ? JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          '@id': `${siteUrl}/#website`,
          url: siteUrl,
          name: SITE_NAME,
          publisher: PERSON_REF,
        }).replace(/</g, '\\u003c')
      : null;

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${canonicalUrl}" />`,
    `<meta property="og:type" content="${meta.guide ? 'article' : 'website'}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${canonicalUrl}" />`,
    `<meta property="og:image" content="${ogImage}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${ogImage}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
    ...(websiteLd ? [`<script type="application/ld+json">${websiteLd}</script>`] : []),
  ].join('\n    ');
}

function injectPage(template, appHtml, headTags) {
  const stripped = template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/i, '')
    .replace('</head>', `    ${headTags}\n  </head>`);
  return stripped.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
}

async function main() {
  const siteUrl = resolveSiteUrl();
  const template = readFileSync(join(DIST, 'index.html'), 'utf8');
  const { render } = await import(pathToFileURL(join(SSR_DIR, 'entry-server.js')).href);

  const routes = ['/', '/docs', '/playground', '/cin-decoder', '/guides', '/status', '/about', ...GUIDES.map((g) => `/guides/${g.id}`)];

  for (const route of routes) {
    const meta = metaForPath(route);
    const appHtml = render(route, siteUrl);
    const html = injectPage(template, appHtml, buildHeadTags(siteUrl, route, meta, false));

    if (route === '/') {
      writeFileSync(join(DIST, 'index.html'), html, 'utf8');
    } else {
      const targetDir = join(DIST, route.slice(1));
      mkdirSync(targetDir, { recursive: true });
      writeFileSync(join(targetDir, 'index.html'), html, 'utf8');
    }
  }

  const notFoundMeta = metaForPath('/404');
  const notFoundHtml = injectPage(
    template,
    render('/404', siteUrl),
    buildHeadTags(siteUrl, '/404', notFoundMeta, true),
  );
  writeFileSync(join(DIST, '404.html'), notFoundHtml, 'utf8');

  writeSeoAndGeoFiles(DIST, siteUrl, routes);
  console.log(`Prerendered ${routes.length} routes + 404.html for ${siteUrl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
