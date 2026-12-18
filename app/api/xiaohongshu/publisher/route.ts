import { NextRequest } from "next/server";
import { z } from "zod";

import { getXhsPublishState, prepareXhsPublish, submitXhsPublish } from "@/lib/services/xiaohongshu-publisher";
import { fail, handleRouteError, ok } from "@/lib/utils/route";
import { canAccessXhsPublisher } from "@/lib/services/xhs-publisher-access";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("prepare"), projectId: z.string().min(1), title: z.string().trim().min(1).max(200), caption: z.string().trim().min(1).max(20000), hashtags: z.array(z.string().max(80)).max(30) }),
  z.object({ action: z.literal("submit"), projectId: z.string().min(1), contentHash: z.string().length(64), confirmed: z.boolean(), verifiedNotPublished: z.boolean().optional() }),
]);

function localOnly(request: NextRequest, requireSameOrigin = false) {
  const host = request.headers.get("host");
  if (!canAccessXhsPublisher(host)) {
    return fail("FORBIDDEN", "小红书发布仅在桌面版或已开启发布的本机网页版可用。", null, 403);
  }
  if (requireSameOrigin) {
    const origin = request.headers.get("origin");
    if (origin !== `http://${host}` || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return fail("FORBIDDEN", "发布操作只接受本机应用发起的同源请求。", null, 403);
    }
  }
  return null;
}
export async function GET(request: NextRequest) {
  const blocked = localOnly(request);
  if (blocked) return blocked;
  try { return ok(await getXhsPublishState()); } catch (error) { return handleRouteError(error); }
}
export async function POST(request: NextRequest) {
  const blocked = localOnly(request, true);
  if (blocked) return blocked;
  try {
    const input = schema.parse(await request.json());
    return ok(input.action === "prepare" ? await prepareXhsPublish(input) : await submitXhsPublish(input));
  } catch (error) { return handleRouteError(error); }
}
