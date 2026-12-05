export type ModelType = "text" | "vision" | "image_gen" | "image_edit";
export type ProviderRoutes = Partial<Record<ModelType, string>>;
export type BrowserCredential = { baseUrl: string; apiKey: string };
export type ProviderKeyring = Record<string, BrowserCredential>;

const activeKey = "mxpage:provider-credentials:v1";
const keyringStorage = "mxpage:provider-keys:v1";
const routesStorage = "mxpage:provider-routes:v1";

function readStored<T>(key: string, fallback: T): T {
  try { return JSON.parse(window.localStorage.getItem(key) || "null") ?? fallback; }
  catch { return fallback; }
}

export function readActiveCredential() {
  return readStored<BrowserCredential>(activeKey, { baseUrl: "", apiKey: "" });
}
export function readProviderKeys() { return readStored<ProviderKeyring>(keyringStorage, {}); }
export function readProviderRoutes() { return readStored<ProviderRoutes>(routesStorage, {}); }

export function storeProviderKey(id: string, credential: BrowserCredential) {
  window.localStorage.setItem(keyringStorage, JSON.stringify({ ...readProviderKeys(), [id]: credential }));
}
export function storeActiveCredential(credential: BrowserCredential) {
  window.localStorage.setItem(activeKey, JSON.stringify(credential));
}
export function storeProviderRoutes(routes: ProviderRoutes) {
  window.localStorage.setItem(routesStorage, JSON.stringify(routes));
}
export function forgetProvider(id: string) {
  const keys = readProviderKeys();
  delete keys[id];
  window.localStorage.setItem(keyringStorage, JSON.stringify(keys));
  storeProviderRoutes(Object.fromEntries(Object.entries(readProviderRoutes()).filter(([, value]) => value !== id)));
}

export function matchingProviderKey(endpoint: string, saved?: Partial<BrowserCredential>, active?: Partial<BrowserCredential>) {
  const normalize = (url?: string) => url?.trim().replace(/\/+$/, "");
  const target = normalize(endpoint);
  if (!target) return undefined;
  for (const credential of [saved, active]) {
    if (normalize(credential?.baseUrl) === target && credential?.apiKey?.trim()) return credential.apiKey.trim();
  }
}

export function browserKeyForProvider(provider: { id: string; baseUrl: string; isActive: boolean }) {
  return matchingProviderKey(provider.baseUrl, readProviderKeys()[provider.id], provider.isActive ? readActiveCredential() : undefined);
}
