import { NextRequest } from "next/server";
import { getDetailRun } from "@/lib/detail-runs/service";
import type { V5Checkpoint, V5FlowCheckpoint } from "@/lib/detail-runs/v5/contracts";
import { getDetailFlowProject } from "@/lib/services/project-service";
import { fail, handleRouteError, ok } from "@/lib/utils/route";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, { params }: { params: { id: string; runId: string } }) {
  try {
    const run = await getDetailRun(params.id, params.runId);
    if (request.nextUrl.searchParams.get("view") !== "flow") return ok(run);
    const checkpoint = run?.checkpoint as unknown as V5Checkpoint | undefined;
    if (!checkpoint || checkpoint.workflowVersion !== 5) return fail("NOT_FOUND", "Detail flow not found.", null, 404);
    const { workflowVersion, revision, sourceAssets, productIdentity, interactionMode, renderMode, supplemental,
      productSearch, pastProductSearches, sourceConflicts, sourceReading, brief, inputConfirmed, research, strategy, pageContentRequirements,
      directions, promptReview, samples, images, requests, history } = checkpoint;
    const flowCheckpoint: V5FlowCheckpoint = {
      workflowVersion, revision, sourceAssets, productIdentity, interactionMode, renderMode, supplemental,
      productSearch, pastProductSearches, sourceConflicts, sourceReading, brief, inputConfirmed, research, strategy, pageContentRequirements,
      directions, promptReview, samples, images, requests,
      history: history?.map(entry => ({
        samples: entry.samples,
        images: entry.images.filter(image => entry.samples.indexes.includes(image.index) && image.assetId),
      })),
    };
    const proofAssetIds = [
      productIdentity?.assetId,
      ...samples.indexes.map(index => images.find(image => image.index === index)?.assetId),
      ...(flowCheckpoint.history ?? []).flatMap(entry => entry.images.map(image => image.assetId)),
    ].filter((id): id is string => Boolean(id));
    const project = await getDetailFlowProject(params.id, [...new Set(proofAssetIds)]);
    if (!project) return fail("NOT_FOUND", "Project not found.", null, 404);
    return ok({ run: { ...run, checkpoint: flowCheckpoint }, project });
  } catch (error) { return handleRouteError(error); }
}
