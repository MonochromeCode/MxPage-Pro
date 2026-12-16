import type { CreativeStrategy, PageDirection, ProductBrief } from "./contracts";
import { isUnpublishableClaim, needsCopyRewrite, publishableImageCopy } from "@/lib/ai/prompts/image-copy";
import { directionIssues } from "./prompts";

type Page = CreativeStrategy["pages"][number];

export function declarativePageHeading(page: Page, brief: ProductBrief) {
  return publishableImageCopy(page.conclusion) ||
    brief.facts.find(fact => page.factIds.includes(fact.id) && fact.label.trim() &&
      !needsCopyRewrite(fact.label) && !needsCopyRewrite(fact.value))?.label ||
    publishableImageCopy(brief.identity) || "商品展示";
}

export function declarativeDirection(direction: PageDirection, page: Page, brief: ProductBrief): PageDirection {
  if (!direction.copyBlocks?.some(block => needsCopyRewrite(block.text))) return direction;
  const copyBlocks = direction.copyBlocks.flatMap(block => {
    if (!needsCopyRewrite(block.text)) return [block];
    const retained = publishableImageCopy(block.text);
    if (retained) return [{ ...block, text: retained }];
    if (block.role === "headline") {
      const factIds = brief.facts.filter(fact => block.factIds.includes(fact.id) || page.factIds.includes(fact.id)).map(fact => fact.id);
      const headings = [declarativePageHeading(page, brief), declarativePageHeading({ ...page, conclusion: "", factIds }, brief), "商品展示"];
      const text = headings.find(text => !directionIssues({ ...direction, textBlocks: [], copyBlocks: [{ ...block, text, factIds }] }, brief).length);
      return text ? [{ ...block, text, factIds }] : [];
    }
    if (isUnpublishableClaim(block.text)) return [];
    const facts = brief.facts.filter(fact => block.factIds.includes(fact.id) && fact.value.trim() && !needsCopyRewrite(fact.value));
    return facts.length ? [{ ...block, text: facts.map(fact => fact.value).join("；") }] : [];
  });
  const ids = new Set(copyBlocks.map(block => block.id));
  const contentUnits = direction.contentUnits?.flatMap(unit => {
    const textBlockIds = unit.textBlockIds.filter(id => ids.has(id));
    return textBlockIds.length ? [{ ...unit, textBlockIds }] : [];
  });
  return { ...direction, copyBlocks, contentUnits };
}
