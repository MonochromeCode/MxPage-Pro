export type ReusableProductFact = { id: string; label: string; value: string; sourceId: string };
export type ReusableProductSource = { projectId: string; projectName: string; identity: string; facts: ReusableProductFact[] };

type SavedBrief = {
  workflowVersion?: unknown;
  inputConfirmed?: unknown;
  brief?: { identity?: unknown; facts?: unknown };
};

function reusableFacts(value: unknown): ReusableProductFact[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const fact = item as Record<string, unknown>;
    const label = typeof fact.label === "string" ? fact.label.trim() : "";
    const text = typeof fact.value === "string" ? fact.value.trim() : "";
    const sourceId = typeof fact.sourceId === "string" ? fact.sourceId.trim() : "";
    if (!label || label.length > 80 || !text || text.length > 300 || !sourceId || sourceId.length > 160 || /未知|无法确认|未确认|待核实|未提供|unknown|unverified|not provided/iu.test(text)) return [];
    return [{ id: typeof fact.id === "string" && fact.id ? fact.id : `fact-${index}`, label, value: text, sourceId }];
  });
}

/** Only completed V5 runs whose user explicitly confirmed the brief can supply facts. */
export function confirmedProductFactSources(projects: Array<{ id: string; name: string; detailRuns: Array<{ checkpoint: unknown }> }>): ReusableProductSource[] {
  return projects.flatMap(project => {
    const saved = project.detailRuns.map(run => run.checkpoint as SavedBrief).find(checkpoint => checkpoint?.workflowVersion === 5 && checkpoint.inputConfirmed === true && Array.isArray(checkpoint.brief?.facts));
    const facts = reusableFacts(saved?.brief?.facts);
    if (!saved || facts.length === 0) return [];
    const identity = typeof saved.brief?.identity === "string" && saved.brief.identity.trim() ? saved.brief.identity.trim() : project.name;
    return [{ projectId: project.id, projectName: project.name, identity, facts }];
  }).slice(0, 30);
}
