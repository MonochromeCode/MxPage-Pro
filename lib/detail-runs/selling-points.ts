import { z } from "zod";
import type { CommercePlan } from "./merchandising";

// Reasoning metadata, never additional text to paint. Old saved plans omit it.
export const sellingPointsSchema = z.array(z.object({
  id: z.string().min(1).max(60),
  buyerNeed: z.string().min(3).max(180),
  feature: z.string().min(3).max(220),
  benefit: z.string().min(3).max(220),
  basis: z.enum(["direct", "inferred"]),
  factIds: z.array(z.string()).min(1).max(8),
  claimBoundary: z.string().min(3).max(220),
})).min(1).max(6);
export const sellingPointIdsSchema = z.array(z.string()).max(3);

export function validateSellingPoints(plan: CommercePlan) {
  if (plan.version !== 3 || !plan.sellingPoints) return [];
  const issues: string[] = [];
  const points = plan.sellingPoints;
  if (new Set(points.map(p => p.id)).size !== points.length) issues.push("Selling-point IDs must be unique.");
  const normalize = (value: string) => value.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  for (const point of points) {
    if (point.factIds.some(id => !plan.evidence.some(e => e.id === id))) issues.push(`Selling point ${point.id} needs existing product evidence; inference is not a new fact.`);
    if (normalize(point.feature) === normalize(point.benefit)) issues.push(`Selling point ${point.id} repeats a feature as its benefit. Explain why that feature matters to this buyer in use.`);
  }
  for (const [index, section] of plan.sections.entries()) {
    const ids = section.sellingPointIds || [];
    if (ids.some(id => !points.some(p => p.id === id))) issues.push(`Unknown selling-point reference in section ${index + 1}.`);
    if (section.contentKind !== "specifications" && section.role !== "specifications" && !ids.length) issues.push(`Section ${index + 1} needs a purchase reason from sellingPoints; a new viewing angle is not a new benefit.`);
  }
  return issues;
}

export const productIdentityGuide = `PRODUCT IDENTITY BEFORE PACKAGING: Identify what the customer is buying and its supported intended use, not just the photographed container. A clearly labelled serum is a skincare product, not an empty bottle merely because only its packaging is visible; a book is not just its cover. Preserve the clear product type and labelled positioning in the description while distinguishing them from proven outcomes. Only classify packaging itself as the product when supplied context says empty packaging/container/design service. A label such as "抗皱精华液" can identify the type/intended skincare concern; it cannot establish clinical efficacy, ingredients, age range or a guaranteed wrinkle reduction. If one item in a set is unidentified, do not guess its contents or turn the whole set into empty packaging.`;
