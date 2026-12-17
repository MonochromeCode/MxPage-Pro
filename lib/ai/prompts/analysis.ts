import type { ProductAsset } from "@prisma/client";

const requiredJsonShape = `{
  "productName": "string",
  "category": "string",
  "subcategory": "string",
  "material": "string",
  "color": "string",
  "styleTags": ["string"],
  "targetAudience": ["string"],
  "usageScenarios": ["string"],
  "coreSellingPoints": ["string"],
  "differentiationPoints": ["string"],
  "userConcerns": ["string"],
  "recommendedFocusPoints": ["string"],
  "additionalInformation": "string",
  "suggestedSectionPlan": [
    {
      "type": "hero | selling_points | scenario | detail_closeup | specs | material | comparison | gift_scene | brand_trust | summary",
      "title": "string",
      "goal": "string"
    }
  ]
}`;

const supportedSectionTypes = [
  "hero",
  "selling_points",
  "scenario",
  "detail_closeup",
  "specs",
  "material",
  "comparison",
  "gift_scene",
  "brand_trust",
  "summary",
].join(", ");

export function buildProductAnalysisPrompt(assets: ProductAsset[]) {
  const assetSummary = assets
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(
      (asset, index) =>
        `${index + 1}. type=${asset.type}; file=${asset.fileName}; isMain=${asset.isMain ? "yes" : "no"}`,
    )
    .join("\n");

  return [
    "You are a senior e-commerce product strategist and detail-page planner.",
    "Analyze the provided product images and asset hints, then return one strict JSON object only. The main image is the factual source of truth for what the product actually is.",
    "Do not output markdown, code fences, explanations, comments, or extra keys.",
    "All copy values should be written in Simplified Chinese.",
    "If an attribute is not clearly supported by the product images, leave the scalar field empty or use an empty array. Put only the specific item that needs confirmation into additionalInformation. Never invent a model, material, size, capacity, power, accessory, claim, or usage condition. Do not misclassify the product by overfitting to props, rulers, labels, packaging, or background objects.",
    "Write concise product facts directly. Do not start a value with phrases such as 外盒标注、图片底部标注、图片中可见、从图中可见 or 包装上写着. Keep source evidence implicit in the corresponding image.",
    "",
    "Available assets:",
    assetSummary || "No uploaded assets.",
    "",
    "Required rules:",
    "1. Every required key must exist.",
    "2. Every array field must be an array of short Chinese strings.",
    "3. suggestedSectionPlan must contain at least 6 sections.",
    `4. suggestedSectionPlan.type must be one of: ${supportedSectionTypes}.`,
    "5. Focus on e-commerce conversion, visual hierarchy, and section planning, but every section must fit the real product category and mechanics shown in the main image.",
    "6. First identify the exact product object, its category, visual structure, count of repeated parts, operation/mechanism, and what it must never be mistaken for. Put this into additionalInformation.",
    "7. For puzzle cubes / speed cubes / Rubik-like cubes, explicitly capture: cube order such as 3x3x3 if visible, six colored faces, corner/edge/center pieces, twistable layers, seams, tile/sticker style, size if inferable, target users, and avoid treating it as a sticker craft, ruler, storage box, electronics product, or generic block.",
    "8. additionalInformation must summarize important extra facts for generation, especially product dimensions if visible or inferable. Include placeholders for unknown but required facts: size, weight/capacity/power, compatible specifications, package contents, usage constraints, and safety notes.",
    "",
    "Return exactly this JSON shape:",
    requiredJsonShape,
  ].join("\n");
}
