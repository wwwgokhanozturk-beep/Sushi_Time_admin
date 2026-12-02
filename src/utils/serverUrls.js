// Where the admin panel finds the API and its Socket.io server.
//
// VITE_API_URL / VITE_SOCKET_URL win when set (they were removed from Vercel on
// 2026-12-02: write-only secrets pointing at Railway). When they aren't, a local dev server keeps talking to the backend on :5000 and
// anything else goes to our own server — the backend moved off Railway on
// 2026-12-02, and an unset variable must never send the panel to localhost.
const PRODUCTION_ORIGIN = 'https://api.sushitimetr.com';

const isLocalHost = () => {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
};

const defaultOrigin = () => (isLocalHost() ? 'http://localhost:5000' : PRODUCTION_ORIGIN);

export const API_URL = import.meta.env.VITE_API_URL || `${defaultOrigin()}/api`;
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || defaultOrigin();
