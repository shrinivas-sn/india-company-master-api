import React from 'react';

export default function DocsPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
          API Reference
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
          REST endpoints, parameters, and contract schemas.
        </p>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700 }}>Endpoints</h2>
        <div style={{}}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /v1/company/U27900GJ2025PTC166696"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /v1/search?name=EMSGLOB&limit=20"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /v1/companies?state=gujarat&limit=20"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /v1/stats/state"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /meta"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
            {"GET /health"}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Returns JSON payload with CORS headers enabled.
          </div>
        </div>
      </div>
    </div>
  );
}
