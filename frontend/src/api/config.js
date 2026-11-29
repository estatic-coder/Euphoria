const resolveApiBase = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  if (typeof window !== 'undefined') {
    if (window.euphoriaDesktop?.apiBase) {
      return window.euphoriaDesktop.apiBase;
    }
    // When served directly from the Express backend (e.g. inside Electron or production),
    // use same-origin /api regardless of port.
    if (window.location.protocol.startsWith('http') && window.location.port !== '5173') {
      return `${window.location.origin}/api`;
    }
  }
  return 'http://localhost:5001/api';
};

export const API_BASE = resolveApiBase();
