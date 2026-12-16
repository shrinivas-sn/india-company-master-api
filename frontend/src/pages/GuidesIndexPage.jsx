import React from 'react';
import { Link } from 'react-router-dom';
import { GUIDES } from '../content/guidesData';

export default function GuidesIndexPage() {
  return (
    <div className="page-stack">
      <section className="card">
        <h1>Developer Guides</h1>
        <p className="hero-lead">
          Implementation patterns, validation rules, and governance notes for the India MCA Company Master API.
        </p>

        <div className="guide-list">
          {GUIDES.map((guide) => (
            <article key={guide.id} className="guide-card">
              <div className="guide-meta">
                <span>{guide.category}</span>
                <span>{guide.readTime}</span>
              </div>
              <h2 style={{ marginTop: 0 }}>
                <Link to={`/guides/${guide.id}`}>{guide.title}</Link>
              </h2>
              <p style={{ margin: 0 }}>{guide.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
