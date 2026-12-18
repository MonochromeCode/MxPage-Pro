type Image = { sectionId: string; assetId?: string; state?: string; correctionCount?: number };
type Section = { id: string; currentImageAssetId: string | null };
type Receipt = { resultSource?: unknown; upstreamTask?: { id?: string; status?: string } | null };

export function canRecoverImage(request?: Receipt) {
  return Boolean(request?.resultSource || (request?.upstreamTask?.id && request.upstreamTask.status !== "failed"));
}

export function v4ImageNeedsSingleRetry(image: Image, request?: Receipt) {
  return !image.assetId && ["uncertain", "generating"].includes(image.state ?? "")
    && (image.correctionCount ?? 0) >= 1 && !canRecoverImage(request);
}

// Project the current saved images without rewriting the original request ledger.
export function withSavedV4Images<T extends Image>(images: T[], sections: readonly Section[]) {
  const selected = new Map(sections.map(section => [section.id, section.currentImageAssetId]));
  if (selected.size !== images.length || new Set(images.map(image => image.sectionId)).size !== images.length
    || images.some(image => !selected.has(image.sectionId))) return images;
  return images.map(image => {
    const assetId = selected.get(image.sectionId);
    return !image.assetId && assetId ? { ...image, assetId, state: "generated" as const } : image;
  });
}
