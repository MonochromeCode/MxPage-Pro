import { createHash } from "node:crypto";

export type XhsPublishStatus = "idle" | "login_required" | "draft_ready" | "submitting" | "published" | "uncertain" | "failed";

export function xhsPublishFailureStatus(clickWasSent: boolean): XhsPublishStatus {
  return clickWasSent ? "uncertain" : "draft_ready";
}

export function normalizeXhsTopics(hashtags: string[]) {
  return [...new Set(hashtags.map(tag => tag.trim().replace(/^#+/, "").trim()).filter(Boolean))];
}

export function xhsPublishContentHash(title: string, caption: string, hashtags: string[]) {
  // Preserve existing publish records for content that was already submitted.
  const tags = hashtags.map(tag => "#" + tag.replace(/^#+/, "")).filter(tag => tag.length > 1).join(" ");
  const body = [caption.trim(), tags].filter(Boolean).join("\n\n");
  return createHash("sha256").update(JSON.stringify([title.trim(), body])).digest("hex");
}

export function isLocalXhsPublishRequest(host: string | null) {
  if (!host || /[@/\\?#]/.test(host)) return false;
  try {
    const hostname = new URL("http://" + host).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch { return false; }
}

export function isLocalXhsPublisherEnabled(runtime: string | undefined, loopback: string | undefined, webOptIn: string | undefined) {
  return runtime === "desktop" || (loopback === "1" && webOptIn === "1");
}
