import React, { useState } from 'react';
import about from '../content/about.json';
import identity from '../content/identity.json';
import { ATTRIBUTION } from '../content/site';

export default function AboutPage() {
  const { person, contact, project, portfolio = [] } = identity;
  const [selectedId, setSelectedId] = useState(contact.categories[0]?.id || 'bug');
  const selected = contact.categories.find((c) => c.id === selectedId) || contact.categories[0];

  const subject = encodeURIComponent(`[${project.slug}] ${selected.label}`);
  const body = encodeURIComponent(selected.fields.map((f) => `${f}:\n\n`).join(''));
  const mailHref = `mailto:${contact.primaryEmail}?subject=${subject}&body=${body}`;

  return (
    <div className="page-stack">
      <article className="card">
        <h1>{`About ${project.name}`}</h1>
        <p className="hero-lead">{about.summary}</p>
        <p className="about-updated">{`Last updated: ${about.updated}`}</p>

        <h2>Why this API exists</h2>
        <p>{about.problem}</p>
        <p>{about.whyBuilt}</p>

        <h2>Who it is for</h2>
        <ul className="about-list">
          {about.audiences.map((aud) => (
            <li key={aud}>{aud}</li>
          ))}
        </ul>

        <h2>How the data is made</h2>
        <p>{about.howMade}</p>
        <dl className="about-dl">
          <dt>Primary Source</dt>
          <dd>
            {project.sourceUrl ? (
              <a href={project.sourceUrl} target="_blank" rel="noopener noreferrer">
                {project.sourceName}
              </a>
            ) : (
              project.sourceName
            )}
            {project.sourceLicense ? ` — ${project.sourceLicense}` : ''}
          </dd>
          <dt>Attribution</dt>
          <dd>{ATTRIBUTION}</dd>
        </dl>

        {Array.isArray(project.notProvided) && project.notProvided.length > 0 ? (
          <>
            <h2>What it does not cover</h2>
            <ul className="about-list">
              {project.notProvided.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        ) : null}

        <h2>Who built it</h2>
        <p>
          Built and maintained by{' '}
          <a href={person.url} target="_blank" rel="noopener noreferrer">
            {person.name}
          </a>
          {project.repo ? (
            <>
              {'. The source code is public on '}
              <a href={project.repo} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
              .
            </>
          ) : (
            '.'
          )}
        </p>

        <h2 id="contact">Contact and feedback</h2>
        <p>Choose a topic to pre-fill an email with the details needed to inspect or fix the issue.</p>

        <div className="contact-topics" role="group" aria-label="Contact topics">
          {contact.categories.map((cat) => {
            const active = selected.id === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`contact-topic-btn${active ? ' active' : ''}`}
                aria-pressed={active}
                onClick={() => setSelectedId(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="contact-box">
          <p className="contact-when">{selected.when}</p>
          <p className="contact-fields">{`Include: ${selected.fields.join(' · ')}`}</p>
          <div className="contact-actions">
            <a className="btn-primary" href={mailHref}>
              {`Email ${contact.primaryEmail}`}
            </a>
            {project.repo ? (
              <a className="btn-secondary" href={`${project.repo}/issues`} target="_blank" rel="noopener noreferrer">
                Open a GitHub issue
              </a>
            ) : null}
          </div>
          <p className="contact-fallback">
            Backup email: <a href={`mailto:${contact.secondaryEmail}`}>{contact.secondaryEmail}</a>
          </p>
        </div>

        {portfolio.length > 0 ? (
          <section id="more-apis" aria-labelledby="more-apis-title">
            <h2 id="more-apis-title">{`More free India data APIs by ${person.name}`}</h2>
            <ul className="about-list">
              {portfolio.map((p) => (
                <li key={p.portal}>
                  <a href={p.portal}>{p.name}</a>
                  {` — ${p.oneLiner}${p.category ? ` (${p.category})` : ''}`}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    </div>
  );
}
