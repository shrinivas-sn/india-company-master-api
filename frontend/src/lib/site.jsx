import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SITE_URL } from '../content/site';

const OriginContext = createContext(DEFAULT_SITE_URL);

export function OriginProvider({ value, children }) {
  return <OriginContext.Provider value={value}>{children}</OriginContext.Provider>;
}

export function useSiteOrigin() {
  const ctx = useContext(OriginContext) || DEFAULT_SITE_URL;
  const [origin, setOrigin] = useState(ctx);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  return origin;
}
