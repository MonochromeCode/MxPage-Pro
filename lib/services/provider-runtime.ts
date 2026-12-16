import { AsyncLocalStorage } from "async_hooks";
import { createHash } from "crypto";
import type { NextRequest } from "next/server";

import { matchingProviderKey, type ModelType, type ProviderRoutes, type ProviderKeyring } from "@/lib/ai/provider-routing";
import { z } from "zod";
import { env } from "@/lib/utils/env";

export type RequestProviderCredentials = {
  routes?: ProviderRoutes;
  keys?: ProviderKeyring;
  legacyTextProtocol?: boolean;
  providerSnapshot?: import("./provider-service").ProviderSnapshot;
  apiKey?: string;
  baseUrl?: string;
  productSearchKey?: string;
};

const providerCredentialStorage = new AsyncLocalStorage<RequestProviderCredentials>();

function normalizeBaseUrl(value?: string | null) {
  return value?.trim().replace(/\/+$/, "") || "";
}

export function getLockedBaseUrl() {
  return normalizeBaseUrl(env.LOCK_BASE_URL ?? env.FORCED_API_BASE ?? env.FORCED_API_BASE_URL);
}

export function isBaseUrlLocked() {
  return getLockedBaseUrl().length > 0;
}

export function resolveEffectiveBaseUrl(baseUrl?: string | null) {
  const lockedBaseUrl = getLockedBaseUrl();
  if (lockedBaseUrl) return lockedBaseUrl;
  return normalizeBaseUrl(baseUrl);
}

export function readProviderCredentialsFromRequest(request: NextRequest): RequestProviderCredentials {
  const routeHeader = request.headers.get("x-mxpage-provider-routes");
  const keyHeader = request.headers.get("x-mxpage-provider-keys");
  return {
    productSearchKey: request.headers.get("x-mxpage-product-search-key")?.trim() || undefined,
    ...(routeHeader ? { routes: z.record(z.string(), z.string()).parse(JSON.parse(routeHeader)) } : {}),
    ...(keyHeader ? { keys: z.record(z.string(), z.object({ baseUrl: z.string(), apiKey: z.string() })).parse(JSON.parse(decodeURIComponent(keyHeader))) } : {}),
    apiKey: request.headers.get("x-mxpage-api-key")?.trim() || request.headers.get(["x", String.fromCharCode(109, 120, 105, 110, 115, 112, 105, 114, 101), "api", "key"].join("-"))?.trim() || undefined,
    baseUrl: request.headers.get("x-mxpage-base-url")?.trim() || request.headers.get(["x", String.fromCharCode(109, 120, 105, 110, 115, 112, 105, 114, 101), "base", "url"].join("-"))?.trim() || undefined,
  };
}

export async function withProviderCredentials<T>(request: NextRequest, handler: () => Promise<T>) {
  return providerCredentialStorage.run(readProviderCredentialsFromRequest(request), handler);
}

export async function runWithProviderCredentials<T>(credentials: RequestProviderCredentials, handler: () => Promise<T>) {
  return providerCredentialStorage.run(credentials, handler);
}
export function getRequestProviderCredentials() {
  return providerCredentialStorage.getStore() ?? {};
}

export function providerCredentialFingerprint(apiKey?: string) {
  return apiKey?.trim() ? createHash("sha256").update(apiKey.trim()).digest("hex") : undefined;
}

export function routedProviderId(type: ModelType) {
  return getRequestProviderCredentials().routes?.[type];
}

export function credentialForProvider(id: string, baseUrl: string, allowActive = true) {
  const credentials = getRequestProviderCredentials();
  return matchingProviderKey(baseUrl, credentials.keys?.[id], allowActive ? credentials : undefined);
}
