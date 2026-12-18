import { setTimeout as pause } from "node:timers/promises";
import { networkErrorCode } from "@/lib/utils/network-error";

export const modelReadRetries = 5;

export function isModelReadTimeout(error: unknown) {
  const value = error as { code?: string; status?: number; name?: string; message?: string } | null;
  if (value?.code === "IMAGE_TASK_PENDING") return false;
  if (value?.status === 408 || value?.status === 504) return true;
  if (value?.status) return false;
  const network = networkErrorCode(error);
  return value?.name === "TimeoutError" || /\btimed out\b|\btimeout\b/i.test(value?.message ?? "")
    || network === "ETIMEDOUT" || network === "UND_ERR_CONNECT_TIMEOUT";
}

/** Read-only provider operations only, never a generation or upload request. */
export async function retryModelRead<T>(read: () => Promise<T>, options: { signal?: AbortSignal; deadline?: number } = {}) {
  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted();
    try {
      return await read();
    } catch (error) {
      options.signal?.throwIfAborted();
      const wait = Math.min(250 * 2 ** attempt, 2000);
      if (attempt >= modelReadRetries || !isModelReadTimeout(error) || (options.deadline !== undefined && Date.now() + wait >= options.deadline)) throw error;
      await pause(wait, undefined, { signal: options.signal });
    }
  }
}
