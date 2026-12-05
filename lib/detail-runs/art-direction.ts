import { DETAIL_MAX, TOTAL_IMAGE_MAX } from "@/lib/utils/image-counts";
import { z } from "zod";
import { productionBriefSchema } from "./production-brief";
import { typesettingSchema } from "./typography";
import type { CommercePlan } from "./merchandising";

// Design mechanics distilled from the user's eleven references, not their claims,
// logos or products. Only the chosen recipe goes into an individual image request.
export const visualRecipes = {
  vivid_campaign: { label: "高对比品牌主视觉", categories: ["beauty", "food", "everyday"], direction: "One saturated brand hue against a pale field; an oversized off-axis product balances bold compact type. Use one confident graphic band or shape, crisp contact shadows and a single focal point. Commercial bands contain only supplied copy, never invented prices or gifts.", rhythm: "Bold identity opening → clean benefit split → tactile closeup → contextual scene → compact information ending." },
  airy_editorial: { label: "轻盈编辑式", categories: ["food", "beauty", "apparel", "everyday"], direction: "Generous warm-white space, precise dark type, a broad yellow or product-derived curved accent and diagonal product staging. Vary scale instead of decorating every gap. Do not turn repeated packshots into a claim about bundle quantity or invent flavor variants.", rhythm: "Airy opening → asymmetric feature explanation → full scene → closeup → aligned information." },
  cool_graphic: { label: "清透几何", categories: ["beauty", "electronics", "appliances"], direction: "Ice blue and white with one deeper blue geometric plane. Sculptural side light, an elliptical sweep and clean dark typography; product and type occupy separate strong zones. Shape accents describe motion and composition, never unsupported technical performance.", rhythm: "Sculptural hero → light diagram or visible detail → immersive scene → blue field with closeup → white information ending." },
  cobalt_impact: { label: "钴蓝冲击", categories: ["food", "electronics", "everyday"], direction: "Rich cobalt or a chosen saturated brand field, oversized white typography and one warm accent. Diagonal product placement, confident edge crops on secondary objects, sharp photographic highlights. No meaningless perimeter microtype, fake badges or decorative English.", rhythm: "High-energy hero → quieter editorial explanation → large detail → dark scene → high-contrast information strip." },
  monochrome_precision: { label: "黑白精密", categories: ["electronics", "appliances", "everyday"], direction: "Alternate charcoal, ivory and a restrained warm accent. Large sculptural product photography, controlled rim light, visible surface texture, thin diagram rules and carefully aligned labels. Cream information panels counterbalance dark photographic panels; avoid an all-white catalog or neon sci-fi cliches.", rhythm: "Dark product statement → ivory feature overview → dark macro → contextual scene → bright practical information." },
  cocoa_playful: { label: "暖调食欲", categories: ["food", "everyday"], direction: "Cocoa and cream or colors sampled from the food, rounded substantial type, tactile food photography and broad wave transitions. Use appetizing texture, natural shadows and small original line accents. Only show ingredients, cut surfaces and contents supported by the supplied material; no copied mascots or GIF labels.", rhythm: "Appetizing opening → tactile closeup → benefit grouping → serving scene → supported ingredients → options or practical ending." },
  botanical_glass: { label: "植萃通透", categories: ["beauty", "home", "everyday"], direction: "Sage, warm white and deep olive; translucent glass curves, soft leaf-shaped shadows and generous editorial spacing. Macro material accents frame the real pack without changing it. Botanical shapes are atmosphere, not claims about ingredients. Do not place identifiable plants beside an unverified ingredient claim.", rhythm: "Airy pack portrait → warm human context → translucent material closeup → quiet explanation → use scene → product archive." },
  aqua_tactile: { label: "水感质地", categories: ["beauty", "appliances", "everyday"], direction: "Pale aqua, white and clear dark sans typography. Alternate close product photography, real usage gestures and tactile texture details. Abstract translucent forms can create depth; foam, liquid consistency, mechanisms and test diagrams require source support.", rhythm: "Fresh hero → need/benefit group → supported texture or surface macro → use demonstration → clear product information." },
  navy_premium: { label: "深蓝精致", categories: ["beauty", "electronics", "appliances"], direction: "Midnight blue, silver-white and fine warm accents. Architectural glass planes, directional reflections, elegant Chinese headline type and precise smaller labels. Use light/dark alternation; never fabricate laboratory certificates, patents, before/after evidence or numerical performance.", rhythm: "Dark dimensional statement → light explanation → dramatic macro → photographic scene → structured white ending." },
  mineral_editorial: { label: "矿物暖奢", categories: ["beauty", "home", "apparel"], direction: "Sand, ivory, dark brown and terracotta accents. Ground the real product on tactile stone or a category-appropriate set; large softbox light, fine tonal gradients and controlled cast shadows. Elegant, spacious type surrounds the subject; oversized metrics are allowed only when explicitly supplied, otherwise use short supported words.", rhythm: "Warm material hero → spare editorial explanation → texture closeup → human/room context → quiet information ending." },
  lifestyle_editorial: { label: "生活方式叙事", categories: ["apparel", "home", "appliances", "everyday"], direction: "A coherent real environment, natural directional light and the product's color family. Alternate wide human-scale imagery with tactile closeups and concise editorial type. Keep the same garment/SKU, avoid invented dimensions or model measurements and preserve visible construction.", rhythm: "Aspirational full scene → useful product view → surface/construction macro → second context → practical selection details." },
} as const;
const recipeKeys = Object.keys(visualRecipes) as [keyof typeof visualRecipes, ...(keyof typeof visualRecipes)[]];
export const viewpointSchema = z.enum(["front", "three_quarter", "side", "top_down", "rear", "macro"]);
const typographySchema = z.object({
  fontCharacter: z.string().min(5).max(250),
  layout: z.string().min(5).max(300),
  emphasis: z.string().min(5).max(250),
  decoration: z.string().min(5).max(300),
});
const detailSeamsSchema = z.array(z.object({
  fromSectionId: z.string().min(1),
  toSectionId: z.string().min(1),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
})).max(DETAIL_MAX - 1);
export const artDirectionSchema = z.object({
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  layoutVersion: z.literal(1).optional(),
  viewVersion: z.literal(1).optional(),
  detailSeams: detailSeamsSchema.optional(),
  recipeId: z.enum(recipeKeys).nullable(),
  concept: z.string().min(5).max(300),
  rationale: z.string().min(10).max(500),
  palette: z.array(z.string().min(1).max(80)).min(2).max(5),
  headlineStyle: z.string().min(10).max(250),
  bodyStyle: z.string().min(10).max(250),
  motif: z.string().min(10).max(300),
  lighting: z.string().min(10).max(300),
  sections: z.array(z.object({
    sectionId: z.string().min(1),
    title: z.string().min(2).max(80).optional(),
    task: z.string().min(5).max(300).optional(),
    composition: z.string().min(2).max(100),
    density: z.enum(["airy", "balanced", "informative"]),
    productScale: z.enum(["environmental", "dominant", "macro"]),
    subjectPlacement: z.string().min(10).max(350),
    camera: z.string().min(10).max(300),
    viewpoint: viewpointSchema.optional(),
    background: z.string().min(10).max(400),
    lighting: z.string().min(10).max(300),
    graphicDevice: z.string().min(5).max(300).nullable(),
    typography: typographySchema.nullable().optional(),
    expression: z.enum(["photo", "annotation", "statement", "information"]).optional(),
    expressionReason: z.string().min(5).max(350).optional(),
    compositionBrief: z.string().min(15).max(700).optional(),
    production: productionBriefSchema.optional(),
    requirementIds: z.array(z.string()).optional(),
    referenceUses: z.array(z.object({ id: z.string(), purpose: z.enum(["photography", "palette", "layout"]) })).max(2).optional(),
    textBlocks: z.array(z.object({
      text: z.string().min(1).max(500),
      role: z.enum(["headline", "support", "label"]),
      placement: z.string().min(5).max(200),
      size: z.enum(["display", "subhead", "body"]),
      color: z.string().min(1).max(80),
      origin: z.enum(["ai", "user_required"]).optional(),
      typesetting: typesettingSchema.nullable().optional(),
    })).max(6),
    continuity: z.string().min(10).max(350),
  })).min(7).max(TOTAL_IMAGE_MAX),
});
// Saved V1/V2 storyboards still parse unchanged. Newly designed sets must supply
// a per-frame type composition and one shared color per actual detail junction.
export const currentArtDirectionSchema = artDirectionSchema.extend({
  version: z.literal(2), layoutVersion: z.literal(1), viewVersion: z.literal(1), detailSeams: detailSeamsSchema,
  sections: z.array(artDirectionSchema.shape.sections.element.extend({ typography: typographySchema, viewpoint: viewpointSchema, graphicDevice: z.string().min(5).max(300) })).min(7).max(TOTAL_IMAGE_MAX),
});
export type ArtDirection = z.infer<typeof artDirectionSchema>;
export type ArtSection = ArtDirection["sections"][number];

// The designer, image prompt and both reviews must share the same boundary.
export const productViewRules = `PRODUCT VIEW BOUNDARY: Preserve product identity and construction, not the source camera pose. Actively plan multiple photographic viewpoints: frontal identity, three-quarter depth, side silhouette, overhead arrangement and close detail. A three-quarter view is a real oblique camera view, not merely an in-plane rotation or a compulsory near-frontal shot. Change camera height, azimuth and distance purposefully. Plausible perspective extrapolation of the existing exterior is allowed; it is illustrative photography, not evidence of unseen features.
Use supplied multi-view photos when available. With a single photo, preserve recognizable proportions, labels, visible controls and garment construction while allowing dimensional views, natural drape and staging. Do not add invented rear prints, ports, switches, seams, inner layers, mechanisms or accessories. If a requested angle would require a specific unknown feature, choose a different oblique/overhead crop or keep that feature out of view; retain the frame and its task. Rear feature studies and cutaways require actual supporting material. Never replace all shots with the same front pose.
Review actual contradictions or an explicit fabricated feature, not an angle term alone. "Might reveal an unseen side" is not a factual defect. Modest camera deviation is not a failed composition if the intended information, dimensionality and focal hierarchy remain effective.`;

const normalizeCopy = (text: string) => text.replace(/\s/gu, "");
export function validateArtDirection(direction: ArtDirection, sections: Array<{ id: string; kind: string; copy: string }>) {
  const issues: string[] = [];
  const ids = direction.sections.map(s => s.sectionId);
  if (ids.length !== sections.length || new Set(ids).size !== ids.length || sections.some(s => !ids.includes(s.id))) issues.push("Supply each section ID exactly once; no missing, duplicate or unknown sections.");
  for (const s of direction.sections) {
    if (direction.version === 2 && (!s.title || !s.task)) issues.push(`Provide the final title and photographic/information task for ${s.sectionId}.`);
    const source = sections.find(p => p.id === s.sectionId);
    if (direction.version === 1 && source && normalizeCopy(s.textBlocks.map(b => b.text).join("")) !== normalizeCopy(source.copy)) issues.push(`Preserve exact copy in order for ${s.sectionId}; no added or omitted wording.`);
    if (direction.version === 2 && /封面(?:中央)?印有|边缘清晰可见|中文与字母并置|可见印字|参数未知|品质之选/.test(s.textBlocks.map(b => b.text).join(""))) issues.push(`Replace audit narration/filler with useful customer copy or a text-free photograph in ${s.sectionId}.`);
    if (s.textBlocks.filter(b => b.role === "headline").length > 1) issues.push(`Use one headline at most in ${s.sectionId}.`);
    if (s.textBlocks.some(b => b.role === "headline" && b.size === "body")) issues.push(`The headline cannot use body size in ${s.sectionId}.`);
  }
  for (const kind of ["HERO", "DETAIL"]) {
    const group = sections.filter(s => s.kind === kind).flatMap(s => direction.sections.filter(a => a.sectionId === s.id));
    if (group.length >= 3 && new Set(group.map(s => s.composition)).size < 3) issues.push(`Use at least three ${kind} compositions, not repeated product posters.`);
    if (group.length >= 3 && new Set(group.map(s => s.productScale)).size < 2) issues.push(`Vary product scale across ${kind} images.`);
    if (direction.viewVersion === 1 && group.length >= 3 && new Set(group.map(s => s.viewpoint)).size < 2) issues.push(`Vary actual camera viewpoints across ${kind}; changing only background or rotating the same photo is insufficient.`);
    if (kind === "DETAIL" && group.some((s, i) => i > 0 && [s.composition, s.productScale, s.density].join() === [group[i - 1].composition, group[i - 1].productScale, group[i - 1].density].join())) issues.push("Adjacent detail panels need a change in composition, scale or density.");
  }
  if (direction.viewVersion === 1 && (direction.sections.some(s => !s.viewpoint) || new Set(direction.sections.map(s => s.viewpoint)).size < 3)) issues.push("Plan at least three actual camera viewpoints across the complete set.");
  if (direction.layoutVersion === 1) {
    if (direction.sections.some(s => !s.typography)) issues.push("请为每张图补齐文字编排方案：字形、组合、重点与装饰；无文案画面请说明无字设计。");
    const details = sections.filter(s => s.kind === "DETAIL");
    const seams = direction.detailSeams || [];
    if (seams.length !== Math.max(0, details.length - 1) || details.slice(1).some((s, i) => seams.filter(seam => seam.fromSectionId === details[i].id && seam.toSectionId === s.id).length !== 1)) {
      issues.push("请按详情图顺序，为每一对相邻详情图设置且仅设置一个共享接缝色；头图不参与衔接。");
    }
  }
  return issues;
}

export function detailSeamsFor(direction: ArtDirection | undefined, sectionId: string) {
  const seams = direction?.layoutVersion === 1 ? direction.detailSeams || [] : [];
  return { incoming: seams.find(s => s.toSectionId === sectionId), outgoing: seams.find(s => s.fromSectionId === sectionId) };
}

export function compileArtPrompt(plan: CommercePlan, section: CommercePlan["sections"][number], direction: ArtDirection, art: ArtSection) {
  const recipe = direction.recipeId ? visualRecipes[direction.recipeId] : { label: "自由视觉设计", direction: "" };
  const seams = section.kind === "DETAIL" ? detailSeamsFor(direction, art.sectionId) : { incoming: undefined, outgoing: undefined };
  const scale = { environmental: "Place the product naturally within a believable environment; it must still be recognizable.", dominant: "Let the product own roughly 55–75% of the visual field, balancing rather than obscuring the headline.", macro: "Use an intentional close crop of a source-visible feature; do not force the full product into this frame or invent hidden geometry." }[art.productScale];
  return [
    `MXPAGE ART DIRECTION v${direction.version} | ${section.kind === "HERO" ? "1:1 purchase-gallery image" : "3:4 edge-to-edge detail-page panel"}. Create the finished artwork, not a mockup or design board.`,
    `CONCEPT: ${direction.concept}. Audience: ${plan.audience}. Positioning: ${plan.positioning}.`,
    `VISUAL LANGUAGE: ${recipe.label}.${direction.version === 1 ? ` ${recipe.direction}` : " Execute the specific art direction below; the recipe name is not a separate template."}`,
    `PALETTE: ${direction.palette.join("; ")}. HEADLINE STYLE: ${direction.headlineStyle}. SUPPORT TYPE: ${direction.bodyStyle}.`,
    `CAMPAIGN MATERIAL / MOTIF: ${direction.motif}. SHARED LIGHT: ${direction.lighting}.`,
    `THIS FRAME: ${art.composition}, ${art.density} density. Subject: ${art.subjectPlacement} ${scale}`,
    `CAMERA: ${art.camera}. SET: ${art.background}. LIGHT / SHADOW: ${art.lighting}. GRAPHIC DEVICE: ${art.graphicDevice}.`,
    ...(art.viewpoint ? [`VIEWPOINT: ${art.viewpoint}. Execute this camera relation as described, not the source photo pose repeated with a new background.`] : []),
    ...(art.typography ? [`INTEGRATED TYPE DESIGN (directions, not extra copy): Letterform: ${art.typography.fontCharacter}. Composition: ${art.typography.layout}. Exact-word emphasis: ${art.typography.emphasis}. Supporting decoration: ${art.typography.decoration}. Render the lettering and its supporting shapes as one designed composition with the product, never a generic text overlay.`] : []),
    `INFORMATION GOAL (not visible text): ${section.objective}. Buyer question: ${section.buyerQuestion}.`,
    `SUPPORTED FACTS ONLY (not copy): ${plan.evidence.filter(e => section.factIds.includes(e.id)).map(e => e.claim).join("; ")}.`,
    "EXACT FINAL VISIBLE COPY — render each block once, in order. Original package printing stays unchanged. All other fields are directions, not text to print:",
    ...art.textBlocks.map((b, i) => `${i + 1}. ${JSON.stringify(b.text)} — ${b.role}, ${b.size} scale, ${b.color}; ${b.placement}.`),
    ...(art.textBlocks.length ? [] : ["No added promotional text."]),
    direction.layoutVersion === 1 ? "TYPE HIERARCHY: Use the planned letterforms, intentional line grouping and size/weight/color contrast; headline size follows the composition, not a uniform preset. Make the main message readable at thumbnail size, secondary copy readable at 375px (body usually 14–17px equivalent). Keep all exact wording legible, with comfortable edge clearance. Decorative shapes support the text; never cover product features, counterfeit a badge or add words. Do not apply the same plain font and identical title block to every frame." : "TYPE SCALE at 375px mobile width: display 30–46px; subhead 19–24px; body 14–17px, scaled proportionally to output. A display headline has character height about 8–12% of the canvas width (roughly 82–125px on a 1024px canvas), not a small caption. Split a long headline across two deliberate lines instead of shrinking it. Strong figure/ground contrast; precise line breaks and alignment. Keep text inside a 6% safe inset; no text over busy edges or product labels.",
    `CONTINUITY: ${art.continuity}. ${section.kind === "DETAIL" ? "Fill the canvas to all edges; continue the visual rhythm without outer borders or a repeated header/footer." : "Self-contained thumbnail-readable image; no phone or marketplace UI."}`,
    ...(seams.incoming ? [`TOP JOIN COLOR: ${seams.incoming.color.toUpperCase()}. This exact color is shared with the preceding detail panel's bottom.`] : []),
    ...(seams.outgoing ? [`BOTTOM JOIN COLOR: ${seams.outgoing.color.toUpperCase()}. This exact color is shared with the following detail panel's top.`] : []),
    ...(seams.incoming || seams.outgoing ? ["JOIN EXECUTION: The specified full-width terminal 2% edge settles into the shared flat color; blend the scene into it farther inside the artwork. No separator strip, border, gap, edge text, hard shadow or cut-off object at the join. Change colors and lighting inside the panel, never abruptly at the cut. The rest of the panel can remain photographic and richly composed. Shared join colors override vague background/continuity wording; do not print color codes or section IDs."] : []),
    "Product fidelity: original product inputs lock SKU, shape, parts, packaging color and printed labels, not the source photo's backdrop. Re-stage and re-light convincingly. Props and abstract materials are art direction, never new product facts. Do not invent claims, offers, badges, decorative wording or unprovided variants.",
    ...(direction.version === 2 ? [productViewRules] : []),
  ].join("\n");
}

export const artReviewCriteria = z.object({ hierarchy: z.boolean(), composition: z.boolean(), lighting: z.boolean(), typography: z.boolean() });
export type ArtReview = Omit<z.infer<typeof artReviewCriteria>, "typography"> & { typography: boolean | "not_applicable"; referenceStyle?: boolean; distinctness?: boolean; continuity?: boolean };
