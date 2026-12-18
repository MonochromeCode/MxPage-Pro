import { createHash } from "node:crypto";

export type XhsPublishStatus = "idle" | "login_required" | "draft_ready" | "submitting" | "published" | "uncertain" | "failed";

export function xhsPublishFailureStatus(clickWasSent: boolean): XhsPublishStatus {
  return clickWasSent ? "uncertain" : "draft_ready";
}

export function buildXhsPublishBody(caption: string, hashtags: string[]) {
  const tags = hashtags.map(tag => "#" + tag.replace(/^#+/, "")).filter(tag => tag.length > 1);
  return [caption.trim(), tags.join(" ")].filter(Boolean).join("\n\n");
}

export function xhsPublishContentHash(title: string, caption: string, hashtags: string[]) {
  return createHash("sha256").update(JSON.stringify([title.trim(), buildXhsPublishBody(caption, hashtags)])).digest("hex");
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
