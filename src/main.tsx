import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Two-tier defense for Google Maps Platform Demo Key auth / quota errors
declare global {
  interface Window {
    gm_authFailure?: () => void;
    __CESIUM_BASE_URL_READY__?: boolean;
    CESIUM_BASE_URL?: string;
  }
}

window.CESIUM_BASE_URL = '/cesium/';

const emitQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const prevAuthFailure = window.gm_authFailure;
window.gm_authFailure = () => {
  emitQuotaExceeded();
  if (typeof prevAuthFailure === 'function') prevAuthFailure();
};

const origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  try {
    const joined = args.map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : '')).join(' ');
    if (
      /OverQuotaMapError|QuotaExceededError|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|RefererNotAllowedMapError|ApiTargetBlockedMapError/i.test(
        joined
      )
    ) {
      emitQuotaExceeded();
    }
  } catch {
    // ignore tap error
  }
  origConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);
