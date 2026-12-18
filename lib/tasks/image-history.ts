import type { ApiUsageEntry } from "@/lib/monitor/api-usage";
import { canRecoverImage } from "@/lib/detail-runs/v4-image-recovery";

export type ImageHistorySection = { id: string; title: string; currentImageAssetId: string | null; currentImageAsset?: { createdAt: Date } | null };
type Run = { id: string; status: string; leaseUntil: Date | null; checkpoint: unknown };
type Task = { id: string; sectionId: string | null; status: string; startedAt: Date | null; createdAt: Date; updatedAt: Date; outputPayload: unknown };
type Asset = { id: string; sectionId: string | null; metadata: unknown };
const record = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
type RecoveryState = "saved" | "local" | "query" | "receipt_only" | "uncertain" | "prepared" | "running" | "failed" | "unknown";
type Attempt = { id: string; source: "V4" | "V5" | "single"; timestamp: string | null; state: RecoveryState; hasReceipt: boolean; current: boolean };

export function buildImageHistory(projectId: string, sections: ImageHistorySection[], entries: ApiUsageEntry[], runs: Run[] = [], tasks: Task[] = [], assets: Asset[] = [], now = Date.now()) {
  const attemptsBySection = new Map(sections.map(section => [section.id, [] as Attempt[]]));
  const currentAssets = new Map(sections.map(section => [section.id, section.currentImageAssetId]));
  const assetsById = new Map(assets.map(asset => [asset.id, asset]));
  function belongsToRequest(assetId: string | undefined, sectionId: string, runId: string, requestId: unknown) {
    if (typeof requestId !== "string" || !assetId) return false;
    const asset = assetsById.get(assetId), metadata = record(asset?.metadata);
    return asset?.sectionId === sectionId && metadata.runId === runId && metadata.requestId === requestId;
  }
  for (const run of runs) {
    const checkpoint = record(run.checkpoint);
    if (checkpoint.workflowVersion !== 4 && checkpoint.workflowVersion !== 5) continue;
    const v5 = checkpoint.workflowVersion === 5;
    const images = new Map((Array.isArray(checkpoint.images) ? checkpoint.images : []).map(value => {
      const image = record(value);
      return [image.sectionId, image] as const;
    }));
    for (const [key, value] of Object.entries(record(checkpoint.requests))) {
      const match = (v5 ? /^GENERATE:([^:]+):(\d+)$/ : /^GENERATE:([^:]+)$/).exec(key);
      const attempts = match && attemptsBySection.get(match[1]);
      if (!match || !attempts) continue;
      const sectionId = match[1], request = record(value), image = images.get(sectionId);
      if (typeof request.state !== "string") continue;
      const sameAttempt = image && (!v5 || Number(match[2]) === (image.correctionCount ?? 0));
      const rawMatches = sameAttempt && v5 && belongsToRequest(image.rawAssetId, sectionId, run.id, request.requestId);
      const finalMetadata = record(assetsById.get(image?.assetId)?.metadata);
      const finalMatches = sameAttempt && (v5
        ? rawMatches && (image.assetId === image.rawAssetId || (finalMetadata.runId === run.id && finalMetadata.rawAssetId === image.rawAssetId))
        : belongsToRequest(image.assetId, sectionId, run.id, request.requestId));
      const assetId = finalMatches && request.state === "completed" && typeof image.assetId === "string" ? image.assetId : null;
      const hasReceipt = Boolean(request.resultSource || request.upstreamTask?.id);
      const running = run.status === "RUNNING" && (run.leaseUntil?.getTime() ?? 0) > now && request.state === "running";
      const state: RecoveryState = assetId ? "saved" : running ? "running"
        : rawMatches && request.state === "completed" ? "local"
        : request.state === "completed" || request.state === "reconciled" ? "unknown"
        : canRecoverImage(request) ? sameAttempt ? "query" : "receipt_only"
        : request.state === "unsubmitted" ? "prepared"
        : request.state === "uncertain" || request.state === "running" ? "uncertain"
        : ["failed", "rejected"].includes(request.state) ? "failed" : "unknown";
      const timing = record(record(checkpoint.requestTimings)[key]);
      attempts.push({ id: `${run.id}:${key}`, source: v5 ? "V5" : "V4", timestamp: timestamp(timing.firstStartedAt) ?? timestamp(timing.startedAt), state, hasReceipt, current: !!assetId && currentAssets.get(sectionId) === assetId });
    }
  }
  for (const task of tasks) {
    if (!task.sectionId) continue;
    const output = record(task.outputPayload);
    const assetId = typeof output.imageAssetId === "string" ? output.imageAssetId : null;
    const receipt = record(output.upstreamImageTask), hasReceipt = typeof receipt.id === "string" && !!receipt.id;
    const state: RecoveryState = assetId ? "saved"
      : ["RUNNING", "PENDING"].includes(task.status) && now - task.updatedAt.getTime() <= 30 * 60_000 && (output.imagePhase === "submitted" || hasReceipt) ? "running"
      : hasReceipt && receipt.status !== "failed" ? output.imageRecovery ? "query" : "receipt_only"
      : output.imageOutcome === "uncertain" || output.imagePhase === "submitted" && !output.imageOutcome ? "uncertain"
      : output.imagePhase === "prepared" ? "prepared"
      : output.imageOutcome === "failed" ? "failed" : "unknown";
    attemptsBySection.get(task.sectionId)?.push({ id: task.id, source: "single", timestamp: (task.startedAt ?? task.createdAt).toISOString(), state, hasReceipt, current: !!assetId && currentAssets.get(task.sectionId) === assetId });
  }
  const callsBySection = new Map<string, ApiUsageEntry[]>();
  for (const entry of entries) {
    if (entry.projectId !== projectId || !entry.sectionId || !attemptsBySection.has(entry.sectionId)
      || !["image_generation", "image_edit", "google_generate_content"].includes(entry.category)) continue;
    const calls = callsBySection.get(entry.sectionId);
    if (calls) calls.push(entry);
    else callsBySection.set(entry.sectionId, [entry]);
  }
  return sections.map(section => ({
    sectionId: section.id, title: section.title, saved: !!section.currentImageAssetId,
    savedAt: section.currentImageAsset?.createdAt.toISOString() ?? null,
    attempts: (attemptsBySection.get(section.id) ?? []).sort((a, b) => (a.timestamp ?? "").localeCompare(b.timestamp ?? "")),
    href: `/projects/${encodeURIComponent(projectId)}/editor?edit=${encodeURIComponent(section.id)}`,
    calls: (callsBySection.get(section.id) ?? [])
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)).map(entry => ({
        id: entry.id, timestamp: entry.timestamp, model: entry.model,
        success: entry.success, statusCode: entry.statusCode, durationMs: entry.durationMs,
        costUsd: entry.actualCostUsd ?? entry.billing?.costUsd ?? null,
        costSource: entry.actualCostUsd != null ? "provider" : entry.billing?.source ?? "unknown",
      })),
  }));
}
export type ImageHistory = ReturnType<typeof buildImageHistory>;
