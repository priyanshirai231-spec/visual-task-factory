
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";

// Common API request handler
export async function apiRequest(endpoint, options = {}) {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        (typeof data?.detail === "string" ? data.detail : null) ||
        data?.message ||
        `Request failed with status ${response.status}`
      );
    }

    return data;
  } catch (error) {
    console.error("API Error:", error);
    throw error;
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

export { API_URL, USE_MOCK };
