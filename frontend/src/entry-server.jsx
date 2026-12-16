import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import AppContent from './App';
import { OriginProvider } from './lib/site';

export function render(url, origin) {
  return renderToString(
    <React.StrictMode>
      <OriginProvider value={origin}>
        <StaticRouter location={url}>
          <AppContent />
        </StaticRouter>
      </OriginProvider>
    </React.StrictMode>,
  );
}
