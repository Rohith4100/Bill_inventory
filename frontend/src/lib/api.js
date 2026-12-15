import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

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
