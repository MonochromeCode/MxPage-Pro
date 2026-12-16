import type { CreativeStrategy, PageDirection, ProductBrief } from "./contracts";
import type { SourceView } from "./product-identity";

export function pageProductReferenceIds(
  ids: string[], views: SourceView[], page: CreativeStrategy["pages"][number],
  direction: PageDirection, facts: ProductBrief["facts"],
) {
  const factIds = new Set([...page.factIds, ...(direction.copyBlocks ?? []).flatMap(block => block.factIds),
    ...(direction.contentUnits ?? []).flatMap(unit => unit.factIds)]);
  const evidence = new Set(facts.filter(fact => factIds.has(fact.id)).map(fact => fact.sourceId));
  const hasView = (id: string, allowed: SourceView["views"]) =>
    views.find(view => view.assetId === id)?.views.some(view => allowed.includes(view));
  const anchor = ids.find(id => hasView(id, ["front", "perspective"])) ?? ids[0];
  const closeUp = page.visualType === "macro" || page.visualType === "steps";
  const targeted = ids.filter(id => evidence.has(id) && (closeUp || !hasView(id, ["detail"])));
  const direct = closeUp ? targeted.find(id => hasView(id, ["detail"])) ?? targeted[0] : anchor;
  const context = ids.find(id => id !== anchor && hasView(id, ["side", "back", "top", "perspective", "front"]));
  if (!ids.some(id => hasView(id, ["front", "side", "back", "top", "perspective", "detail"]))) return ids.slice(0, 3);
  return [...new Set([direct, anchor, ...targeted, context].filter((id): id is string => Boolean(id)))].slice(0, 3);
}

// Research pictures remain available to planning; their different products must
// not become image-generation identity references in newly compiled directions.
export function generationStyleIds(direction: PageDirection, externalIds: string[], approvedSampleId?: string) {
  const ids = direction.referencePolicy === "product-and-approved-sample" ? [] : externalIds;
  return [...ids, ...(approvedSampleId ? [approvedSampleId] : [])];
}
