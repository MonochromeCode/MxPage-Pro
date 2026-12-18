import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { visibleProjectsWhere } from "@/lib/services/project-visibility";
import { findSimilarXhsPosts } from "@/lib/detail-runs/xhs-similarity";
import { handleRouteError, ok } from "@/lib/utils/route";

const requestSchema = z.object({
  projectId: z.string().optional(),
  title: z.string().max(200).default(""),
  caption: z.string().max(6000).default(""),
});

export async function POST(request: NextRequest) {
  try {
    const input = requestSchema.parse(await request.json());
    const projects = await prisma.project.findMany({
      where: { ...(await visibleProjectsWhere(prisma)), platform: "xiaohongshu", ...(input.projectId ? { id: { not: input.projectId } } : {}) },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: { id: true, name: true, updatedAt: true, modelSnapshot: true },
    });
    const previous = projects.flatMap(project => {
      const post = (project.modelSnapshot as { socialPost?: { title?: unknown; caption?: unknown } } | null)?.socialPost;
      return typeof post?.title === "string" && typeof post.caption === "string"
        ? [{ id: project.id, title: post.title, caption: post.caption, updatedAt: project.updatedAt.toISOString() }]
        : [];
    });
    const matches = findSimilarXhsPosts(input, previous, input.projectId);
    const names = new Map(projects.map(project => [project.id, project.name]));
    return ok(matches.map(match => ({ ...match, projectName: names.get(match.id) || "历史笔记" })));
  } catch (error) {
    return handleRouteError(error);
  }
}
