import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { GUIDES } from '../content/guidesData';
import NotFoundPage from './NotFoundPage';

export default function GuideDetailPage() {
  const { slug } = useParams();
  const guide = GUIDES.find((g) => g.id === slug);

  if (!guide) {
    return <NotFoundPage />;
  }

  return (
    <div className="page-stack">
      <article className="card">
        <p className="about-updated">
          <Link to="/guides">Guides</Link> / {guide.category} · {guide.readTime} · Updated {guide.date}
        </p>
        <h1>{guide.title}</h1>
        <p className="hero-lead">{guide.summary}</p>

        {guide.sections.map((sec) => (
          <section key={sec.heading} style={{ marginTop: 18 }}>
            <h2>{sec.heading}</h2>
            {sec.content ? <p>{sec.content}</p> : null}
            {sec.code ? <pre className="code-block">{sec.code}</pre> : null}
          </section>
        ))}
      </article>
    </div>
  );
}
