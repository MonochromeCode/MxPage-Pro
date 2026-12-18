import { prisma } from "@/lib/db/prisma";
import { visibleProjectsWhere } from "@/lib/services/project-visibility";
import { confirmedProductFactSources } from "@/lib/detail-runs/confirmed-product-facts";
import { handleRouteError, ok } from "@/lib/utils/route";

export async function GET() {
  try {
    const projects = await prisma.project.findMany({
      where: { AND: [await visibleProjectsWhere(prisma), { platform: { not: "xiaohongshu" } }] },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, name: true, detailRuns: { where: { status: "COMPLETED" }, orderBy: { updatedAt: "desc" }, take: 5, select: { checkpoint: true } } },
    });
    return ok(confirmedProductFactSources(projects));
  } catch (error) {
    return handleRouteError(error);
  }
}
