import { z } from "zod";

// Sizes are measured on a 375px-wide preview, then scaled with the image.
// Optional on stored blocks so earlier checkpoints remain resumable.
export const typesettingSchema = z.object({
  lines: z.array(z.string().min(1).max(500)).min(1).max(12),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100),
  fontSize: z.number().min(11).max(72),
  weight: z.enum(["regular", "medium", "semibold", "bold"]),
  lineHeight: z.number().min(1).max(2),
  align: z.enum(["left", "center", "right"]),
});

type TypeBlock = { text: string; role: string; size: string; typesetting?: z.infer<typeof typesettingSchema> | null };
const words = (value: string) => value.replace(/\s/gu, "");

export function validateTypesetting(blocks: TypeBlock[], kind: string, sectionId: string) {
  const issues: string[] = [];
  for (const [index, block] of blocks.entries()) {
    const type = block.typesetting;
    if (!type) continue;
    const prefix = `Typesetting ${sectionId} block ${index}: `;
    if (words(type.lines.join("")) !== words(block.text)) issues.push(prefix + "line breaks must preserve exact text, punctuation, numbers and units; update lines whenever copy changes.");
    if (type.x + type.width > 100.01) issues.push(prefix + "text box extends beyond the right canvas edge.");
    const canvasHeight = kind === "HERO" ? 375 : 500;
    if (type.y + type.lines.length * type.fontSize * type.lineHeight / canvasHeight * 100 > 100.01) issues.push(prefix + "text lines extend beyond the bottom canvas edge; move or reflow, never delete supplied information.");
  }
  return issues;
}

export function typeRenderingInstructions(kind: string, specification: boolean) {
  return `TYPESETTING EXECUTION (instructions, never visible copy): Coordinates x/y/width are percentages of the canvas; x/y anchor the TOP LEFT of each text box. fontSize is in pixels on a 375px-wide ${kind === "HERO" ? "375px-high" : "500px-high"} preview; scale proportionally to output width. Follow each block's typesetting.lines and alignment; these repeat the SAME exact text, not additional copy. Detailed block typesetting wins over vague prose about placement. If legacy blocks omit typesetting, use their placement and the hierarchy below.
Keep one dominant reading entry, with headline normally 28-40px, support 14-17px and local labels 12-14px at 375px preview. Short focal words/numerals may be larger; an entire sentence must not be inflated to fill the width. Honor the specified letterform family: a medium editorial serif must not become a chunky geometric black face. Preserve open counters and the chosen stroke contrast. Prefer medium/semibold Chinese headlines and regular supporting type; bold is selective, not every line. Aim for headline/support contrast around 2:1, clear 1.1-1.2 headline leading and 1.4-1.6 body leading. Respect the designed block scale when it deliberately differs and remains readable. Keep 5-8% comfortable lateral insets and at least one body-line gap between separate groups. Use shared alignment rails and calm contrast behind text; do not place small copy across busy product textures.
Break Chinese headlines by meaning into balanced short lines, usually 4-9 characters per line, without a single-character orphan or a punctuation mark at line start. Never stretch/squeeze glyphs, add tracking between every Chinese character, or separate a number from its unit. Do not add English, fake logos, badges or labels as decoration. One understated accent can emphasize existing words; no giant gold swoosh or repeated ornamental rule across every page.
${specification ? "PARAMETER TABLE: Treat all verified rows as a coherent table, not several competing display headlines. Use a stable label/value column split, regular labels and medium values at comparable 14-17px sizes, aligned baselines and even row spacing. Include every supplied row and size-chart cell. Use subtle rules or alternating space, with a secondary product image. Do not enlarge sparse rows into poster slogans or duplicate the values in a separate callout." : "Vary text composition with the photograph: a cover's compact two-line benefit cluster, local annotation beside its proof, or a compact information rail. DETAIL sections belong to one scrolling story; do not restart each with an identical oversized header. Rich commercial content means a dominant idea and useful supporting groups, not scattered equal-weight text."}`;
}
