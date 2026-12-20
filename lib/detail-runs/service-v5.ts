import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { selectModel } from "@/lib/ai/model-selection";
import { snapshotWorkflowProviders } from "@/lib/services/provider-service";
import type { RequestProviderCredentials } from "@/lib/services/provider-runtime";
import { detailRunInputSchema } from "./contracts";
import { promptReviewSubmission, PromptReviewConflict } from "./prompt-review";
import { briefSchema, directionSchema, strategySchema, V5_VERSION, type V5Checkpoint } from "./v5/contracts";
import { json, launchV5, v5Workers } from "./v5/engine";
import { compilePrompt, directionIssues, TEMPLATE_VERSION } from "./v5/prompts";
import { resolveCategory, strategyIssues } from "./v5/strategy";
import { RESEARCH_VERSION, retrieveResearch } from "./v5/research";
import { CATEGORY_PROFILE_VERSION } from "./v5/industry";
import { workflowReferenceAssets } from "@/lib/utils/asset-purpose";
import { preflightLayout } from "./v5/renderer";
import { PAGE_CONTENT_VERSION, PageContentError, pageContentIssues, pageContentRequirements, syncEditedContentText } from "./v5/page-content";
import { PRODUCT_IDENTITY_VERSION, normalizeSourceViews } from "./v5/product-identity";
import { newWaitingStatuses } from "./v5/flow";
import { NARRATIVE_TEMPLATE_VERSION, usesEditorialPlanning, editorialRequirements, editorialPlanIssues } from "./v5/editorial";
import { imagePromptDisplayText, readEditableImageDirection } from "./v5/image-prompt-copy";
import { needsCopyRewrite } from "@/lib/ai/prompts/image-copy";
import { matchesConflictFact, sourceConflictKey, sourceFieldSchema, sourceRegionSchema } from "./v5/source-review";
import { missingFieldLabel } from "./v5/recognition-gaps";
import { productSearchTerms } from "./v5/product-web-search";

const active = ["PENDING", "RUNNING", "WAITING_INPUT", "WAITING_XHS_COPY", "WAITING_PROMPTS", "WAITING_SAMPLE_APPROVAL",...newWaitingStatuses];
export type V5Action = "answers" | "suggestions" | "search-product" | "read-source" | "skip-source-read" | "resume" | "cancel" | "save-prompts" | "confirm-prompts" | "approve-samples" | "revise-samples" | "sample-feedback" | "save-layout" | "revise-plan" | "generate-identity" | "revise-identity" | "approve-identity" | "approve-strategy" | "save-direction" | "approve-design";
const mutation = z.object({ revision: z.number().int().nonnegative(), confirmationId: z.string().uuid() });
function assertImageCopy(prompt: string, direction: V5Checkpoint["directions"][number], index: number) {
  const display = imagePromptDisplayText(prompt);
  const texts = display.length ? display : direction.copyBlocks?.map(block => block.text) ?? [];
  if (texts.some(needsCopyRewrite)) throw new Error(`第 ${index + 1} 页图上文案请改用明确的陈述或短语，并移除问句、反问及待核实内容`);
}
export async function getV5DetailRun(projectId: string, runId?: string) {
  const scope = { projectId, ...(runId ? { id: runId } : {}) };
  const expired = { ...scope, OR: [{ leaseUntil: { lte: new Date() } }, { leaseUntil: null }] };
  const interrupted = { ...expired, status: { in: ["PENDING", "RUNNING"] } };
  const canceled = { ...expired, status: "CANCELED", leaseToken: { not: null } };
  // Keep normal polls read-only. Recheck expiry on each write in case the owner renewed.
  if (await prisma.detailRun.findFirst({ where: { OR: [interrupted, canceled] }, select: { id: true } })) {
    await prisma.detailRun.updateMany({ where: interrupted, data: { status: "INTERRUPTED", leaseToken: null, leaseUntil: null } });
    await prisma.detailRun.updateMany({ where: canceled, data: { leaseToken: null, leaseUntil: null } });
  }
  const run = await prisma.detailRun.findFirst({ where: scope, orderBy: { createdAt: "desc" } });
  if (!run) return null;
  return { id: run.id, projectId, input: run.input, checkpoint: run.checkpoint, status: run.status, stage: run.stage, error: run.error, createdAt: run.createdAt, updatedAt: run.updatedAt, draining: run.status === "CANCELED" && Boolean(run.leaseToken && run.leaseUntil && run.leaseUntil.getTime() > Date.now()) };
}
export async function createV5DetailRun(projectId: string, raw: unknown, credentials: RequestProviderCredentials) {
  const input = detailRunInputSchema.parse(raw);
  if (input.mode !== "create") throw new Error("V5 只处理新建电商详情任务");
  const old = await prisma.detailRun.findUnique({ where: { projectId_idempotencyKey: { projectId, idempotencyKey: input.idempotencyKey } } });
  if (old) return getV5DetailRun(projectId, old.id);
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: { assets: {orderBy:[{isMain:"desc"},{sortOrder:"asc"}]}, sections: true } });
  const snapshot = project.modelSnapshot as Record<string, unknown> | null;
  if (snapshot?.trashedAt || snapshot?.workType === "translation" || snapshot?.translationReady) throw new Error("此项目不能创建电商详情任务");
  const sources=workflowReferenceAssets(project.assets);
  if (!sources.product.length) throw new Error("请先上传商品图片，风格参考不能替代商品身份素材");
  // Never overwrite historical page sets. The create UI makes a fresh project.
  if (project.sections.length) throw new Error("此项目已有页面，请新建作品使用 V5，历史作品仍可补图和编辑");
  const providerSnapshot = await snapshotWorkflowProviders("text", ["image_gen"]);
  const imageProvider = providerSnapshot.byType?.image_gen ?? providerSnapshot;
  const planningModelId = selectModel(providerSnapshot.models, "planning", undefined, true);
  const heroModelId = input.heroCount ? selectModel(imageProvider.models, "hero") : undefined;
  const imageModelId = input.detailCount ? selectModel(imageProvider.models, "detail") : heroModelId!;
  const cp: V5Checkpoint = { workflowVersion: 5, version: V5_VERSION, productIdentity:{version:PRODUCT_IDENTITY_VERSION,revision:0,sourceViews:[]},stageApprovals:{}, pageContentVersion: PAGE_CONTENT_VERSION, libraryVersions: { research:RESEARCH_VERSION,template:TEMPLATE_VERSION,categoryProfile:CATEGORY_PROFILE_VERSION }, sourceAssets:{product:sources.product.map(a=>a.id),style:sources.style.map(a=>a.id)}, stage: "BRIEF", revision: 0, answers: [], directions: {}, samples: { indexes: [], revision: 0 }, images: [], requests: {}, attempts: {}, retryAuthorized: [], requestTimings: {} };
  cp.interactionMode="simple";
  cp.renderMode="image-model";
  cp.imageReferencePolicy = "page-specific";
  cp.libraryVersions!.template=NARRATIVE_TEMPLATE_VERSION;
  cp.libraryVersions!.retailComposition=3;
  const run = await prisma.$transaction(async tx => {
    await tx.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
    const same = await tx.detailRun.findUnique({ where: { projectId_idempotencyKey: { projectId, idempotencyKey: input.idempotencyKey } } });
    if (same) return same;
    if (await tx.detailRun.findFirst({ where: { projectId, OR: [{ status: { in: active } }, { leaseToken: { not: null }, leaseUntil: { gt: new Date() } }] } })) throw new Error("当前项目还有任务或请求正在收尾");
    return tx.detailRun.create({ data: { projectId, idempotencyKey: input.idempotencyKey, input: json({ ...input, workflowVersion: 5, planningModelId, heroModelId, imageModelId, providerSnapshot }), checkpoint: json(cp), leaseUntil: new Date(Date.now()+60000) } });
  });
  launchV5(run.id, credentials);
  return getV5DetailRun(projectId, run.id);
}
export async function controlV5DetailRun(projectId: string, runId: string, action: V5Action, raw: unknown, credentials: RequestProviderCredentials) {
  await getV5DetailRun(projectId, runId);
  const run = await prisma.detailRun.findFirstOrThrow({ where: { id: runId, projectId } });
  const cp = run.checkpoint as unknown as V5Checkpoint;
  if (cp.workflowVersion !== 5) throw new Error("任务版本不匹配");
  if (action === "cancel") {
    await prisma.detailRun.updateMany({ where: { id: runId, projectId, status: { in: active } }, data: { status: "CANCELED", stage: "已停止；已发出的请求会保存结果" } });
    return getV5DetailRun(projectId, runId);
  }
  const body = raw as Record<string, unknown>;
  const hash = createHash("sha256").update(JSON.stringify({ action, raw })).digest("hex");
  const confirmationId = typeof body.confirmationId === "string" ? body.confirmationId : undefined;
  if (confirmationId && cp.mutations?.[confirmationId]) {
    if (cp.mutations[confirmationId] !== hash) throw new PromptReviewConflict("相同幂等键不能提交不同内容");
    return getV5DetailRun(projectId, runId);
  }
  if (v5Workers.has(runId) || run.leaseToken) throw new PromptReviewConflict("请求仍在收尾，请稍后刷新");
  let launch = false, status = run.status;
  if (action === "answers") {
    const data = mutation.extend({
      answers: z.array(z.object({ id: z.string(), answer: z.string().max(2000), sourceId: z.string().optional() })).max(8),
      brief: briefSchema, authorizeProduction: z.boolean().optional(), reviewPrompts: z.boolean().optional(),
      conflictChoices: z.record(z.string(), z.object({ value: z.string().trim().max(600), sourceId: z.string().optional() })).optional(),
    }).parse(raw);
    if (run.status !== "WAITING_INPUT" || data.revision !== cp.revision) throw new PromptReviewConflict("资料版本已变化");
    const conflicts = cp.sourceConflicts ?? [];
    const choices = data.conflictChoices ?? {};
    const originalBrief = cp.brief;
    const userSource = `user:${data.confirmationId}`;
    const readings = [...(cp.pastSourceReadings ?? []), ...(cp.sourceReading ? [cp.sourceReading] : [])];
    const readValue = (kind: "fact" | "answer", id: string, value: string, sourceId?: string) =>
      readings.some(reading => reading.field.kind === kind && reading.field.id === id &&
        reading.assetId === sourceId && reading.result?.value === value);
    if (conflicts.some(conflict => !choices[sourceConflictKey(conflict)])) throw new Error("请确认每个冲突字段的取值，或选择跳过");
    if (cp.interactionMode!=="simple" && originalBrief?.missingFields.some(f=>
      !conflicts.some(conflict => conflict.fieldId === f.id) &&
      !data.answers.some(a=>a.id===f.id && a.answer.trim()))) throw new Error("请逐项填写或明确写“未知，按现有资料设计”");
    if(cp.interactionMode==="simple"){
      if(!data.authorizeProduction)throw new Error("请确认商品资料并授权制作角色卡及样图");
      cp.productionAuthorization={at:new Date().toISOString(),confirmationId:data.confirmationId,reviewPrompts:true};
      cp.productIdentity!.authorizedAt=cp.productionAuthorization.at;
    }
    cp.brief = data.brief; cp.brief.category = resolveCategory(data.brief.category, undefined, data.brief.identity);
    if(cp.productIdentity){
      const sources=workflowReferenceAssets(await prisma.productAsset.findMany({where:{projectId},orderBy:[{isMain:"desc"},{sortOrder:"asc"}]}));
      if(sources.product.length>8)throw new Error("商品与资料图片合计最多8张");
      cp.sourceAssets!.product=sources.product.map(a=>a.id);
      cp.brief.sourceViews=normalizeSourceViews(data.brief.sourceViews,cp.sourceAssets!.product);
    }
    cp.brief.facts = cp.brief.facts.filter(fact => !conflicts.some(conflict => matchesConflictFact(conflict, fact))).map(fact => {
      const hasSource = [...(originalBrief?.facts ?? []), ...(cp.supplemental?.result?.facts ?? [])].some(candidate =>
        candidate.label === fact.label && candidate.value === fact.value && candidate.sourceId === fact.sourceId);
      return hasSource || readValue("fact", fact.id, fact.value, fact.sourceId) ? fact : { ...fact, sourceId: userSource };
    });
    const answers = data.answers.filter(answer => answer.answer.trim() && !conflicts.some(conflict => conflict.fieldId === answer.id));
    cp.answers = answers.map(({ id, answer }) => ({ id, answer }));
    for (const conflict of conflicts) {
      const key = sourceConflictKey(conflict);
      const choice = choices[key];
      if (!choice.value) continue;
      const hasSource = conflict.options.some(option => option.value === choice.value && option.sourceId === choice.sourceId) ||
        readValue("fact", key, choice.value, choice.sourceId) || readings.some(reading =>
          reading.assetId === choice.sourceId && reading.result?.value === choice.value && (
            reading.field.kind === "answer" ? conflict.fieldId === reading.field.id : matchesConflictFact(conflict, reading.field)
          ));
      cp.brief.facts.push({ id: `source-${key}`, label: conflict.label, value: choice.value, use: conflict.use, sourceId: hasSource ? choice.sourceId! : userSource });
    }
    for (const answer of answers) if (!/^(未知|不清楚|不确定|跳过|按现有)/.test(answer.answer.trim())) {
      const field = originalBrief?.missingFields.find(item => item.id === answer.id);
      const label = field ? missingFieldLabel(field) : answer.id;
      const sourceAllowed = answer.sourceId && (
        cp.supplemental?.result?.answers.some(item => item.id === answer.id && item.answer.trim() === answer.answer.trim() && item.sourceIds.includes(answer.sourceId!)) ||
        [cp.productSearch, ...(cp.pastProductSearches ?? [])].some(search => search?.suggestions?.some(item =>
          item.fieldId === answer.id && item.value === answer.answer.trim() && item.sourceId === answer.sourceId)) ||
        readValue("answer", answer.id, answer.answer.trim(), answer.sourceId)
      );
      cp.brief.facts.push({ id: `answer-${answer.id}`, label, value: answer.answer, sourceId: sourceAllowed ? answer.sourceId! : userSource, use: /步骤|操作|清洁|维护|使用方式/.test(label) ? "operation" : /配件|包装|赠品|到手/.test(label) ? "contents" : /原理|路径/.test(label) ? "principle" : "specification" });
    }
    cp.inputConfirmed = true; cp.revision++; launch = true;
  } else if(action === "suggestions") {
    const data=mutation.extend({authorizePlanning:z.literal(true)}).parse(raw);
    if(run.status!=="WAITING_INPUT" || cp.inputConfirmed || data.revision!==cp.revision)throw new PromptReviewConflict("资料版本已变化");
    const sources=workflowReferenceAssets(await prisma.productAsset.findMany({where:{projectId},orderBy:[{isMain:"desc"},{sortOrder:"asc"}]}));
    if(sources.product.length>8)throw new Error("商品与资料图片合计最多8张");
    cp.sourceAssets!.product=sources.product.map(a=>a.id);cp.revision++;
    cp.supplemental={revision:cp.revision,assetIds:cp.sourceAssets!.product};launch=true;
  } else if (action === "search-product") {
    const { revision, product, model } = mutation.merge(productSearchTerms).parse(raw);
    if (run.status !== "WAITING_INPUT" || cp.inputConfirmed || !cp.brief || revision !== cp.revision) throw new PromptReviewConflict("资料版本已变化");
    if (!credentials.productSearchKey) throw new Error("请填写 Brave Search API 密钥");
    if (cp.productSearch?.suggestions?.length) (cp.pastProductSearches ??= []).push(cp.productSearch);
    cp.productSearch = { revision: ++cp.revision, product, model };
    launch = true;
  } else if (action === "read-source") {
    const data = mutation.extend({ assetId: z.string().min(1), region: sourceRegionSchema, field: sourceFieldSchema, authorizePlanning: z.literal(true) }).parse(raw);
    if (run.status !== "WAITING_INPUT" || cp.inputConfirmed || !cp.brief || data.revision !== cp.revision) throw new PromptReviewConflict("资料版本已变化");
    const assets = await prisma.productAsset.findMany({ where: { projectId }, orderBy: [{ isMain: "desc" }, { sortOrder: "asc" }] });
    if (!workflowReferenceAssets(assets).product.some(asset => asset.id === data.assetId)) throw new Error("请选择本作品的商品资料图");
    if (data.field.kind === "answer" && !cp.brief.missingFields.some(field => field.id === data.field.id && missingFieldLabel(field) === data.field.label)) throw new Error("待补充字段已变化");
    if (cp.sourceReading?.result?.value) (cp.pastSourceReadings ??= []).push(cp.sourceReading);
    cp.revision++;
    cp.sourceReading = { revision: cp.revision, assetId: data.assetId, region: data.region, field: data.field };
    launch = true;
  } else if (action === "skip-source-read") {
    const data = mutation.parse(raw);
    if (!["FAILED", "INTERRUPTED", "CANCELED"].includes(run.status) || cp.inputConfirmed ||
        data.revision !== cp.revision || cp.sourceReading?.revision !== cp.revision) throw new PromptReviewConflict("局部识别状态已变化");
    if (!cp.sourceReading.result) cp.sourceReading = undefined;
    cp.revision++;
    cp.stage = "核对识别资料与补充建议";
    cp.lastError = undefined;
    status = "WAITING_INPUT";
  } else if(action === "generate-identity" || action === "revise-identity") {
    const data=mutation.extend({prompt:z.string().min(1).max(12000),authorizePaid:z.literal(true)}).parse(raw);
    const identity=cp.productIdentity;
    if(run.status!=="WAITING_IDENTITY" || data.revision!==cp.revision || !identity || identity.mode!=="generated" || identity.approvedAt)throw new PromptReviewConflict("角色卡版本已变化或已经冻结");
    if(action==="generate-identity" && (identity.assetId || cp.requests[`IDENTITY:${identity.revision}`]))throw new PromptReviewConflict("角色卡已生成或请求已提交，请使用明确修订或恢复操作");
    if(action==="revise-identity"){
      if(!identity.assetId)throw new Error("未完成的角色卡请求请先恢复结果");
      identity.history??=[];identity.history.push({revision:identity.revision,assetId:identity.assetId,prompt:identity.prompt});
      identity.revision++;identity.assetId=undefined;
    }
    identity.prompt=data.prompt;identity.authorizedAt=new Date().toISOString();cp.revision++;launch=true;
  } else if(action === "approve-identity") {
    const data=mutation.extend({assetId:z.string().nullable(),sourceAssetIds:z.array(z.string()).min(1).max(8)}).parse(raw);
    const identity=cp.productIdentity;
    if(run.status!=="WAITING_IDENTITY" || data.revision!==cp.revision || !identity || identity.approvedAt || !identity.mode)throw new PromptReviewConflict("角色卡版本已变化");
    if(JSON.stringify(data.sourceAssetIds)!==JSON.stringify(identity.sourceAssetIds) || (identity.mode==="generated" && (!identity.assetId || data.assetId!==identity.assetId)) || (identity.mode==="provided" && data.assetId!==null))throw new PromptReviewConflict("必须确认当前原图与当前角色卡");
    identity.approvedAt=new Date().toISOString();cp.revision++;launch=true;
  } else if(action === "approve-strategy") {
    const data=mutation.extend({strategy:strategySchema}).parse(raw);
    if(!cp.productIdentity?.approvedAt || run.status!=="WAITING_STRATEGY" || data.revision!==cp.revision)throw new PromptReviewConflict("请先确认角色卡，或策划版本已变化");
    const input=detailRunInputSchema.parse(run.input),issues=strategyIssues(data.strategy,cp.brief!,input.heroCount,input.detailCount);
    if(issues.length)throw new PageContentError(issues);
    cp.strategy=data.strategy;cp.pageContentRequirements=(cp.renderMode==="image-model" && usesEditorialPlanning(cp.libraryVersions?.template))?editorialRequirements(data.strategy):pageContentRequirements(data.strategy);
    cp.stageApprovals={strategy:new Date().toISOString()};cp.revision++;launch=true;
  } else if(action === "save-direction" || action === "approve-design") {
    const data=mutation.extend({direction:directionSchema.optional()}).parse(raw);
    if(!cp.productIdentity?.approvedAt || !cp.stageApprovals?.strategy || run.status!=="WAITING_DESIGN" || data.revision!==cp.revision)throw new PromptReviewConflict("逐页设计版本已变化");
    if(action==="save-direction"){
      if(!data.direction || !cp.directions[data.direction.index])throw new Error("页面不存在");
      data.direction.referencePolicy="product-and-approved-sample";
      syncEditedContentText(data.direction);
      const issues=[...directionIssues(data.direction,cp.brief!),...pageContentIssues(data.direction,cp.brief!,cp.pageContentRequirements?.[data.direction.index])];
      if(issues.length)throw new PageContentError(issues);
      await preflightLayout(data.direction,cp.strategy!.pages[data.direction.index].kind);
      cp.directions[data.direction.index]=data.direction;
    } else {
      for(const page of cp.strategy!.pages){const d=cp.directions[page.index];if(!d)throw new Error("逐页设计尚未完成");compilePrompt(cp.brief!,cp.strategy!,d,cp.pageContentRequirements?.[page.index]);await preflightLayout(d,page.kind);}
      cp.stageApprovals.design=new Date().toISOString();launch=true;
    }
    cp.revision++;
  } else if (action === "save-prompts" || action === "confirm-prompts") {
    const data = promptReviewSubmission.extend({ sampleSectionId: z.string().min(1).optional() }).parse(raw), review = cp.promptReview;
    if (run.status !== "WAITING_PROMPTS" || !review || review.approvedAt || data.revision !== review.revision) throw new PromptReviewConflict("提示词版本已变化");
    if(cp.productIdentity && (!cp.productIdentity.approvedAt || (cp.interactionMode!=="simple" && (!cp.stageApprovals?.strategy || !cp.stageApprovals.design))))throw new PromptReviewConflict("请按顺序确认角色卡、整套策划和逐页设计");
    if (data.pages.length !== review.pages.length || data.pages.some((p,i)=>p.sectionId!==review.pages[i].sectionId)) throw new Error("必须保存完整页面且顺序不变");
    if (data.sampleSectionId !== undefined) {
      const sample = cp.images.find(image => image.sectionId === data.sampleSectionId);
      const kind = review.pages.some(page => page.kind === "DETAIL") ? "DETAIL" : "HERO";
      if (cp.renderMode !== "image-model" || !sample || cp.strategy?.pages[sample.index]?.kind !== kind || !review.pages.some(page => page.sectionId === sample.sectionId && page.kind === kind)) throw new Error("请选择本套作品中可用于校样的页面");
      cp.samples.indexes = [sample.index];
      review.sampleSectionId = sample.sectionId;
    }
    if (cp.renderMode === "image-model") {
      for (const image of cp.images) {
        const index = review.pages.findIndex(page => page.sectionId === image.sectionId);
        if (index === -1 || review.pages[index].prompt === data.pages[index].prompt) continue;
        const direction = cp.directions[image.index];
        const edited = readEditableImageDirection(data.pages[index].prompt, direction);
        if (!edited || edited.copyBlocks!.every((block, blockIndex) => block.text === direction.copyBlocks?.[blockIndex]?.text)) continue;
        if (edited.copyBlocks!.some(block => !block.text.trim() || block.text.length > 600)) throw new Error(`第 ${index + 1} 页的图上文案须填写 1–600 字`);
        const errors = [...directionIssues(edited, cp.brief!), ...pageContentIssues(edited, cp.brief!, cp.pageContentRequirements?.[image.index])];
        if (errors.length) throw new PageContentError(errors);
        cp.directions[image.index] = syncEditedContentText(edited);
      }
    }
    review.pages = review.pages.map((p,i)=>({ ...p, prompt: data.pages[i].prompt })); review.revision++;
    if (action === "confirm-prompts") for (const page of cp.strategy!.pages) {
      const image = cp.images.find(item => item.index === page.index);
      const prompt = review.pages.find(item => item.sectionId === image?.sectionId)?.prompt;
      if (cp.renderMode === "image-model" && !image?.assetId && prompt) assertImageCopy(prompt, cp.directions[page.index], page.index);
      const errors = pageContentIssues(cp.directions[page.index], cp.brief!, cp.pageContentRequirements?.[page.index]);
      if (errors.length) throw new PageContentError(errors);
      if(cp.renderMode!=="image-model")await preflightLayout(cp.directions[page.index],page.kind);
    }
    if (action === "confirm-prompts") { if (!data.confirmationId) throw new Error("缺少确认幂等键"); review.approvedAt = new Date().toISOString(); review.confirmationId = data.confirmationId; cp.samples.revision = review.revision; launch = true; }
  } else if (action === "approve-samples") {
    const data = mutation.extend({ assetIds: z.array(z.string()).min(1).max(2) }).parse(raw);
    const assets = cp.samples.indexes.map(i=>cp.images.find(p=>p.index===i)?.assetId);
    if (run.status !== "WAITING_SAMPLE_APPROVAL" || data.revision !== cp.samples.revision || !assets.every(Boolean) || JSON.stringify(data.assetIds)!==JSON.stringify(assets)) throw new PromptReviewConflict("样图版本已变化，请刷新后确认");
    cp.samples.approvedAt = new Date().toISOString(); cp.samples.confirmationId = data.confirmationId; launch = true;
  } else if(action === "sample-feedback") {
    const data=mutation.extend({indexes:z.array(z.number().int()).min(1).max(2),text:z.string().trim().min(1).max(4000),authorizePaid:z.literal(true)}).parse(raw);
    if(run.status!=="WAITING_SAMPLE_APPROVAL" || data.revision!==cp.samples.revision || new Set(data.indexes).size!==data.indexes.length || data.indexes.some(i=>!cp.samples.indexes.includes(i)))throw new PromptReviewConflict("只能修改当前版本的样图");
    cp.history??=[];cp.history.push(JSON.parse(JSON.stringify({revision:cp.revision,research:cp.research,strategy:cp.strategy,pageContentRequirements:cp.pageContentRequirements,directions:cp.directions,promptReview:cp.promptReview,images:cp.images,samples:cp.samples})));
    cp.revision++;cp.sampleFeedback={revision:cp.revision,indexes:data.indexes,text:data.text};launch=true;
  } else if (action === "revise-samples") {
    const data = mutation.extend({ pages: z.array(z.object({ index: z.number().int(), prompt: z.string().min(1).max(30000), direction: directionSchema })).min(1).max(2), authorizePaid: z.literal(true) }).parse(raw);
    if (run.status !== "WAITING_SAMPLE_APPROVAL" || data.revision !== cp.samples.revision || new Set(data.pages.map(p=>p.index)).size!==data.pages.length || data.pages.some(p=>!cp.samples.indexes.includes(p.index) || p.index!==p.direction.index)) throw new PromptReviewConflict("只能修订当前样图");
    cp.history ??= []; cp.history.push(JSON.parse(JSON.stringify({ revision: cp.revision, research:cp.research, strategy: cp.strategy, pageContentRequirements:cp.pageContentRequirements, directions: cp.directions, promptReview: cp.promptReview, images: cp.images, samples: cp.samples })));
    for (const page of data.pages) {
      if (cp.renderMode === "image-model") assertImageCopy(page.prompt, page.direction, page.index);
      const direction = syncEditedContentText({...page.direction, planningSource:cp.directions[page.index]?.planningSource});
      const errors = [...directionIssues(direction, cp.brief!), ...pageContentIssues(direction, cp.brief!, cp.pageContentRequirements?.[page.index])]; if (errors.length) throw new PageContentError(errors);
      if(cp.renderMode!=="image-model")await preflightLayout(page.direction, cp.strategy!.pages[page.index].kind);
      const image = cp.images.find(i=>i.index===page.index)!;
      image.assetId = undefined; image.rawAssetId = undefined; image.state = "pending"; image.correctionCount++;
      cp.directions[page.index] = direction;
      cp.promptReview!.pages.find(p=>p.sectionId===image.sectionId)!.prompt = page.prompt;
    }
    cp.revision++; cp.samples.revision++; cp.promptReview!.revision++; cp.promptReview!.approvedAt = new Date().toISOString(); cp.promptReview!.confirmationId = data.confirmationId; cp.samples.approvedAt = undefined; cp.samples.confirmationId = undefined; launch = true;
  } else if (action === "save-layout") {
    if(cp.renderMode==="image-model")throw new Error("本任务的文字由图像模型生成，请在提示词中修改后明确重生成，不使用本地文字覆盖");
    const data = mutation.extend({ direction: directionSchema }).parse(raw);
    if (data.revision !== cp.revision || !cp.strategy?.pages[data.direction.index]) throw new PromptReviewConflict("排版版本已变化");
    const previousDirection = cp.directions[data.direction.index];
    if (!previousDirection || JSON.stringify({ ...data.direction, textBlocks:[], imageLayout:undefined }) !== JSON.stringify({ ...directionSchema.parse(previousDirection), textBlocks:[], imageLayout:undefined })) throw new Error("本地排版只能修改文字和图片区域；新的画面内容请使用样图修订");
    syncEditedContentText(data.direction);
    const errors = [...directionIssues(data.direction, cp.brief!), ...pageContentIssues(data.direction, cp.brief!, cp.pageContentRequirements?.[data.direction.index])]; if (errors.length) throw new PageContentError(errors);
    cp.directions[data.direction.index] = data.direction; cp.revision++;
    const image = cp.images.find(i=>i.index===data.direction.index);
    if (image?.rawAssetId) {
      image.assetId = undefined; image.state = "pending";
      if (cp.samples.indexes.includes(image.index)) { cp.samples.approvedAt = undefined; cp.samples.revision++; }
      launch = true;
    } else if (cp.promptReview?.pages.length) {
      if(cp.productionAuthorization)cp.productionAuthorization.reviewPrompts=true;
      cp.promptReview.pages.find(p=>p.sectionId===image!.sectionId)!.prompt = compilePrompt(cp.brief!, cp.strategy, data.direction, cp.pageContentRequirements?.[data.direction.index],cp.productIdentity);
      cp.promptReview.approvedAt = undefined; cp.promptReview.confirmationId = undefined; cp.promptReview.revision++; status = "WAITING_PROMPTS";
    } else launch = true;
  } else if (action === "revise-plan") {
    const data = mutation.extend({ strategy: strategySchema.optional(), replan: z.boolean().optional(), direction: z.string().max(4000).optional(), authorizePlanning: z.literal(true) }).parse(raw);
    if (data.revision!==cp.revision) throw new PromptReviewConflict("整套方案版本已变化");
    const input = detailRunInputSchema.parse(run.input);
    if (!cp.inputConfirmed || !cp.brief) throw new Error("请先确认商品资料");
    if(cp.productionAuthorization)cp.productionAuthorization.reviewPrompts=true;
    if (data.replan && cp.images.some(i=>i.rawAssetId || i.assetId)) throw new Error("已有图片时请修订当前方案，不能重新策划覆盖页面职责");
    if (!data.replan && !data.strategy) throw new Error("缺少整套方案");
    const errors = data.strategy ? [...strategyIssues(data.strategy, cp.brief, input.heroCount, input.detailCount),...((cp.renderMode==="image-model" && usesEditorialPlanning(cp.libraryVersions?.template))?editorialPlanIssues(data.strategy):[])] : []; if (errors.length) throw new Error(errors.join("；"));
    cp.history ??= []; cp.history.push(JSON.parse(JSON.stringify({ revision: cp.revision, research:cp.research, strategy: cp.strategy, pageContentRequirements:cp.pageContentRequirements, directions: cp.directions, promptReview: cp.promptReview, images: cp.images, samples: cp.samples })));
    cp.strategy = data.replan ? undefined : data.strategy; cp.revision++;
    if (data.replan) cp.posterLayouts = undefined;
    if(cp.productIdentity)cp.stageApprovals={};
    if (cp.pageContentVersion) cp.pageContentRequirements = cp.strategy ? Object.fromEntries(Object.entries((cp.renderMode==="image-model" && usesEditorialPlanning(cp.libraryVersions?.template))?editorialRequirements(cp.strategy):pageContentRequirements(cp.strategy)).map(([index, requirement]) => [index, cp.images.some(i=>i.index===Number(index) && i.assetId) ? cp.pageContentRequirements?.[index] || requirement : requirement])) : undefined;
    if (data.replan) { cp.planningDirection=data.direction; cp.research=(cp.renderMode==="image-model" && usesEditorialPlanning(cp.libraryVersions?.template))?undefined:retrieveResearch(cp.brief,input.heroCount,input.detailCount); }
    for (const key of Object.keys(cp.directions)) if (!cp.images.find(i=>i.index===Number(key))?.assetId) delete cp.directions[key];
    cp.promptReview = undefined; cp.samples.approvedAt = undefined; cp.samples.revision++; launch = true;
  } else if (action === "resume") {
    if (active.includes(run.status)) throw new PromptReviewConflict("等待资料、提示词或样图确认时，普通继续不能跳过确认");
    const data = z.object({ retryUncertain: z.boolean().optional(), recoverImagesOnly: z.boolean().optional() }).parse(raw);
    if (data.retryUncertain && data.recoverImagesOnly) throw new Error("仅恢复已有图片不能同时授权新的付费请求");
    if (data.retryUncertain) cp.retryAuthorized = Object.entries(cp.requests).filter(([,r])=>r.state!=="completed").map(([k])=>k);
    cp.recoverImagesOnly = data.recoverImagesOnly || false; launch = true;
  } else throw new Error("V5 使用一次性资料表，不支持逐题建议请求");
  if (confirmationId) { cp.mutations ??= {}; cp.mutations[confirmationId] = hash; }
  if (launch) status = "PENDING";
  const saved = await prisma.detailRun.updateMany({ where: { id: runId, projectId, updatedAt: run.updatedAt, status: run.status, leaseToken: null }, data: { checkpoint: json(cp), status, error: null, ...(action === "skip-source-read" ? { stage: cp.stage } : {}), ...(launch ? { leaseUntil: new Date(Date.now()+60000) } : {}) } });
  if (!saved.count) throw new PromptReviewConflict("任务已被另一窗口更新，请刷新");
  if (launch) launchV5(runId, credentials);
  return getV5DetailRun(projectId, runId);
}
