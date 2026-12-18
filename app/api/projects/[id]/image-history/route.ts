import { prisma } from "@/lib/db/prisma";
import { listApiUsageEntries } from "@/lib/monitor/api-usage";
import { visibleProjectsWhere } from "@/lib/services/project-visibility";
import { buildImageHistory } from "@/lib/tasks/image-history";
import { fail, handleRouteError, ok } from "@/lib/utils/route";

export const dynamic = "force-dynamic";
export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const sectionId = new URL(request.url).searchParams.get("sectionId");
    const project = await prisma.project.findFirst({
      where: { AND: [{ id: params.id }, await visibleProjectsWhere(prisma)] },
      select: { sections: { where: sectionId ? { id: sectionId } : undefined, orderBy: { order: "asc" }, select: {
        id: true, title: true, currentImageAssetId: true, currentImageAsset: { select: { createdAt: true } },
      } } },
    });
    if (!project) return fail("NOT_FOUND", "项目不存在", null, 404);
    const sectionIds = project.sections.map(section => section.id);
    const [entries, runs, tasks, assets] = sectionIds.length ? await Promise.all([
      listApiUsageEntries(5000),
      prisma.detailRun.findMany({ where: { projectId: params.id }, select: { id: true, status: true, leaseUntil: true, checkpoint: true } }),
      prisma.generationTask.findMany({
        where: { projectId: params.id, sectionId: { in: sectionIds }, taskType: { in: ["GENERATE", "REGENERATE"] } },
        select: { id: true, sectionId: true, status: true, startedAt: true, createdAt: true, updatedAt: true, outputPayload: true },
      }),
      prisma.productAsset.findMany({ where: { projectId: params.id, sectionId: { in: sectionIds } }, select: { id: true, sectionId: true, metadata: true } }),
    ]) : [[], [], [], []];
    return ok({ images: buildImageHistory(params.id, project.sections, entries, runs, tasks, assets), window: 5000 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return handleRouteError(error); }
}
