import React from 'react';
import { API_ENDPOINTS, RATE_LIMIT_GUIDE } from '../content/apiReference';
import { useSiteOrigin } from '../lib/site';

export default function DocsPage() {
  const origin = useSiteOrigin();

  return (
    <div className="page-stack">
      <section className="card">
        <h1>API Documentation</h1>
        <p className="hero-lead">
          Keyless, CORS-enabled REST endpoints returning standard JSON envelopes. Rate limit: 100 requests per 15 minutes per IP.
        </p>

        {API_ENDPOINTS.map((ep) => (
          <div key={ep.path} className="doc-endpoint">
            <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
              {`${ep.method} ${ep.path}`}
            </div>
            <p style={{ margin: '6px 0' }}>{ep.summary}</p>
            <p className="about-updated" style={{ margin: '0 0 8px' }}>
              {`Parameters: ${ep.query}`}
            </p>
            <pre className="code-block">{`curl -s "${origin}${ep.example}"`}</pre>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Rate limits and retries</h2>
        <ul>
          {RATE_LIMIT_GUIDE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
