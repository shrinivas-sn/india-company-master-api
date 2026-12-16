import React from 'react';
import identity from '../content/identity.json';

export default function Footer() {
  const { person, project } = identity;
  const source = [project.sourceName, project.sourceLicense].filter(Boolean).join(' · ');
  return (
    <footer style={{ borderTop: '1px solid var(--border)', padding: '12px 20px', background: 'var(--bg-canvas)' }}>
      <div style={{
        maxWidth: 1120, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: '4px 32px',
        alignItems: 'baseline', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-muted)',
      }}>
        <div>
          <p style={{ margin: 0 }}>Built and maintained by <a href={person.url}>{person.name}</a></p>
          {source ? <p style={{ margin: '4px 0 0' }}>Source: {source}</p> : null}
        </div>
        {project.repo ? <a href={project.repo}>Source on GitHub</a> : null}
      </div>
    </footer>
  );
}
