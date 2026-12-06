import { auth as authStore, multiAccount, getDeviceId } from "./localStore";
import { API_BASE_URL } from "../config/api";
import { sendLoginLog, sendActivityLog } from "./activityTracker";

// Helper to make fetch request with relative proxy & fast resolution + resilient retry
const fetchApi = async (path, options = {}, retryCount = 0) => {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const targetUrl = API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
  const deviceId = getDeviceId();
  const mergedHeaders = {
    ...(deviceId && { 'X-Device-ID': deviceId }),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(targetUrl, { ...options, headers: mergedHeaders });
    return res;
  } catch (err) {
    if (err.name === 'AbortError' || options.signal?.aborted) {
      throw err;
    }
    if (retryCount < 2) {
      await new Promise((resolve) => setTimeout(resolve, (retryCount + 1) * 300));
      return fetchApi(path, options, retryCount + 1);
    }
    console.warn(`[authService] Fetch to ${targetUrl} failed:`, err);
    throw new Error("Server is offline or unreachable.");
  }
};

// Register User (Sign Up)
export const registerUser = async (userData) => {
  try {
    const response = await fetchApi('/api/register/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });
    const data = await response.json();
    return response.ok ? { success: true, data } : { success: false, errors: data };
  } catch {
    return { success: false, message: 'Server connection failed' };
  }
};

// Login User
export const loginUser = async (usernameOrEmail, password) => {
  if (navigator.onLine) {
    try {
      const payload = {
        username: usernameOrEmail,
        phone_number: usernameOrEmail,
        email: usernameOrEmail,
        password: password,
      };

      let response = await fetchApi('/api/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok && (response.status === 404 || response.status === 400)) {
        response = await fetchApi('/token/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        authStore.saveAccessToken(data.access);
        authStore.saveRefreshToken(data.refresh);

        let userObj = data.user || {};
        try {
          const profileRes = await fetchApi('/api/v1/user/profile/', {
            headers: { 'Authorization': `Bearer ${data.access}` },
          });
          if (profileRes.ok) {
            const profileData = await profileRes.json();
            userObj = { ...userObj, ...profileData };
          }
        } catch (err) {
          console.warn('[authService] Profile fetch warning:', err.message);
        }

        authStore.saveUser(userObj);
        multiAccount.saveAccount({
          user: userObj,
          access: data.access,
          refresh: data.refresh,
          isSignedOut: false,
        });
        window.dispatchEvent(new CustomEvent("spr_auth_updated"));

        try {
          sendLoginLog("LOGIN");
          sendActivityLog("ACTIVE");
        } catch {
          // ignore tracking error
        }
        return { success: true, user: userObj };
      } else {
        let errStr = "Invalid username or password. Please try again.";
        if (data.detail) {
          errStr = data.detail;
        } else if (data.non_field_errors) {
          errStr = Array.isArray(data.non_field_errors) ? data.non_field_errors.join(" ") : data.non_field_errors;
        } else if (data.phone_number) {
          errStr = Array.isArray(data.phone_number) ? data.phone_number.join(" ") : data.phone_number;
        } else if (data.username) {
          errStr = Array.isArray(data.username) ? data.username.join(" ") : data.username;
        } else if (data.password) {
          errStr = Array.isArray(data.password) ? data.password.join(" ") : data.password;
        } else if (typeof data === "string") {
          errStr = data;
        }
        return { success: false, message: errStr };
      }
    } catch (err) {
      console.warn('[authService] Login API unreachable:', err.message);
    }
  }

  const cachedUser = authStore.getUser();
  const cachedToken = authStore.getAccessToken();

  if (cachedUser && cachedToken) {
    return {
      success: true,
      user: cachedUser,
      offlineMode: true,
    };
  }

  return {
    success: false,
    message: navigator.onLine
      ? 'Login failed'
      : 'You are offline. No saved session found.',
  };
};


export const logoutUser = async () => {
  const currentUser = authStore.getUser();
  try {
    sendActivityLog("INACTIVE");
    sendLoginLog("LOGOUT");
  } catch {
    // fallback
  }
  if (currentUser) {
    multiAccount.markSignedOut(currentUser);
  }
  authStore.clear();

  // Complete Offline Security Purge
  try {
    const { purgeAllUserData } = await import('../offline');
    await purgeAllUserData();
  } catch (err) {
    console.warn('[authService] Offline purge warning:', err);
  }
};

// Token Refresh Helper
export const refreshToken = async () => {
  const refresh = authStore.getRefreshToken();
  if (!refresh) return null;

  try {
    const response = await fetchApi('/api/token/refresh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.access) {
        authStore.saveAccessToken(data.access);
        if (data.refresh) {
          authStore.saveRefreshToken(data.refresh);
        }
        return data.access;
      }
    } else {
      // Clear invalid session on any rejection (400, 401, 403, 500) to break infinite retry loops
      authStore.clear();
      import('../offline').then(({ purgeAllUserData }) => purgeAllUserData()).catch(() => {});
      window.dispatchEvent(new CustomEvent("spr_auth_updated"));
    }
  } catch (err) {
    console.warn('[authService] Token refresh failed (network/server error):', err.message);
  }

  return null;
};

// Authenticated Request Helper with Auto-Refresh & Fallback Retry
export const fetchWithAuth = async (url, options = {}) => {
  let token = authStore.getAccessToken();
  
  const makeRequest = async (authToken) => {
    const activeTenantId = typeof localStorage !== 'undefined' ? localStorage.getItem('active_tenant_id') : null;
    const isFormData = options.body instanceof FormData;
    const headers = {
      ...(!isFormData && { 'Content-Type': 'application/json' }),
      ...(authToken && { 'Authorization': `Bearer ${authToken}` }),
      ...(activeTenantId && activeTenantId !== 'ALL' && activeTenantId !== 'null' && activeTenantId !== 'undefined' && { 'X-Tenant-ID': activeTenantId }),
      ...options.headers,
    };
    return fetchApi(url, { ...options, headers });
  };

  let response = await makeRequest(token);

  if (response.status === 401) {
    console.warn('[authService] Access token expired or invalid (401). Attempting auto refresh...');
    // Check if another tab has already refreshed token
    const latestToken = authStore.getAccessToken();
    if (latestToken && latestToken !== token) {
      response = await makeRequest(latestToken);
    } else {
      const newToken = await refreshToken();
      if (newToken) {
        response = await makeRequest(newToken);
      } else {
        if (!authStore.getRefreshToken()) {
          authStore.clear();
          response = await makeRequest(null);
        }
      }
    }
  }

  if (response.status === 403 && typeof window !== 'undefined') {
    try {
      const cloned = response.clone();
      const errBody = await cloned.json().catch(() => null);
      const isDemoBlocked =
        errBody &&
        (errBody.code === 'DEMO_READ_ONLY' || errBody.details?.code === 'DEMO_READ_ONLY');
      if (isDemoBlocked) {
        window.dispatchEvent(
          new CustomEvent('spr_demo_readonly_blocked', {
            detail: {
              message:
                errBody.detail ||
                errBody.details?.detail ||
                'Demo sandbox mode is read-only. Modifications are disabled.',
            },
          })
        );
      }
    } catch {
      // Ignore parse failures
    }
  }

  return response;
};