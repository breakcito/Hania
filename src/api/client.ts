import { nprogress } from "@mantine/nprogress";
import { formatReadableError } from "../utils/notify";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

let activeRequests = 0;
let activeMutations = 0;

function emitLoadingState() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("hania:api-loading", {
      detail: {
        activeRequests,
        activeMutations,
        loading: activeRequests > 0,
        mutating: activeMutations > 0,
      },
    }),
  );
}

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem("hania_token");
  const headers = new Headers(options.headers || {});

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const method = (options.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD";

  if (activeRequests === 0) {
    nprogress.start();
  }
  activeRequests += 1;
  if (isMutation) activeMutations += 1;
  emitLoadingState();

  try {
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const maxAttempts = isMutation ? 1 : 2;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await fetch(`${BASE_URL}${cleanEndpoint}`, {
          cache: "no-store",
          ...options,
          headers,
        });

        const contentType = response.headers.get("content-type");
        let data: any = null;
        if (contentType && contentType.includes("application/json")) {
          data = await response.json();
        } else {
          data = await response.text();
        }

        if (!response.ok) {
          if (!isMutation && response.status >= 500 && attempt + 1 < maxAttempts) {
            await new Promise((r) => setTimeout(r, 300));
            continue;
          }
          const fallback = `Error del servidor (${response.status})`;
          const errorMsg = formatReadableError(
            data?.detail ?? data?.message ?? data,
            fallback,
          );
          throw new ApiError(errorMsg, response.status, data);
        }

        return data as T;
      } catch (err) {
        lastError = err;
        if (
          !isMutation &&
          !(err instanceof ApiError && err.status < 500) &&
          attempt + 1 < maxAttempts
        ) {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        throw err;
      }
    }

    throw lastError;
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
    if (isMutation) activeMutations = Math.max(0, activeMutations - 1);
    if (activeRequests === 0) {
      nprogress.complete();
    }
    emitLoadingState();
  }
}
