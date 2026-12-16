import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { GUIDES } from '../content/guidesData';

export default function GuidesPage() {
  const { id } = useParams();
  const matchedGuide = id ? GUIDES.find((g) => g.id === id) : null;
  const [selectedGuideState, setSelectedGuideState] = useState(GUIDES[0]);
  const selectedGuide = matchedGuide || selectedGuideState;
  const [filterQuery, setFilterQuery] = useState('');

  const filteredGuides = GUIDES.filter((g) =>
    g.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
    g.summary.toLowerCase().includes(filterQuery.toLowerCase()) ||
    g.keywords.some((k) => k.toLowerCase().includes(filterQuery.toLowerCase()))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div className="badge" style={{ marginBottom: 8, fontSize: 10 }}>Technical Guides & SEO Reference</div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 6 }}>
            Developer Guides & Knowledge Base
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Practical implementation tutorials, schema specifications, and architectural documentation for India Company Master Data (MCA) Lookup API.
          </p>
        </div>
      </section>

      <div className="guides-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <input
            type="text"
            placeholder="Filter guides by keyword..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            style={{ width: '100%' }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredGuides.map((guide) => {
              const isSelected = selectedGuide?.id === guide.id;
              return (
                <Link
                  key={guide.id}
                  to={'/guides/' + guide.id}
                  onClick={() => setSelectedGuideState(guide)}
                  className="card"
                  style={{
                    display: 'block',
                    textDecoration: 'none',
                    cursor: 'pointer',
                    padding: '14px 16px',
                    borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                    background: isSelected ? '#27272a' : 'var(--bg-card)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <span>{guide.category}</span>
                    <span>{guide.readTime}</span>
                  </div>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: isSelected ? 'var(--primary)' : 'var(--text-main)', lineHeight: 1.4 }}>
                    {guide.title}
                  </h3>
                </Link>
              );
            })}
          </div>
        </div>

        {selectedGuide && (
          <article className="card" style={{ padding: '24px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <span className="badge">{selectedGuide.category}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>• {selectedGuide.readTime}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>• Published {selectedGuide.date}</span>
            </div>

            <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 12, color: 'var(--text-main)' }}>
              {selectedGuide.title}
            </h2>

            <p style={{ fontSize: 14, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 24, borderLeft: '3px solid var(--primary)', paddingLeft: 14 }}>
              {selectedGuide.summary}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {selectedGuide.sections.map((sec, idx) => (
                <div key={idx}>
                  <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-main)', marginBottom: 8 }}>
                    {sec.heading}
                  </h3>
                  {sec.content && (
                    <div style={{ fontSize: 13, color: 'var(--text-main)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                      {sec.content}
                    </div>
                  )}
                  {sec.code && (
                    <pre className="mono" style={{
                      background: '#09090b', padding: 14, borderRadius: 6, fontSize: 12,
                      overflowX: 'auto', border: '1px solid var(--border)', marginTop: 8,
                    }}>
                      {sec.code}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
