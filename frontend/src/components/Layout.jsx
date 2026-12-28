import Credit from './Credit';
import RelatedApis from './RelatedApis';
import React from 'react';
import { NavLink } from 'react-router-dom';
import identity from '../content/identity.json';
import { ATTRIBUTION, NAV_LINKS, SITE_NAME, SITE_TAGLINE } from '../content/site';

export default function Layout({ children }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <NavLink to="/" className="brand-link">
            <span className="brand-mark" aria-hidden="true">
              MCA
            </span>
            <span className="brand-text">
              <strong>{SITE_NAME}</strong>
              <small>{SITE_TAGLINE}</small>
            </span>
          </NavLink>

          <nav className="primary-nav" aria-label="Main navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main-content" className="container main-content">
        {children}
      </main>

      <Credit />
      <RelatedApis />
      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-meta">
            <p className="footer-builder">
              Built and maintained by <a href={identity.person.url}>{identity.person.name}</a>
            </p>
            <p>{ATTRIBUTION}</p>
          </div>
          <nav className="footer-nav" aria-label="Footer navigation">
            <NavLink to="/about">About &amp; contact</NavLink>
            <a href={identity.project.repo} target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
