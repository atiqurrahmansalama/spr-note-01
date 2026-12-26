import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import apiClient from '../api/axios';
import { auth as authStore, multiAccount } from '../utils/localStore';
import { hasInstitutionalWorkspaceAccess } from '../utils/roleUtils';

export interface AuthUser {
  id?: number | string;
  username?: string;
  email?: string | null;
  phone_number?: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  full_name?: string;
  user_type?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_academy_admin?: boolean;
  is_email_verified?: boolean;
  has_google_linked?: boolean;
  google_sub_id?: string | null;
  has_password?: boolean;
  has_usable_password?: boolean;
  auth_provider?: string;
  institution_id?: string | number | null;
  institution_name?: string;
  institution_details?: Record<string, any> | null;
  staff_profile?: Record<string, any> | null;
  staff_id?: string | number | null;
  student_profile?: Record<string, any> | null;
  student_id?: string | number | null;
  role?: any;
  role_info?: any;
  role_code?: string;
  role_id?: string | number | null;
  role_name?: string;
  avatar_url?: string;
  [key: string]: any;
}

export interface GoogleAcademySelectionOption {
  user_id: number;
  full_name: string;
  login_id: string;
  user_type: string;
  role_name: string;
  role_code: string;
  is_superuser?: boolean;
  institution_id?: string | null;
  institution_name: string;
  institution_code?: string;
  institution_logo?: string;
}

export interface LoginResult {
  success: boolean;
  user?: AuthUser | null;
  error?: string;
  [key: string]: any;
}

export interface GoogleLoginResult {
  success: boolean;
  user?: AuthUser | null;
  error?: string;
  code?: string;
  redirectTo?: string;
  hasWorkspaceAccess?: boolean;
  requiresAcademySelection?: boolean;
  selectionToken?: string;
  email?: string;
  accounts?: GoogleAcademySelectionOption[];
  [key: string]: any;
}

export interface AuthActionResult {
  success: boolean;
  message?: string;
  error?: string;
  errors?: any;
  data?: any;
  mode?: string;
  maskedEmail?: string;
  sessions?: any[];
  [key: string]: any;
}

export interface AuthContextValue {
  user: AuthUser | null;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (usernameOrEmail: string, password: string) => Promise<LoginResult>;
  loginWithGoogle: (
    googlePayload: string | Record<string, any>,
    options?: { portalContext?: string }
  ) => Promise<GoogleLoginResult>;
  completeGoogleAcademySelection: (params: {
    selectionToken: string;
    userId: number;
    portalContext?: string;
  }) => Promise<GoogleLoginResult>;
  register: (registerData: Record<string, any>) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  saveTokens: (data: any) => void;
  verifyEmail: (token: string) => Promise<AuthActionResult>;
  resendVerification: (email: string) => Promise<AuthActionResult>;
  requestPasswordReset: (identifierOrEmail: string) => Promise<AuthActionResult>;
  confirmPasswordReset: (token: string, newPassword: string) => Promise<AuthActionResult>;
  fetchActiveSessions: () => Promise<AuthActionResult>;
  revokeSession: (sessionId?: string | number | null, revokeOthers?: boolean) => Promise<AuthActionResult>;
  updateUserProfile?: (patch?: Partial<AuthUser>) => void;
  refreshUser?: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps): React.JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(() => authStore.getUserProfile() as AuthUser | null);
  const [accessToken, setAccessToken] = useState<string | null>(() => authStore.getAccessToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const isProcessingCode = useRef<boolean>(false);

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
      const errorDesc =
        urlParams.get('error_description') ||
        hashParams?.get('error_description') ||
        'Google authentication was cancelled or encountered an error.';
      try {
        sessionStorage.setItem('spr_auth_error', errorDesc);
      } catch {
        // ignore storage errors
      }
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
      const isPortalLoginReturn = Boolean(returnUrl && returnUrl.includes('/login'));

      // Only allow verified onboarding or /login portal callbacks; route stray callbacks to /landing
      if (!isPublicOnboardingReturn && !isPortalLoginReturn) {
        window.history.replaceState({}, document.title, window.location.pathname);
        if (!window.location.pathname.startsWith('/landing')) {
          window.location.href = '/landing';
        }
        return;
      }

      const codeKey = googleCode || googleAccess || googleId;
      const alreadyHandled =
        typeof sessionStorage !== 'undefined' && sessionStorage.getItem(`spr_code_handled_${codeKey}`);
      if (alreadyHandled) {
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      isProcessingCode.current = true;
      try {
        sessionStorage.setItem(`spr_code_handled_${codeKey}`, 'true');
      } catch {
        // ignore
      }

      setIsLoading(true);
      // Clean query params immediately to prevent double execution on StrictMode remounts
      window.history.replaceState({}, document.title, window.location.pathname);

      const portalContext = isPublicOnboardingReturn ? 'staff_onboarding' : 'portal_login';
      const payload = googleCode
        ? { code: googleCode, redirect_uri: window.location.origin, portal_context: portalContext }
        : { access_token: googleAccess, id_token: googleId, portal_context: portalContext };

      apiClient
        .post('/api/v1/auth/google/', payload)
        .then((res) => {
          if (res.data?.status === 'select_academy') {
            try {
              sessionStorage.setItem(
                'spr_google_academy_pick',
                JSON.stringify({
                  selectionToken: res.data.selection_token,
                  email: res.data.email || '',
                  accounts: res.data.accounts || [],
                })
              );
            } catch {
              // ignore
            }
            window.location.href = returnUrl || '/login';
            return;
          }
          saveTokens(res.data);
          try {
            sessionStorage.removeItem('spr_auth_error');
            sessionStorage.removeItem('spr_auth_return_url');
          } catch {
            // ignore
          }
          window.location.href = returnUrl || '/dashboard';
        })
        .catch((err) => {
          console.error('[AuthProvider] Direct Google Exchange Error:', err?.response?.data || err?.message);
          const errorMsg =
            err?.response?.data?.detail ||
            err?.response?.data?.error ||
            'Google authentication failed. Please try again.';
          try {
            sessionStorage.setItem('spr_auth_error', errorMsg);
          } catch {
            // ignore
          }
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
    const handleStorageChange = (e: StorageEvent) => {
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
        const token =
          authStore.getAccessToken() || localStorage.getItem('accessToken') || localStorage.getItem('access_token');
        const userDataStr = localStorage.getItem('user');
        let userData: AuthUser | null = null;
        try {
          userData = userDataStr ? JSON.parse(userDataStr) : (authStore.getUserProfile() as AuthUser | null);
        } catch {
          userData = null;
        }

        if (token) {
          setAccessToken(token);
          if (userData) {
            setUser(userData);
          }
          apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
        } else {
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
        const cachedUser = authStore.getUserProfile() as AuthUser | null;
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

  const saveTokens = (data: any) => {
    if (!data) return;
    const access = data.access || data.tokens?.access;
    const refresh = data.refresh || data.tokens?.refresh;
    const userData = data.user as AuthUser | undefined;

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
      setUser((prev) => prev || ({} as AuthUser));
    }
    // Notify FeatureControlContext to re-evaluate flags for this user
    window.dispatchEvent(new CustomEvent('spr_auth_updated', { detail: { userId: userData?.id } }));
  };

  // Standard Email/Phone Login
  const login = async (usernameOrEmail: string, password: string): Promise<LoginResult> => {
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
        let finalUser = (userData || {}) as AuthUser;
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
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.detail ||
        err.response?.data?.non_field_errors?.[0] ||
        'Invalid credentials. Please check your username and password.';
      return {
        success: false,
        error: errorMsg,
        code: err.response?.data?.code,
        redirectTo: err.response?.data?.redirect_to,
      } as any;
    } finally {
      setIsLoading(false);
    }
  };

  // Google OAuth2 Token Exchange (supports portal_login pre-registered & multi-academy picker, plus staff_onboarding)
  const loginWithGoogle = async (
    googlePayload: string | Record<string, any>,
    options: { portalContext?: string } = {}
  ): Promise<GoogleLoginResult> => {
    setIsLoading(true);
    try {
      const payload =
        typeof googlePayload === 'string'
          ? { id_token: googlePayload, portal_context: options?.portalContext || 'portal_login' }
          : {
              id_token: googlePayload.id_token || googlePayload.credential,
              access_token: googlePayload.access_token,
              credential: googlePayload.credential,
              portal_context: options?.portalContext || 'portal_login',
            };

      const res = await apiClient.post('/api/v1/auth/google/', payload);
      if (res.data?.status === 'select_academy') {
        return {
          success: false,
          requiresAcademySelection: true,
          selectionToken: res.data.selection_token,
          email: res.data.email || '',
          accounts: res.data.accounts || [],
        };
      }
      if (res.data && res.data.access) {
        saveTokens(res.data);
        return {
          success: true,
          user: res.data.user,
          hasWorkspaceAccess: hasInstitutionalWorkspaceAccess(res.data.user),
        };
      }
      return { success: false, error: 'Google OAuth exchange failed' };
    } catch (err: any) {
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
        code: err.response?.data?.code,
        redirectTo: err.response?.data?.redirect_to || '/no-academy',
      };
    } finally {
      setIsLoading(false);
    }
  };

  // Phase B of Multi-Academy Google Login: finalize login for the chosen academy account
  const completeGoogleAcademySelection = async ({
    selectionToken,
    userId,
    portalContext = 'portal_login',
  }: {
    selectionToken: string;
    userId: number;
    portalContext?: string;
  }): Promise<GoogleLoginResult> => {
    setIsLoading(true);
    try {
      const res = await apiClient.post('/api/v1/auth/google/', {
        selection_token: selectionToken,
        user_id: userId,
        portal_context: portalContext,
      });
      if (res.data && res.data.access) {
        saveTokens(res.data);
        return {
          success: true,
          user: res.data.user,
          hasWorkspaceAccess: hasInstitutionalWorkspaceAccess(res.data.user),
        };
      }
      return { success: false, error: 'Academy selection failed' };
    } catch (err: any) {
      return {
        success: false,
        error:
          err.response?.data?.detail ||
          err.response?.data?.error ||
          'Unable to complete academy sign-in. Please try again.',
        code: err.response?.data?.code,
      };
    } finally {
      setIsLoading(false);
    }
  };

  // Standard User Sign Up / Register
  const register = async (registerData: Record<string, any>): Promise<AuthActionResult> => {
    try {
      const res = await apiClient.post('/api/v1/auth/register/', registerData);
      return { success: true, data: res.data };
    } catch (err: any) {
      const errors = err.response?.data || { detail: 'Registration failed' };
      return { success: false, errors };
    }
  };

  // Email Verification
  const verifyEmail = async (token: string): Promise<AuthActionResult> => {
    try {
      const res = await apiClient.post('/api/v1/auth/verify-email/', { token });
      if (user) {
        const updated = { ...user, is_email_verified: true };
        setUser(updated);
        authStore.saveUserProfile(updated);
      }
      return { success: true, message: res.data.message };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Email verification failed.';
      return { success: false, error: errorMsg };
    }
  };

  // Resend Email Verification
  const resendVerification = async (email: string): Promise<AuthActionResult> => {
    try {
      const res = await apiClient.post('/api/v1/auth/resend-verification/', { email });
      return { success: true, message: res.data.message };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to resend verification email.';
      return { success: false, error: errorMsg };
    }
  };

  // Request Password Reset Link (supports Email or Institutional ID / Phone lookup)
  const requestPasswordReset = async (identifierOrEmail: string): Promise<AuthActionResult> => {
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
    } catch (err: any) {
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
  const confirmPasswordReset = async (token: string, newPassword: string): Promise<AuthActionResult> => {
    try {
      const res = await apiClient.post('/api/v1/auth/password-reset-confirm/', {
        token,
        new_password: newPassword,
      });
      return { success: true, message: res.data.message };
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Password reset failed.';
      return { success: false, error: errorMsg };
    }
  };

  // Active Sessions
  const fetchActiveSessions = async (): Promise<AuthActionResult> => {
    try {
      const res = await apiClient.get('/api/v1/auth/sessions/');
      return { success: true, sessions: res.data };
    } catch {
      return { success: false, sessions: [] };
    }
  };

  const revokeSession = async (
    sessionId: string | number | null = null,
    revokeOthers = false
  ): Promise<AuthActionResult> => {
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
  const logout = async (): Promise<void> => {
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
    } catch {
      // ignore
    }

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

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      setUser,
      accessToken,
      isAuthenticated,
      isLoading,
      login,
      loginWithGoogle,
      completeGoogleAcademySelection,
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
      completeGoogleAcademySelection,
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

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    // Graceful fallback adhering to Rule 13 (Fault Tolerance & Safe Defaults)
    const fallbackUser = typeof window !== 'undefined' ? (authStore.getUserProfile() as AuthUser | null) : null;
    const fallbackToken = typeof window !== 'undefined' ? authStore.getAccessToken() : null;
    return {
      user: fallbackUser,
      setUser: () => {},
      accessToken: fallbackToken,
      isAuthenticated: Boolean(fallbackToken && fallbackUser),
      isLoading: false,
      login: async () => ({ success: false }),
      loginWithGoogle: async () => ({ success: false }),
      completeGoogleAcademySelection: async () => ({ success: false }),
      register: async () => ({ success: false }),
      logout: async () => {},
      saveTokens: () => {},
      verifyEmail: async () => ({ success: false }),
      resendVerification: async () => ({ success: false }),
      requestPasswordReset: async () => ({ success: false }),
      confirmPasswordReset: async () => ({ success: false }),
      fetchActiveSessions: async () => ({ success: false, sessions: [] }),
      revokeSession: async () => ({ success: false }),
      updateUserProfile: () => {},
      refreshUser: async () => {},
    };
  }
  return context;
}
