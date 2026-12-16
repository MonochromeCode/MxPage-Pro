import { z } from "zod";

export const productSearchTerms = z.object({
  product: z.string().trim().min(2).max(120).regex(/^[^"\r\n]+$/),
  model: z.string().trim().max(64).regex(/^[^"\r\n]*$/),
});
type SearchTerms = z.infer<typeof productSearchTerms>;
type WebSource = { id: string; url: string; title: string; excerpts: string[]; modelMatch: boolean };
export const webSuggestionSchema = z.object({
  suggestions: z.array(z.object({
    fieldId: z.string(), value: z.string().trim().min(1).max(160),
    sourceId: z.string(), evidence: z.string().trim().min(1).max(800),
  })).max(8),
});
export type WebSuggestion = z.infer<typeof webSuggestionSchema>["suggestions"][number];
export type ProductWebSearch = SearchTerms & {
  revision: number;
  results?: WebSource[];
  suggestions?: WebSuggestion[];
  warning?: string;
};

const braveResponse = z.object({ web: z.object({ results: z.array(z.unknown()) }).optional() });
const searchHit = z.object({
  url: z.string().url(), title: z.string().trim().min(1),
  description: z.string().optional(), extra_snippets: z.array(z.string()).optional(),
});

function matchesModel(text: string, model: string) {
  if (!model) return false;
  const escaped = model.normalize("NFKC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9_./-])${escaped}(?=$|[^a-z0-9_./-]|\\.(?:\\s|$))`, "i").test(text.normalize("NFKC"));
}

export async function searchProductWeb(lookup: ProductWebSearch, key: string): Promise<WebSource[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.search = new URLSearchParams({
    q: [lookup.product, lookup.model].filter(Boolean).map(term => `"${term}"`).join(" "),
    count: "8", text_decorations: "false", extra_snippets: "true",
  }).toString();
  const response = await fetch(url, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("联网查询失败");
  const hits = braveResponse.parse(await response.json()).web?.results ?? [];
  const seen = new Set<string>();
  return hits.slice(0, 8).flatMap((raw, index) => {
    const hit = searchHit.safeParse(raw);
    if (!hit.success) return [];
    const { title, url, description, extra_snippets } = hit.data;
    const address = new URL(url);
    if (!["https:", "http:"].includes(address.protocol) || address.username || address.password || seen.has(url)) return [];
    seen.add(url);
    const excerpts = [description, ...(extra_snippets ?? []).slice(0, 5)].flatMap(raw => {
      const text = raw?.replace(/\s+/g, " ").trim().slice(0, 800);
      return text ? [text] : [];
    });
    const modelMatch = [title, ...excerpts].some(text => matchesModel(text, lookup.model));
    return [{ id: `web:${lookup.revision}:${index}`, title: title.slice(0, 200), url, excerpts, modelMatch }];
  });
}

export function groundedWebSuggestions(lookup: ProductWebSearch, suggestions: WebSuggestion[], fields: Set<string>) {
  const seen = new Set<string>();
  return suggestions.filter(({ fieldId, value, sourceId, evidence }) => {
    const source = lookup.results?.find(hit => hit.id === sourceId && hit.modelMatch);
    if (!fields.has(fieldId) || !source || !evidence.includes(value) || !matchesModel(evidence, lookup.model) ||
        !source.excerpts.some(text => text.includes(evidence))) return false;
    const fingerprint = JSON.stringify([fieldId, value, sourceId]);
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });
}
