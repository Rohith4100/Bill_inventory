import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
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
