// src/components/BrandIntelligence.ts
import axios from "axios";

// ============================================================================
// API BASE URL CONFIGURATION
// Switch between hosted and local by commenting / uncommenting one line below:
// ============================================================================
// export const BASE_URL: string = "https://feature-trend-analysis-u5f8.onrender.com"; // Hosted Backend (Render)
//export const BASE_URL: string = "http://127.0.0.1:8000"; // Local Backend
export const BASE_URL: string = "https://special-winner-4jv4qp5jpjp7h4rq-8000.app.github.dev";

// ============================================================================

// High-speed in-memory cache for API calls to make UI switches instant
const apiCache = new Map<string, any>();
const CACHE_VERSION = "v4";

export function clearApiCache(): void {
  apiCache.clear();
}

export async function cachedPost<T = any>(url: string, data?: any): Promise<{ data: T }> {
  const key = `${CACHE_VERSION}::${url}::${JSON.stringify(data || {})}`;
  if (apiCache.has(key)) {
    return { data: apiCache.get(key) };
  }
  const response = await axios.post<T>(url, data);
  apiCache.set(key, response.data);
  return response;
}
