import React, { useState, useEffect } from 'react';

export default function ChaptersPage() {
  const [chapters, setChapters] = useState([]);
  const [selectedChapter, setSelectedChapter] = useState(null);
  const [chapterItems, setChapterItems] = useState([]);

  useEffect(() => {
    fetch('/v1/categories')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.success && Array.isArray(data.data)) {
          setChapters(data.data);
        }
      })
      .catch(() => {});
  }, []);

  const loadChapter = async (key) => {
    setSelectedChapter(key);
    try {
      const res = await fetch(`/v1/categories/${encodeURIComponent(key)}`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.data)) {
        setChapterItems(data.data);
      }
    } catch {
      setChapterItems([]);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
          India Company Master Data (MCA) Lookup API Directory
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
          Browse structured categories and reference records.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
        {chapters.map((ch) => {
          const key = ch.chapter || ch.code || ch.id || ch.name;
          return (
            <div
              key={key}
              onClick={() => loadChapter(key)}
              className="card"
              style={{
                padding: '12px 14px', cursor: 'pointer',
                borderColor: selectedChapter === key ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <div className="mono" style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 13 }}>
                {ch.name || key}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {ch.description || 'Category entry'}
              </div>
            </div>
          );
        })}
      </div>

      {selectedChapter && (
        <div className="card" style={{ marginTop: 12 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
            {selectedChapter} Records ({chapterItems.length})
          </h2>
          <table>
            <thead>
              <tr>
                <th style={{ width: 160 }}>Identifier</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {chapterItems.map((item, i) => (
                <tr key={i}>
                  <td className="mono" style={{ fontWeight: 600, color: 'var(--primary)' }}>
                    {item.code || item.id || item.cin || '-'}
                  </td>
                  <td>{item.description || item.name || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
