import { readFinishedQueue, readOpenQueue } from "@/lib/tasks/queue-data";
import { handleRouteError, ok } from "@/lib/utils/route";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const options = { headers: { "Cache-Control": "no-store" } };
    if (query.get("group") === "history") return ok(await readFinishedQueue({
      cursor: query.get("cursor"), kind: query.get("kind"), search: (query.get("search") ?? "").slice(0, 200),
    }), options);
    return ok(await readOpenQueue(), options);
  } catch (error) { return handleRouteError(error); }
}
