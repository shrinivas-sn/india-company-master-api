import React, { useState } from 'react';
import { useSiteOrigin } from '../lib/site';

export default function PlaygroundPage() {
  const origin = useSiteOrigin();
  const [mode, setMode] = useState('cin');
  const [cin, setCin] = useState('U27900GJ2025PTC166696');
  const [namePrefix, setNamePrefix] = useState('EMSGLOB');
  const [stateCode, setStateCode] = useState('gujarat');
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);

  const buildPath = () => {
    if (mode === 'cin') return `/v1/company/${encodeURIComponent(cin.trim().toUpperCase())}`;
    if (mode === 'search') return `/v1/search?name=${encodeURIComponent(namePrefix.trim())}&limit=20`;
    if (mode === 'state') return `/v1/companies?state=${encodeURIComponent(stateCode.trim().toLowerCase())}&limit=20`;
    return '/v1/stats/state';
  };

  const endpointPath = buildPath();

  const runRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(endpointPath);
      const data = await res.json();
      setResponse(data);
    } catch (err) {
      setResponse({ success: false, error: { code: 'NETWORK_ERROR', message: err.message } });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="card">
        <h1>Interactive API Playground</h1>
        <p className="hero-lead">
          Query live MCA company master endpoints directly from your browser.
        </p>

        <form className="lookup-form" onSubmit={runRequest}>
          <div className="field-group">
            <label htmlFor="mode-select">Endpoint</label>
            <select id="mode-select" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="cin">CIN Lookup (/v1/company/:cin)</option>
              <option value="search">Name Prefix (/v1/search?name=)</option>
              <option value="state">State List (/v1/companies?state=)</option>
              <option value="stats">State Stats (/v1/stats/state)</option>
            </select>
          </div>

          {mode === 'cin' ? (
            <div className="field-group">
              <label htmlFor="cin-input">CIN or LLPIN</label>
              <input id="cin-input" value={cin} onChange={(e) => setCin(e.target.value)} />
            </div>
          ) : null}

          {mode === 'search' ? (
            <div className="field-group">
              <label htmlFor="name-input">Company Name Prefix (min 3 chars)</label>
              <input id="name-input" value={namePrefix} onChange={(e) => setNamePrefix(e.target.value)} />
            </div>
          ) : null}

          {mode === 'state' ? (
            <div className="field-group">
              <label htmlFor="state-input">Lower-case State Code</label>
              <input id="state-input" value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            </div>
          ) : null}

          <div className="field-group">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Running...' : 'Send Request'}
            </button>
          </div>
        </form>

        <pre className="code-block" style={{ marginBottom: 14 }}>{`curl -s "${origin}${endpointPath}"`}</pre>
        <pre className="json-viewer">{JSON.stringify(response, null, 2)}</pre>
      </section>
    </div>
  );
}
