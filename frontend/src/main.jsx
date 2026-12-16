import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import AppContent from './App';
import { DEFAULT_SITE_URL } from './content/site';
import { OriginProvider } from './lib/site';
import './styles.css';

function initialOrigin() {
  try {
    const href = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
    if (href) return new URL(href).origin;
  } catch {
    // Fallback to default site URL.
  }
  return DEFAULT_SITE_URL;
}

const rootEl = document.getElementById('root');
const tree = (
  <React.StrictMode>
    <OriginProvider value={initialOrigin()}>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </OriginProvider>
  </React.StrictMode>
);

if (rootEl.hasChildNodes()) {
  hydrateRoot(rootEl, tree);
} else {
  createRoot(rootEl).render(tree);
}
