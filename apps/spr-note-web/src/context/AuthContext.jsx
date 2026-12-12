import { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import apiClient from '../api/axios';
import { auth as authStore, multiAccount } from '../utils/localStore';
import { hasInstitutionalWorkspaceAccess } from '../utils/roleUtils';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authStore.getUserProfile());
  const [accessToken, setAccessToken] = useState(() => authStore.getAccessToken());
  const [isLoading, setIsLoading] = useState(true);
  const isProcessingCode = useRef(false);

  const isAuthenticated = Boolean(accessToken && user);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const googleCode = urlParams.get('code');

    const hash = window.location.hash;
    const hashParams = hash ? new URLSearchParams(hash.replace('#', '?')) : null;
    const googleAccess = hashParams?.get('access_token');
    const googleId = hashParams?.get('id_token');
    const googleError = urlParams.get('error') || hashParams?.get('error');

    // 0. Handle Google error response (e.g. user cancelled prompt)
    if (googleError) {
      const errorDesc = urlParams.get('error_description') || hashParams?.get('error_description') || 'Google authentication was cancelled or encountered an error.';
      try {
        sessionStorage.setItem('spr_auth_error', errorDesc);
      } catch {}
      window.history.replaceState({}, document.title, window.location.pathname);
      const returnUrl = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('spr_auth_return_url') : null;
      if (returnUrl) {
        window.location.href = returnUrl;
      } else if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
      return;
    }

    // 1. IF RETURNING FROM GOOGLE VIA DIRECT SAME-WINDOW REDIRECT:
    if ((googleCode || googleAccess || googleId) && !isProcessingCode.current) {
      const returnUrl = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('spr_auth_return_url') : null;
      const isPublicOnboardingReturn = Boolean(
        returnUrl && (returnUrl.includes('/staff-onboard') || returnUrl.includes('/staff-apply'))
      );

      // Direct app entry via Google is disabled; route general Google callbacks directly to the landing page
      if (!isPublicOnboardingReturn) {
        window.history.replaceState({}, document.title, window.location.pathname);
        if (!window.location.pathname.startsWith('/landing')) {
          window.location.href = '/landing';
        }
        return;
      }

      const codeKey = googleCode || googleAccess || googleId;
      const alreadyHandled = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(`spr_code_handled_${codeKey}`);
      if (alreadyHandled) {
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      isProcessingCode.current = true;
      try {
        sessionStorage.setItem(`spr_code_handled_${codeKey}`, 'true');
      } catch {}

      setIsLoading(true);
      // Clean query params immediately to prevent double execution on StrictMode remounts
      window.history.replaceState({}, document.title, window.location.pathname);

      const payload = googleCode
        ? { code: googleCode, redirect_uri: window.location.origin, portal_context: 'staff_onboarding' }
        : { access_token: googleAccess, id_token: googleId, portal_context: 'staff_onboarding' };

      apiClient.post('/api/v1/auth/google/', payload)
        .then(res => {
          saveTokens(res.data);
          try {
            sessionStorage.removeItem('spr_auth_error');
            sessionStorage.removeItem('spr_auth_return_url');
          } catch {}
          window.location.href = returnUrl;
        })
        .catch(err => {
          console.error('[AuthProvider] Direct Google Exchange Error:', err?.response?.data || err?.message);
          const errorMsg = err?.response?.data?.detail || err?.response?.data?.error || 'Google authentication failed. Please try again.';
          try {
            sessionStorage.setItem('spr_auth_error', errorMsg);
          } catch {}
          if (returnUrl) {
            window.location.href = returnUrl;
          } else {
            window.location.href = '/landing';
          }
        })
        .finally(() => {
          isProcessingCode.current = false;
          setIsLoading(false);
        });
      return;
    }

    // 2. LISTEN FOR STORAGE SYNC EVENTS ACROSS TABS
    const handleStorageChange = (e) => {
      if (
        !e.key ||
        e.key === 'accessToken' ||
        e.key === 'access_token' ||
        e.key === 'refreshToken' ||
        e.key === 'refresh_token' ||
        e.key === 'user' ||
        e.key === 'spr_saved_accounts' ||
        e.key === 'auth_sync_event'
      ) {
        const token = authStore.getAccessToken() || localStorage.getItem('accessToken') || localStorage.getItem('access_token');
        const userDataStr = localStorage.getItem('user');
        let userData = null;
        try {
          userData = userDataStr ? JSON.parse(userDataStr) : authStore.getUserProfile();
        } catch {
          userData = null;
        }

        if (token) {
          setAccessToken(token);
          if (userData) {
            setUser(userData);
          }
          apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
        } else if (!token) {
          setAccessToken(null);
          setUser(null);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);

    // 3. Normal initial token verification
    const initAuth = async () => {
      const token = authStore.getAccessToken();
      if (token) {
        setAccessToken(token);
        const cachedUser = authStore.getUserProfile();
        if (cachedUser) {
          multiAccount.saveAccount({
            user: cachedUser,
            access: token,
            refresh: authStore.getRefreshToken(),
            isSignedOut: false,
          });
        }
        try {
          const res = await apiClient.get('/api/v1/user/profile/');
          if (res.data) {
            setUser(res.data);
            authStore.saveUserProfile(res.data);
            multiAccount.saveAccount({
              user: res.data,
              access: token,
              refresh: authStore.getRefreshToken(),
              isSignedOut: false,
            });
          }
        } catch {
          console.warn('[AuthProvider] Initial token verification failed.');
        }
      }
      setIsLoading(false);
    };

    initAuth();

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const saveTokens = (data) => {
    if (!data) return;
    const access = data.access || data.tokens?.access;
    const refresh = data.refresh || data.tokens?.refresh;
    const userData = data.user;

    if (access) {
      authStore.saveTokens(access, refresh);
      authStore.saveAccessToken(access);
      if (refresh) authStore.saveRefreshToken(refresh);
      localStorage.setItem('accessToken', access);
      localStorage.setItem('access_token', access);
      if (refresh) {
        localStorage.setItem('refreshToken', refresh);
        localStorage.setItem('refresh_token', refresh);
      }
      setAccessToken(access);
    }
    if (userData) {
      authStore.saveUserProfile(userData);
      authStore.saveUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      if (userData.institution_id && (userData.is_demo_readonly || !localStorage.getItem('active_tenant_id'))) {
        localStorage.setItem('active_tenant_id', String(userData.institution_id));
        localStorage.setItem('spr_active_tenant_id', String(userData.institution_id));
      }
      // Auto-record every real account logged in on this device for Switch Account
      const activeAccess = access || authStore.getAccessToken();
      const activeRefresh = refresh || authStore.getRefreshToken();
      if (activeAccess) {
        multiAccount.saveAccount({
          user: userData,
          access: activeAccess,
          refresh: activeRefresh,
          isSignedOut: false,
        });
      }
    } else if (access) {
      setUser(user || true);
    }
    // Notify FeatureControlContext to re-evaluate flags for this user
    window.dispatchEvent(new CustomEvent('spr_auth_updated', { detail: { userId: userData?.id } }));
  };

  // Standard Email/Phone Login
  const login = async (usernameOrEmail, password) => {
    setIsLoading(true);
    try {
      const payload = {
        username: usernameOrEmail,
        phone_number: usernameOrEmail,
        email: usernameOrEmail,
        password,
      };

      let res;
      try {
        res = await apiClient.post('/api/v1/auth/token/', payload);
      } catch {
        res = await apiClient.post('/token/', payload);
      }

      if (res.data && res.data.access) {
        const { access, refresh, user: userData } = res.data;
        let finalUser = userData || {};
        try {
          const profRes = await apiClient.get('/api/v1/user/profile/', {
            headers: { Authorization: `Bearer ${access}` },
          });
          if (profRes.data) {
            finalUser = { ...finalUser, ...profRes.data };
          }
        } catch {
          // fallback to login payload user
        }

        saveTokens({ access, refresh, user: finalUser });
        return { success: true, user: finalUser };
      }
      return { success: false, error: 'Login failed' };
    } catch (err) {
      const errorMsg =
        err.response?.data?.detail ||
        err.response?.data?.non_field_errors?.[0] ||
        'Invalid credentials. Please check your username and password.';
      return { success: false, error: errorMsg };
    } finally {
      setIsLoading(false);
    }
  };

  // Google OAuth2 Token Exchange (scoped for authorized onboarding portals)
  const loginWithGoogle = async (googlePayload, options = {}) => {
    setIsLoading(true);
    try {
      const payload = typeof googlePayload === 'string'
        ? { id_token: googlePayload, portal_context: options?.portalContext }
        : {
            id_token: googlePayload.id_token || googlePayload.credential,
            access_token: googlePayload.access_token,
            credential: googlePayload.credential,
            portal_context: options?.portalContext,
          };

      const res = await apiClient.post('/api/v1/auth/google/', payload);
      if (res.data && res.data.access) {
        saveTokens(res.data);
        return {
          success: true,
          user: res.data.user,
          hasWorkspaceAccess: hasInstitutionalWorkspaceAccess(res.data.user),
        };
      }
      return { success: false, error: 'Google OAuth exchange failed' };
    } catch (err) {
      const errorMsg =
        err.response?.data?.detail ||
        err.response?.data?.error ||
        err.response?.data?.message ||
        (err.response?.status === 402
          ? 'Backend API is disabled (402 Payment Required on Vercel). Please deploy or re-enable backend.'
          : err.message === 'Network Error'
          ? 'Cannot connect to backend API. Please verify server status and network.'
          : 'Google sign-in was cancelled or failed.');
      return {
        success: false,
        error: errorMsg,
        redirectTo: err.response?.data?.redirect_to || '/landing',
      };
    } finally {
      setIsLoading(false);
    }
  };

  // Standard User Sign Up / Register
  const register = async (registerData) => {
    try {
      const res = await apiClient.post('/api/v1/auth/register/', registerData);
      return { success: true, data: res.data };
    } catch (err) {
      const errors = err.response?.data || { detail: 'Registration failed' };
      return { success: false, errors };
    }
  };

  // Email Verification
  const verifyEmail = async (token) => {
    try {
      const res = await apiClient.post('/api/v1/auth/verify-email/', { token });
      if (user) {
        const updated = { ...user, is_email_verified: true };
        setUser(updated);
        authStore.saveUserProfile(updated);
      }
      return { success: true, message: res.data.message };
    } catch (err) {
      const errorMsg = err.response?.data?.error || 'Email verification failed.';
      return { success: false, error: errorMsg };
    }
  };

  // Resend Email Verification
  const resendVerification = async (email) => {
    try {
      const res = await apiClient.post('/api/v1/auth/resend-verification/', { email });
      return { success: true, message: res.data.message };
    } catch (err) {
      const errorMsg = err.response?.data?.error || 'Failed to resend verification email.';
      return { success: false, error: errorMsg };
    }
  };

  // Request Password Reset Link (supports Email or Institutional ID / Phone lookup)
  const requestPasswordReset = async (identifierOrEmail) => {
    try {
      const trimmed = String(identifierOrEmail || '').trim();
      const res = await apiClient.post('/api/v1/auth/password-reset/', {
        identifier: trimmed,
        email: trimmed,
      });
      return {
        success: true,
        message: res.data.message,
        mode: res.data.mode || 'email_sent',
        maskedEmail: res.data.masked_email || '',
      };
    } catch (err) {
      const errorMsg =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        err.response?.data?.identifier?.[0] ||
        err.response?.data?.email?.[0] ||
        'Failed to process password reset request.';
      return { success: false, error: errorMsg };
    }
  };

  // Confirm Password Reset with Token
  const confirmPasswordReset = async (token, newPassword) => {
    try {
      const res = await apiClient.post('/api/v1/auth/password-reset-confirm/', {
        token,
        new_password: newPassword,
      });
      return { success: true, message: res.data.message };
    } catch (err) {
      const errorMsg = err.response?.data?.error || 'Password reset failed.';
      return { success: false, error: errorMsg };
    }
  };

  // Active Sessions
  const fetchActiveSessions = async () => {
    try {
      const res = await apiClient.get('/api/v1/auth/sessions/');
      return { success: true, sessions: res.data };
    } catch {
      return { success: false, sessions: [] };
    }
  };

  const revokeSession = async (sessionId = null, revokeOthers = false) => {
    try {
      const res = await apiClient.post('/api/v1/auth/sessions/revoke/', {
        session_id: sessionId,
        revoke_others: revokeOthers,
      });
      return { success: true, message: res.data.message };
    } catch {
      return { success: false, error: 'Failed to revoke session' };
    }
  };

  // Logout
  const logout = async () => {
    const currentUser = user || authStore.getUser();
    const refreshToken = authStore.getRefreshToken();
    if (refreshToken) {
      try {
        await apiClient.post('/api/v1/auth/logout/', { refresh: refreshToken });
      } catch {
        // ignore logout errors
      }
    }
    if (currentUser) {
      multiAccount.markSignedOut(currentUser);
    }
    authStore.clearTokens();
    try {
      localStorage.removeItem('active_tenant_id');
    } catch {}

    // Complete Offline Security Purge
    try {
      const { purgeAllUserData } = await import('../offline');
      await purgeAllUserData();
    } catch (err) {
      console.warn('[AuthContext] Security purge warning:', err);
    }

    setAccessToken(null);
    setUser(null);
    // Signal FeatureControlContext to clear flags and re-evaluate as anonymous
    window.dispatchEvent(new CustomEvent('spr_auth_updated', { detail: { userId: null } }));
  };

  const value = useMemo(
    () => ({
      user,
      setUser,
      accessToken,
      isAuthenticated,
      isLoading,
      login,
      loginWithGoogle,
      register,
      logout,
      saveTokens,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      confirmPasswordReset,
      fetchActiveSessions,
      revokeSession,
    }),
    [
      user,
      accessToken,
      isAuthenticated,
      isLoading,
      login,
      loginWithGoogle,
      register,
      logout,
      saveTokens,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      confirmPasswordReset,
      fetchActiveSessions,
      revokeSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    // Graceful fallback adhering to Rule 13 (Fault Tolerance & Safe Defaults)
    const fallbackUser = typeof window !== 'undefined' ? authStore.getUserProfile() : null;
    const fallbackToken = typeof window !== 'undefined' ? authStore.getAccessToken() : null;
    return {
      user: fallbackUser,
      accessToken: fallbackToken,
      isAuthenticated: Boolean(fallbackToken && fallbackUser),
      isLoading: false,
      login: async () => {},
      loginWithGoogle: async () => {},
      register: async () => {},
      logout: () => {},
      saveTokens: () => {},
      verifyEmail: async () => ({ success: false }),
      resendVerification: async () => ({ success: false }),
      requestPasswordReset: async () => ({ success: false }),
      confirmPasswordReset: async () => ({ success: false }),
      fetchActiveSessions: async () => [],
      revokeSession: async () => {},
      updateUserProfile: () => {},
      refreshUser: async () => {},
    };
  }
  return context;
}
