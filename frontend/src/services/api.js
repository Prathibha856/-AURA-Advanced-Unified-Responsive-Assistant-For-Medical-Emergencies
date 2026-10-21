/**
 * AURA Centralized API Service Abstraction
 * 
 * Configurable HTTP client designed to interface with the Spring Boot backend.
 * Base URL is read from Vite environment variable `VITE_API_BASE_URL`,
 * falling back to the standard local Spring Boot port (http://localhost:8082/api).
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8082/api';

/**
 * Custom API Error class to wrap backend error payloads cleanly
 */
export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Cleanly extracts and normalizes the stored JWT token from localStorage/sessionStorage
 * Handles raw tokens, stringified tokens (quotes), and existing 'Bearer ' prefixes.
 */
export function getStoredToken() {
  try {
    let raw = localStorage.getItem('token')
           || localStorage.getItem('aura_token')
           || sessionStorage.getItem('token')
           || sessionStorage.getItem('aura_auth_token');

    if (!raw) return null;
    raw = raw.trim();

    // Strip surrounding quotes if stored as a JSON string
    if (raw.startsWith('"') && raw.endsWith('"')) {
      raw = raw.slice(1, -1).trim();
    }

    // Strip leading 'Bearer ' if already prefixed
    if (raw.toLowerCase().startsWith('bearer ')) {
      raw = raw.slice(7).trim();
    }

    return raw || null;
  } catch {
    return null;
  }
}

/**
 * Base request dispatcher with standardized headers, auth injection, and error handling
 * 
 * @param {string} endpoint - API path (e.g. '/predict/analyze-all' or full URL)
 * @param {Object} options - Standard fetch options (method, headers, body, etc.)
 * @returns {Promise<any>}
 */
export async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;

  const defaultHeaders = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  // Spring Boot JWT Bearer token injection from localStorage
  const token = getStoredToken();
  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  };

  if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
    config.body = JSON.stringify(config.body);
  }

  try {
    let response;
    try {
      response = await fetch(url, config);
    } catch (networkError) {
      // Windows IPv6 resolution fallback: if localhost fails with "Failed to fetch", retry via 127.0.0.1
      if (url.includes('localhost:8082')) {
        const fallbackUrl = url.replace('localhost:8082', '127.0.0.1:8082');
        response = await fetch(fallbackUrl, config);
      } else {
        throw networkError;
      }
    }

    // Parse JSON if response has content
    let data = null;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      const errorMessage = (data && data.message) || response.statusText || 'API Request Failed';
      throw new ApiError(errorMessage, response.status, data);
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(error.message || 'Network error connecting to backend service', 0, null);
  }
}

/**
 * Helper HTTP verbs
 */
export const api = {
  get: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'PUT', body }),
  delete: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
  getBaseUrl: () => API_BASE_URL,
};

export default api;
