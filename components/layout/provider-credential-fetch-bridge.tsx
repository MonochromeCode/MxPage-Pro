"use client";

import { useEffect } from "react";
import { trackQueueRequest } from "@/lib/tasks/client-requests";

import { readActiveCredential, readProviderKeys, readProviderRoutes } from "@/lib/ai/provider-routing";

function shouldAttachCredentials(input: RequestInfo | URL) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

export function ProviderCredentialFetchBridge() {
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);

    window.fetch = (input, init = {}) => {
      if (!shouldAttachCredentials(input)) {
        return originalFetch(input, init);
      }

      const credentials = readActiveCredential();
      const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));

      if (credentials.apiKey) {
        headers.set("x-mxpage-api-key", credentials.apiKey);
      }
      if (credentials.baseUrl) {
        headers.set("x-mxpage-base-url", credentials.baseUrl);
      }

      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
      if (/^\/api\/(projects|tasks|detail-batches|xiaohongshu|providers)(\/|$)/.test(url.pathname)) {
        const routes = readProviderRoutes();
        const keys = readProviderKeys();
        if (Object.keys(routes).length) headers.set("x-mxpage-provider-routes", JSON.stringify(routes));
        if (Object.keys(keys).length) headers.set("x-mxpage-provider-keys", encodeURIComponent(JSON.stringify(keys)));
      }
      const method = init.method ?? (input instanceof Request ? input.method : "GET");
      return trackQueueRequest(url.pathname, method, () => originalFetch(input, { ...init, headers }));
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return null;
}
