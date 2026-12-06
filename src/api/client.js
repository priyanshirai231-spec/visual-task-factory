

export async function ping() {
  try {
    await fetch(`${API_URL}/`, {
      method: 'GET',
    });
    return true;
  } catch (error) {
    console.error('Backend connection failed:', error);
    return false;
  }
}

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_URL.replace(/\/$/, "")}/api/v1`;

const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";

// Common API request handler
export async function apiRequest(endpoint, options = {}) {
  const { timeoutMs, ...fetchOptions } = options;
  const controller = timeoutMs ? new AbortController() : null;
  const timeout = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      signal: controller?.signal ?? fetchOptions.signal,
      headers: {
        "Content-Type": "application/json",
        ...fetchOptions.headers,
      },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        data?.detail ||
        data?.message ||
        `Request failed with status ${response.status}`
      );
    }

    return data;
  } catch (error) {
    console.error("API Error:", error);
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

// Axios-style API wrapper
export const api = {
  get: async (endpoint) => ({
    data: await apiRequest(endpoint),
  }),

  post: async (endpoint, body) => ({
    data: await apiRequest(endpoint, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  }),
};

// Convert API errors into readable messages
export function errorMessage(error) {
  if (typeof error === "string") return error;

  return error?.message || "Something went wrong. Please try again.";
}

export { API_URL, API_BASE_URL, USE_MOCK };
