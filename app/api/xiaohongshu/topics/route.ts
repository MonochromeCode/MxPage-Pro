import { fetchTrendTopics, searchTrendTopics } from "@/lib/services/xhs-online-topics";
import { fail, ok } from "@/lib/utils/route";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const recent = (request.nextUrl.searchParams.get("recent") ?? "").slice(0, 420).split(",").filter(id => /^[a-f0-9]{20}$/.test(id));
  try {
    const keyword = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 40);
    return ok({ topics: searchTrendTopics(await fetchTrendTopics(fetch, request.signal), keyword, recent) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("XHS_TRENDS_UNAVAILABLE", "暂时没有获取到在线选题，可以重试或自己填写。", null, 503);
  }
}
