import { z } from "zod";

const fraction = z.number().min(0).max(1);
export const sourceRegionSchema = z.object({
  x: fraction, y: fraction, width: fraction.min(0.005), height: fraction.min(0.005),
}).refine(region => region.x + region.width <= 1.000000001 && region.y + region.height <= 1.000000001, "选区超出原图");
export type SourceRegion = z.infer<typeof sourceRegionSchema>;

export const sourceFieldSchema = z.object({
  kind: z.enum(["fact", "answer"]), id: z.string().min(1).max(300), label: z.string().trim().min(1).max(300),
  use: z.enum(["appearance", "specification", "operation", "contents", "principle"]),
});
export type SourceField = z.infer<typeof sourceFieldSchema>;

export const sourceReadingSchema = z.object({
  value: z.string().trim().max(600), evidence: z.string().trim().max(600),
});
export type SourceReading = {
  revision: number;
  assetId: string;
  region: SourceRegion;
  field: SourceField;
  result?: z.infer<typeof sourceReadingSchema>;
};

export const sourceConflictSchema = z.object({
  label: z.string().trim().min(1).max(300),
  fieldId: z.string().nullable(),
  use: z.enum(["appearance", "specification", "operation", "contents", "principle"]),
  options: z.array(z.object({
    value: z.string().trim().min(1).max(600),
    sourceId: z.string().min(1),
    evidence: z.string().trim().min(1).max(600),
  })).min(2).max(8),
});
export type SourceConflict = z.infer<typeof sourceConflictSchema>;

export const comparableSourceValue = (value: string) => value.normalize("NFKC").replace(/\s+/g, "");
export const sourceConflictKey = (conflict: SourceConflict) => conflict.fieldId
  ? `field:${conflict.fieldId}` : `label:${comparableSourceValue(conflict.label)}`;
export const matchesConflictFact = (conflict: SourceConflict, fact: { id: string; label: string }) =>
  conflict.fieldId === fact.id || comparableSourceValue(conflict.label) === comparableSourceValue(fact.label);

export function normalizeSourceConflicts(conflicts: SourceConflict[], allowed: Set<string>) {
  const groups = new Map<string, SourceConflict>();
  for (const conflict of conflicts) {
    const key = sourceConflictKey(conflict);
    const group = groups.get(key) ?? { ...conflict, options: [] };
    for (const option of conflict.options) {
      if (!allowed.has(option.sourceId)) continue;
      if (!group.options.some(existing => existing.sourceId === option.sourceId &&
        comparableSourceValue(existing.value) === comparableSourceValue(option.value))) {
        group.options.push(option);
      }
    }
    groups.set(key, group);
  }
  return [...groups.values()].filter(conflict => new Set(conflict.options.map(option => option.sourceId)).size > 1 &&
    new Set(conflict.options.map(option => comparableSourceValue(option.value))).size > 1);
}
