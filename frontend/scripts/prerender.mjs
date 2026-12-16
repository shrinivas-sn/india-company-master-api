import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer, loadEnv } from 'vite';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectDir, 'dist');
const fileEnv = loadEnv('production', projectDir, '');
const productionHost = process.env.SITE_URL || fileEnv.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && ('https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL)) || 'https://india-company-master.vercel.app';
const siteUrl = new URL(productionHost);

const escapeXml = (value) => String(value || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const template = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
const vite = await createServer({ root: projectDir, server: { middlewareMode: true }, appType: 'custom', mode: 'production' });

try {
  const { AppContent } = await vite.ssrLoadModule('/src/App.jsx');
  const { GUIDES } = await vite.ssrLoadModule('/src/content/guidesData.js');

  const mainPages = [
    {
      route: '/',
      file: path.join(distDir, 'index.html'),
      title: 'India Company Master Data (MCA) Lookup API — Interactive API Playground',
      description: 'Free, keyless REST API for Ministry of Corporate Affairs (MCA) company master lookup by CIN, name prefix, or state.'
    },
    {
      route: '/chapters',
      file: path.join(distDir, 'chapters', 'index.html'),
      title: 'Directory & Explorer — India Company Master Data (MCA) Lookup API',
      description: 'Explore schemas, categories, and live reference entries in India Company Master Data (MCA) Lookup API.'
    },
    {
      route: '/docs',
      file: path.join(distDir, 'docs', 'index.html'),
      title: 'API Documentation & Endpoints — India Company Master Data (MCA) Lookup API',
      description: 'Complete developer reference for keyless REST endpoints, query parameters, and JSON schemas.'
    },
    {
      route: '/guides',
      file: path.join(distDir, 'guides', 'index.html'),
      title: 'Technical Guides & Reference — India Company Master Data (MCA) Lookup API',
      description: 'Practical implementation tutorials, integration patterns, and best practices for India Company Master Data (MCA) Lookup API.'
    },
    {
      route: '/status',
      file: path.join(distDir, 'status', 'index.html'),
      title: 'Service Status & Health — India Company Master Data (MCA) Lookup API',
      description: 'Live uptime, operational status, and health diagnostics for India Company Master Data (MCA) Lookup API.'
    }
  ];

  const guidePages = GUIDES.map((g) => ({
    route: '/guides/' + g.id,
    file: path.join(distDir, 'guides', g.id, 'index.html'),
    title: g.title + ' — India Company Master Data (MCA) Lookup API',
    description: g.summary
  }));

  const allPages = [...mainPages, ...guidePages];

  for (const page of allPages) {
    const body = renderToString(React.createElement(MemoryRouter, { initialEntries: [page.route] }, React.createElement(AppContent)));
    const canonical = new URL(page.route, siteUrl).href;
    const html = template
      .replace('<div id="root"></div>', '<div id="root">' + body + '</div>')
      .replace(/<title>[^<]*<\/title>/, '<title>' + escapeXml(page.title) + '</title>')
      .replace(/<meta name="description" content="[^"]*"\s*\/>/, '<meta name="description" content="' + escapeXml(page.description) + '" />')
      .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, '<link rel="canonical" href="' + escapeXml(canonical) + '" />')
      .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, '<meta property="og:url" content="' + escapeXml(canonical) + '" />');

    await fs.mkdir(path.dirname(page.file), { recursive: true });
    await fs.writeFile(page.file, html);
  }

  // Generate sitemap.xml with all canonical pages
  const today = new Date().toISOString().split('T')[0];
  const sitemapEntries = allPages.map((page) => {
    const loc = new URL(page.route, siteUrl).href;
    const priority = page.route === '/' ? '1.0' : page.route.startsWith('/guides/') ? '0.8' : '0.9';
    return '  <url>\n    <loc>' + escapeXml(loc) + '</loc>\n    <lastmod>' + today + '</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>' + priority + '</priority>\n  </url>';
  }).join('\n');

  await fs.writeFile(
    path.join(distDir, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + sitemapEntries + '\n</urlset>\n'
  );

  // Generate robots.txt
  await fs.writeFile(
    path.join(distDir, 'robots.txt'),
    'User-agent: *\nAllow: /\n\nSitemap: ' + siteUrl.href + 'sitemap.xml\n'
  );

  console.log('[prerender] Rendered ' + allPages.length + ' routes into static HTML and generated sitemap.xml.');
} finally {
  await vite.close();
}
