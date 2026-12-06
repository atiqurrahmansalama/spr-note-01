import axios from 'axios';
import { auth as authStore, getDeviceId } from '../utils/localStore';
import { API_BASE_URL } from '../config/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request Interceptor: Attach Access Token and X-Tenant-ID
apiClient.interceptors.request.use(
  (config) => {
    const token = authStore.getAccessToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const activeTenantId = localStorage.getItem('active_tenant_id');
    if (activeTenantId && activeTenantId !== 'ALL' && activeTenantId !== 'null' && activeTenantId !== 'undefined') {
      config.headers['X-Tenant-ID'] = activeTenantId;
    }

    const deviceId = getDeviceId();
    if (deviceId) {
      config.headers['X-Device-ID'] = deviceId;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Automatic Silent Token Refresh on 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response &&
      error.response.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url.includes('/auth/token/refresh/') &&
      !originalRequest.url.includes('/auth/google/') &&
      !originalRequest.url.includes('/token/')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = authStore.getRefreshToken();
      if (!refreshToken) {
        isRefreshing = false;
        authStore.clearTokens();
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
        const errPayload = error.response?.data;
    const isDemoReadonlyError =
      error.response?.status === 403 &&
      (errPayload?.code === 'DEMO_READ_ONLY' || errPayload?.details?.code === 'DEMO_READ_ONLY');

    if (isDemoReadonlyError && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('spr_demo_readonly_blocked', {
          detail: {
            message:
              errPayload?.detail ||
              errPayload?.details?.detail ||
              'Demo sandbox mode is read-only. Modifications are disabled.',
          },
        })
      );
    }

    return Promise.reject(error);
      }

      try {
        const refreshEndpoint = API_BASE_URL
          ? `${API_BASE_URL.replace(/\/+$/, '')}/api/v1/auth/token/refresh/`
          : '/api/v1/auth/token/refresh/';
        const response = await axios.post(refreshEndpoint, { refresh: refreshToken });

        if (response.status === 200 && response.data.access) {
          const newAccessToken = response.data.access;
          authStore.saveAccessToken(newAccessToken);

          if (response.data.refresh) {
            authStore.saveRefreshToken(response.data.refresh);
          }

          apiClient.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

          processQueue(null, newAccessToken);
          isRefreshing = false;

          return apiClient(originalRequest);
        }
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        isRefreshing = false;

        // Check if another tab recently refreshed the access token in localStorage
        const latestToken = authStore.getAccessToken();
        const requestAuthToken = (originalRequest.headers?.Authorization || '').replace('Bearer ', '').trim();
        if (latestToken && latestToken !== requestAuthToken) {
          apiClient.defaults.headers.common.Authorization = `Bearer ${latestToken}`;
          originalRequest.headers.Authorization = `Bearer ${latestToken}`;
          return apiClient(originalRequest);
        }
        
        // Only clear tokens and redirect to login if the server explicitly rejected the refresh token (e.g. 400, 401, 403)
        // AND no other tab has written a new valid token.
        const status = refreshErr.response?.status;
        if (status && (status === 400 || status === 401 || status === 403)) {
          const freshToken = authStore.getAccessToken();
          if (!freshToken) {
            authStore.clearTokens();
            import('../offline').then(({ purgeAllUserData }) => purgeAllUserData()).catch(() => {});
            if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
              window.location.href = '/login';
            }
          }
        }
        return Promise.reject(refreshErr);
      }
    }

    const errPayload = error.response?.data;
    const isDemoReadonlyError =
      error.response?.status === 403 &&
      (errPayload?.code === 'DEMO_READ_ONLY' || errPayload?.details?.code === 'DEMO_READ_ONLY');

    if (isDemoReadonlyError && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('spr_demo_readonly_blocked', {
          detail: {
            message:
              errPayload?.detail ||
              errPayload?.details?.detail ||
              'Demo sandbox mode is read-only. Modifications are disabled.',
          },
        })
      );
    }

    return Promise.reject(error);
  }
);

export default apiClient;
