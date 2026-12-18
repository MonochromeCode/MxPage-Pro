import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { canAccessXhsPublisher } from "@/lib/services/xhs-publisher-access";
import { readProviderCredentialsFromRequest } from "@/lib/services/provider-runtime";
import { hasScheduleCredentials, scheduleGeneration, schedulePublication, scheduleSelect, tickXhsSchedules } from "@/lib/services/xhs-schedules";
import { fail, handleRouteError, ok } from "@/lib/utils/route";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const time = z.string().datetime();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), dueAt: time }),
  z.object({ action: z.literal("publish"), dueAt: time, projectId: z.string().min(1).max(120), contentHash: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.literal(true) }),
  z.object({ action: z.literal("cancel"), id: z.string().min(1).max(120) }),
  z.object({ action: z.literal("tick") }),
]);
function allowed(request: NextRequest, write = false) {
  const host = request.headers.get("host");
  return canAccessXhsPublisher(host) && (!write || (request.headers.get("origin") === `http://${host}` && request.headers.get("content-type")?.split(";")[0] === "application/json"));
}
const blocked = () => fail("FORBIDDEN", "定时任务仅限桌面版或已启用发布的本机网页版。", null, 403);

export async function GET(request: NextRequest) {
  if (!allowed(request)) return blocked();
  try {
    const pending = await prisma.xhsSchedule.findMany({ where: { status: { in: ["queued", "running"] } }, orderBy: { dueAt: "asc" }, select: scheduleSelect });
    const recent = await prisma.xhsSchedule.findMany({ where: { status: { notIn: ["queued", "running"] } }, orderBy: { updatedAt: "desc" }, take: 40, select: scheduleSelect });
    const jobs = [...pending, ...recent];
    // Older jobs stored a planned project ID before creating a project.
    const projectIds = jobs.flatMap(job => job.projectId ? [job.projectId] : []);
    const existingIds = new Set(projectIds.length ? (await prisma.project.findMany({
      where: { id: { in: projectIds } }, select: { id: true },
    })).map(project => project.id) : []);
    return ok(jobs.map(job => ({
      ...job, projectId: job.projectId && existingIds.has(job.projectId) ? job.projectId : null,
    })), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return handleRouteError(error); }
}

export async function POST(request: NextRequest) {
  if (!allowed(request, true)) return blocked();
  try {
    const input = schema.parse(await request.json());
    if (input.action === "generate") {
      if (!hasScheduleCredentials(readProviderCredentialsFromRequest(request))) {
        return fail("PROVIDER_CREDENTIALS_MISSING", "请先在当前窗口的 API 配置中保存模型密钥，再预约生成。", null, 400);
      }
      return ok(await scheduleGeneration(input));
    }
    if (input.action === "publish") return ok(await schedulePublication(input));
    if (input.action === "cancel") {
      const result = await prisma.xhsSchedule.updateMany({ where: { id: input.id, status: "queued" }, data: { status: "canceled", approvalId: null, message: "已取消。" } });
      if (!result.count) return fail("CONFLICT", "任务已经开始或结束，不能取消。", null, 409);
    } else return ok({ changed: await tickXhsSchedules(readProviderCredentialsFromRequest(request)) });
    return ok(null);
  } catch (error) { return handleRouteError(error); }
}
