import React from 'react';
import { NavLink } from 'react-router-dom';

export default function Navbar({ isOnline }) {
  const navLinks = [
    { name: 'Playground', to: '/' },
    { name: 'Chapters', to: '/chapters' },
    { name: 'Documentation', to: '/docs' },
    { name: 'Guides', to: '/guides' },
    { name: 'Health', to: '/status' },
  ];

  return (
    <header style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-canvas)' }}>
      <div style={{
        maxWidth: 1120, margin: '0 auto', padding: '14px 20px',
        display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <NavLink to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-main)' }}>
              ⚡ india-company-master
            </span>
          </NavLink>
          <span className="badge" style={{ fontSize: 10 }}>
            terminal-dev
          </span>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12,
            color: isOnline ? 'var(--primary)' : '#ef4444',
          }}>
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              background: isOnline ? 'var(--primary)' : '#ef4444',
            }} />
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <nav style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {navLinks.map((item) => (
            <NavLink
              key={item.name}
              to={item.to}
              end={item.to === '/'}
              className="btn"
              style={({ isActive }) => ({
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                borderColor: isActive ? 'var(--primary)' : 'var(--border)',
                background: isActive ? '#27272a' : 'transparent',
                color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                fontWeight: isActive ? 600 : 500,
              })}
            >
              {item.name}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
