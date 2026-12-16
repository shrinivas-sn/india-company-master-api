import React, { useEffect, useState } from 'react';

export default function StatusPage() {
  const [health, setHealth] = useState(null);
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    fetch('/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch((err) => setHealth({ success: false, error: err.message }));

    fetch('/meta')
      .then((r) => r.json())
      .then(setMeta)
      .catch((err) => setMeta({ success: false, error: err.message }));
  }, []);

  return (
    <div className="page-stack">
      <section className="card">
        <h1>Service Status &amp; Dataset Freshness</h1>
        <p className="hero-lead">
          Live health diagnostics from /health and dataset provenance from /meta.
        </p>

        <h2>Health</h2>
        <pre className="json-viewer">{JSON.stringify(health, null, 2)}</pre>

        <h2>Dataset Metadata</h2>
        <pre className="json-viewer">{JSON.stringify(meta, null, 2)}</pre>
      </section>
    </div>
  );
}
