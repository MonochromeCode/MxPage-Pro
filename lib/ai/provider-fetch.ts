import { Agent } from "undici";

export const providerConnectTimeoutMs = 120_000;
const providerDispatcher = new Agent({ connect: { timeout: providerConnectTimeoutMs } });

export function fetchProvider(input: string, init: RequestInit) {
  // Keep the caller's overall deadline and send a generation request only once.
  const options = { ...init, cache: "no-store" as const, dispatcher: providerDispatcher };
  return fetch(input, options);
}
