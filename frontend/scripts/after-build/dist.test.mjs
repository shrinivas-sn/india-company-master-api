import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(FRONTEND, 'dist');

test('built dist contains prerendered routes, 404, GEO files, and OpenAPI spec', () => {
  for (const rel of [
    'index.html',
    '404.html',
    'docs/index.html',
    'playground/index.html',
    'guides/index.html',
    'cin-decoder/index.html',
    'status/index.html',
    'about/index.html',
    'robots.txt',
    'sitemap.xml',
    'llms.txt',
    'llms-full.txt',
    'openapi.json',
    'og-image.png',
  ]) {
    assert.ok(existsSync(join(DIST, rel)), `Missing dist/${rel}`);
  }

  const openapi = JSON.parse(readFileSync(join(DIST, 'openapi.json'), 'utf8'));
  assert.ok(openapi.paths['/v1/company/{cin}']);
  assert.ok(openapi.paths['/v1/search']);
  assert.ok(openapi.paths['/v1/companies']);
  assert.ok(openapi.paths['/v1/stats/state']);

  const homeHtml = readFileSync(join(DIST, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('U27900GJ2025PTC166696'), 'Prerendered home HTML must include sample CIN');
});
