import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SITE_URL } from '../src/content/site.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function resolveSiteUrl() {
  if (process.env.SITE_URL) {
    return process.env.SITE_URL.replace(/\/+$/, '');
  }
  try {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'api.json'), 'utf8'));
    if (manifest?.deploy?.portal_url) {
      return String(manifest.deploy.portal_url).replace(/\/+$/, '');
    }
  } catch {
    // Fallback pre-deploy.
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/+$/, '');
  }
  return DEFAULT_SITE_URL;
}
