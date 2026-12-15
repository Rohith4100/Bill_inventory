import axios from 'axios';

const baseURL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const authTokenKey = 'hardwarehub_auth_token';

export function getAuthToken() {
  return sessionStorage.getItem(authTokenKey);
}

export function setAuthToken(token) {
  if (token) {
    sessionStorage.setItem(authTokenKey, token);
  } else {
    sessionStorage.removeItem(authTokenKey);
  }
}

export const api = axios.create({
  baseURL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onUnauthorizedCallback = null;

export function setOnUnauthorized(cb) {
  onUnauthorizedCallback = cb;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    if (
      status === 401 &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/me') &&
      onUnauthorizedCallback
    ) {
      setAuthToken(null);
      onUnauthorizedCallback();
    }
    return Promise.reject(error);
  }
);

export function getApiError(err) {
  if (err?.response?.data?.error) {
    return err.response.data.error;
  }
  if (err?.code === 'ECONNABORTED' || err?.message === 'Network Error') {
    return {
      code: 'NETWORK_ERROR',
      message: 'Network error or server timeout. Please check your connection and retry.',
    };
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: err?.message || 'Something went wrong. Please try again.',
  };
}
