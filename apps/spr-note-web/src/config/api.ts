/**
 * Centralized API Base URL Configuration.
 * 
 * Supports dynamic configuration via import.meta.env.VITE_API_BASE_URL.
 * When running in local development with Vite dev server proxy or same-origin deployment,
 * defaults to empty string so requests are cleanly routed through the relative path.
 */

const isLoopbackUrl = (url: string): boolean =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url.trim());

export const getApiBaseUrl = (): string => {
  const viteEnv =
    typeof import.meta !== 'undefined' && (import.meta as any).env
      ? (import.meta as any).env
      : null;

  const envUrl = viteEnv
    ? viteEnv.VITE_API_BASE_URL
    : typeof process !== 'undefined' && (process as any).env
    ? (process as any).env.VITE_API_BASE_URL
    : '';

  // In Vite dev mode, route relative requests through Vite's built-in proxy ('')
  // whenever VITE_API_BASE_URL is unset or points to loopback (127.0.0.1/localhost).
  // This lets both PC (localhost:5174) and Phone (LAN / Tailscale IP:5174) reach the backend without CORS issues.
  if (viteEnv?.DEV && (!envUrl || (typeof envUrl === 'string' && isLoopbackUrl(envUrl)))) {
    return '';
  }

  // Fallback check for local loopback access outside Vite DEV flag
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return '';
    }
  }

  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '') {
    // Avoid dummy placeholder URLs
    if (!envUrl.includes('your-production-domain.com')) {
      return envUrl.trim().replace(/\/+$/, '');
    }
  }

  return '';
};

export const API_BASE_URL: string = getApiBaseUrl();

export default API_BASE_URL;
