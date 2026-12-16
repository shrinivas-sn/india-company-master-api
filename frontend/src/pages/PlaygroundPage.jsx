import React, { useState, useEffect } from 'react';

export default function PlaygroundPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rawResponse, setRawResponse] = useState(null);

  const fetchResults = async (query) => {
    setLoading(true);
    try {
      const endpoint = `/v1/search?name=${encodeURIComponent(query || '')}`;
      const res = await fetch(endpoint);
      const data = await res.json();
      setRawResponse(data);
      if (data && data.success && Array.isArray(data.data)) {
        setResults(data.data.slice(0, 50));
      } else {
        setResults([]);
      }
    } catch (err) {
      setResults([]);
      setRawResponse({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchResults(searchTerm);
    }, 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const copyCurl = () => {
    const curl = `curl -s "http://localhost:3000/v1/search?name=${encodeURIComponent(searchTerm)}"`;
    navigator.clipboard.writeText(curl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 6 }}>
            India Company Master Data (MCA) Lookup API Explorer
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Free, keyless REST API for Ministry of Corporate Affairs (MCA) company master lookup by CIN, name prefix, or state.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <div className="card" style={{ padding: '10px 16px', textAlign: 'center' }}>
            <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary)' }}>Keyless</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Access</div>
          </div>
          <div className="card" style={{ padding: '10px 16px', textAlign: 'center' }}>
            <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary)' }}>JSON</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Format</div>
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Search records by identifier or keyword..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ flex: '1 1 220px', minWidth: 0 }}
        />
        <button className="btn" onClick={copyCurl}>
          {copied ? '✓ Copied cURL' : 'Copy cURL'}
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{
          padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex',
          justifyContent: 'space-between', alignItems: 'center', background: '#121214',
        }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            Results ({results.length}) {loading && '• Loading...'}
          </span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Showing first 50 matches
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: 160 }}>Code</th>
              <th>Description</th>
              <th style={{ width: 120, textAlign: 'right' }}>Value</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i}>
                <td className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
                  {r.code || r.id || r.cin || '-'}
                </td>
                <td style={{ color: 'var(--text-main)' }}>
                  {r.description || r.name || r.details || '-'}
                </td>
                <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                  {r.value ?? r.status ?? r.category ?? r.type ?? '-'}
                </td>
              </tr>
            ))}
            {results.length === 0 && !loading && (
              <tr>
                <td colSpan={3} style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
                  No matching records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
          Raw API Response
        </h3>
        <pre className="mono" style={{
          background: '#09090b', padding: 14, borderRadius: 6, fontSize: 12,
          overflowX: 'auto', border: '1px solid var(--border)', maxHeight: 220,
        }}>
          {JSON.stringify(rawResponse, null, 2)}
        </pre>
      </div>
    </div>
  );
}
