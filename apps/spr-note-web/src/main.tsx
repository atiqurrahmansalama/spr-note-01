// Polyfill crypto.randomUUID for non-secure contexts (HTTP) and older browsers
if (typeof window !== 'undefined') {
  if (!window.crypto) {
    (window as any).crypto = {};
  }
  if (!window.crypto.randomUUID) {
    window.crypto.randomUUID = function () {
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      }) as `${string}-${string}-${string}-${string}-${string}`;
    };
  }

  // Register ServiceWorker for native OS push & device notifications
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          console.debug('[SW] Registered successfully:', reg.scope);
        })
        .catch((err) => {
          console.debug('[SW] Registration notice:', err);
        });
    });
  }

  // Lightweight global scroll activity flag so thin scrollbars appear only while scrolling
  const scrollTimers = new WeakMap<Element, number>();
  window.addEventListener(
    'scroll',
    (event: Event) => {
      const target = event.target;
      const el =
        target === document || target === window
          ? document.documentElement
          : target instanceof Element
          ? target
          : null;
      if (!el) return;
      el.setAttribute('data-scrolling', 'true');
      const prevTimer = scrollTimers.get(el);
      if (prevTimer) window.clearTimeout(prevTimer);
      scrollTimers.set(
        el,
        window.setTimeout(() => {
          el.removeAttribute('data-scrolling');
        }, 750)
      );
    },
    { capture: true, passive: true }
  );
}

import React from 'react'
import ReactDOM from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import App from './App'
import './index.css'
import { ToastProvider } from './context/ToastContext'
import { FontProvider } from './context/FontContext'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider } from './context/AuthContext'
import { TenantProvider } from './context/TenantContext'
import { FeatureControlProvider } from './context/FeatureControlContext'
import { RightSidebarProvider } from './context/RightSidebarContext'
import { AcademicSessionProvider } from './context/AcademicSessionContext'
import { I18nProvider } from './i18n'
import ErrorBoundary from './components/ui/ErrorBoundary'

const googleClientId = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find root element');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <GoogleOAuthProvider clientId={googleClientId}>
        <I18nProvider>
          <AuthProvider>
            <TenantProvider>
              <FeatureControlProvider>
                <AcademicSessionProvider>
                  <ToastProvider>
                  <ThemeProvider>
                    <FontProvider>
                      <RightSidebarProvider>
                        <App />
                      </RightSidebarProvider>
                    </FontProvider>
                  </ThemeProvider>
                  </ToastProvider>
                </AcademicSessionProvider>
              </FeatureControlProvider>
            </TenantProvider>
          </AuthProvider>
        </I18nProvider>
      </GoogleOAuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
