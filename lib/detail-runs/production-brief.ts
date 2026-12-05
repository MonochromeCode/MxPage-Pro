import { z } from "zod";

// Stored optionally on old storyboards; required by the current V3 director.
// These are production instructions, never additional visible copy.
export const productionBriefSchema = z.object({
  buyerTakeaway: z.string().min(10).max(250),
  narrativeLink: z.string().min(10).max(250),
  visualProof: z.string().min(15).max(400),
  layoutBlueprint: z.string().min(30).max(600),
  materialTreatment: z.string().min(15).max(350),
  interaction: z.string().min(10).max(300),
  copyArchitecture: z.string().min(10).max(300),
  differenceFromPrevious: z.string().min(15).max(350),
  supportingModules: z.array(z.object({
    purpose: z.string().min(5).max(200),
    visual: z.string().min(10).max(300),
    placement: z.string().min(10).max(250),
    factIds: z.array(z.string()).max(12),
    textBlockIndexes: z.array(z.number().int().min(0).max(5)).max(6),
  })).max(3),
});
