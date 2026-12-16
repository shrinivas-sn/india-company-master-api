import React from 'react';
import { Link } from 'react-router-dom';
import { ATTRIBUTION } from '../content/site';
import { useSiteOrigin } from '../lib/site';

export default function HomePage() {
  const origin = useSiteOrigin();

  return (
    <div className="page-stack">
      <section className="card">
        <h1>India Company Master Data (MCA) Lookup API</h1>
        <p className="hero-lead">
          Free, keyless JSON REST API for Ministry of Corporate Affairs (MCA) company master lookup by 21-character CIN, company name prefix, and state.
        </p>

        <div className="metric-grid">
          <div className="metric-card">
            <div className="metric-value">Keyless</div>
            <div className="metric-label">No auth · CORS *</div>
          </div>
          <div className="metric-card">
            <div className="metric-value">CIN + Name</div>
            <div className="metric-label">Indexed prefix &amp; PK lookup</div>
          </div>
          <div className="metric-card">
            <div className="metric-value">GODL-India</div>
            <div className="metric-label">Open government licence</div>
          </div>
        </div>

        <div className="hero-actions">
          <Link to="/playground" className="btn-primary">
            Open Playground
          </Link>
          <Link to="/docs" className="btn-secondary">
            Read API Docs
          </Link>
          <Link to="/guides" className="btn-secondary">
            Developer Guides
          </Link>
        </div>
      </section>

      <section className="card">
        <h2>Quick Example</h2>
        <pre className="code-block">{`curl -s "${origin}/v1/company/U27900GJ2025PTC166696"`}</pre>
        <p className="about-updated" style={{ marginTop: 12 }}>
          {ATTRIBUTION}. Director names, DINs, and email addresses are never stored or served.
        </p>
      </section>
    </div>
  );
}
