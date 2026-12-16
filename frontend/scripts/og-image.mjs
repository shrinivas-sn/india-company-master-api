import { execFileSync } from 'node:child_process';
import { existsSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(FRONTEND, 'public', 'og-image.png');
const TMP_HTML = join(FRONTEND, '.og-image-render.html');

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body {
        margin: 0;
        width: 1200px;
        height: 630px;
        background: #f8fafc;
        color: #0f172a;
        font-family: 'Public Sans', system-ui, sans-serif;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 56px 64px;
        box-sizing: border-box;
        border: 14px solid #1e40af;
      }
      .tag {
        display: inline-block;
        padding: 8px 16px;
        border-radius: 6px;
        background: #1e40af;
        color: #ffffff;
        font-family: ui-monospace, monospace;
        font-size: 22px;
        font-weight: 700;
      }
      h1 {
        font-size: 60px;
        line-height: 1.1;
        margin: 24px 0 16px;
      }
      p {
        font-size: 28px;
        color: #475569;
        margin: 0;
        max-width: 980px;
      }
      .footer {
        display: flex;
        justify-content: space-between;
        font-family: ui-monospace, monospace;
        font-size: 22px;
        color: #475569;
        border-top: 2px solid #cbd5e1;
        padding-top: 20px;
      }
    </style>
  </head>
  <body>
    <div>
      <span class="tag">KEYLESS REST API · CORS *</span>
      <h1>India MCA Company API</h1>
      <p>Company lookup by CIN, name prefix &amp; state (GODL-India)</p>
    </div>
    <div class="footer">
      <span>GET /v1/company/{cin} · /search · /companies · /stats/state</span>
      <span>india-company-master-api.vercel.app</span>
    </div>
  </body>
</html>`;

if (existsSync(OUT) && !BROWSER_CANDIDATES.find((p) => existsSync(p))) {
  console.log(`Using committed ${OUT} (${statSync(OUT).size} bytes)`);
  process.exit(0);
}

const browser = BROWSER_CANDIDATES.find((p) => existsSync(p));
if (!browser) {
  throw new Error('No headless browser executable found. Set CHROME_PATH.');
}

writeFileSync(TMP_HTML, html, 'utf8');
try {
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--window-size=1200,630',
      `--screenshot=${OUT}`,
      `file://${TMP_HTML.replace(/\\/g, '/')}`,
    ],
    { stdio: 'pipe' },
  );
  console.log(`Saved ${OUT} (${statSync(OUT).size} bytes)`);
} finally {
  if (existsSync(TMP_HTML)) unlinkSync(TMP_HTML);
}
