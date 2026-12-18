import { prisma } from "@/lib/db/prisma";
import { createDetailRun } from "@/lib/detail-runs/service";
import { fetchTrendTopics, pickTrendTopic } from "./xhs-online-topics";
import { getXhsPublishState, readScheduledPublishApproval, submitXhsPublish } from "./xiaohongshu-publisher";
import { runWithProviderCredentials, type RequestProviderCredentials } from "./provider-runtime";
import { requestErrorMessage } from "@/lib/utils/request-error";

export const scheduleSelect = { id: true, kind: true, status: true, dueAt: true, projectId: true, label: true, message: true } as const;
const graceMs = 5 * 60_000;
const interruptedMs = 5 * 60_000;

export function hasScheduleCredentials(credentials: RequestProviderCredentials) {
  return Boolean(credentials.apiKey || Object.values(credentials.keys ?? {}).some(entry => entry.apiKey));
}

export function scheduleTime(value: string, now = Date.now()) {
  const dueAt = new Date(value);
  if (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() < now + 15_000 || dueAt.getTime() > now + 90 * 86_400_000)
    throw new Error("请选择 15 秒后至 90 天内的执行时间。");
  return dueAt;
}

export async function scheduleGeneration(input: { dueAt: string }) {
  const dueAt = scheduleTime(input.dueAt);
  return prisma.xhsSchedule.create({ data: { kind: "generate", dueAt, label: "到点获取在线选题" }, select: scheduleSelect });
}

export async function schedulePublication(input: { dueAt: string; projectId: string; contentHash: string }) {
  const dueAt = scheduleTime(input.dueAt);
  const approvalId = await readScheduledPublishApproval(input.projectId, input.contentHash);
  const project = await prisma.project.findUniqueOrThrow({ where: { id: input.projectId }, select: { name: true } });
  const existing = await prisma.xhsSchedule.findUnique({ where: { approvalId }, select: scheduleSelect });
  if (existing) {
    if (existing.status === "queued" && +existing.dueAt === +dueAt) return existing;
    throw new Error("这份草稿已有定时发布记录。请先取消待发布预约，或重新准备草稿。");
  }
  return prisma.xhsSchedule.create({ data: { kind: "publish", dueAt, projectId: input.projectId, label: project.name, contentHash: input.contentHash, approvalId }, select: scheduleSelect });
}

const execution = { createDetailRun, submitXhsPublish, getXhsPublishState, fetchTrendTopics };
export async function tickXhsSchedules(credentials: RequestProviderCredentials, operations = execution) {
  const now = new Date();
  const canGenerate = hasScheduleCredentials(credentials);
  const cutoff = new Date(+now - graceMs);
  const noKeyMessage = "当前窗口没有模型 API Key；请保留已配置密钥的应用窗口运行。";
  const waitingForKey = canGenerate ? { count: 0 } : await prisma.xhsSchedule.updateMany({
    where: { kind: "generate", status: "queued", dueAt: { lte: now, gte: cutoff }, message: null },
    data: { message: noKeyMessage },
  });
  const missedForKey = await prisma.xhsSchedule.updateMany({ where: { status: "queued", kind: "generate", dueAt: { lt: cutoff }, message: noKeyMessage }, data: {
    status: "missed", message: "执行窗口内未能接手生成；有窗口报告未配置模型 API Key。请检查 API 配置后重新预约。",
  } });
  const missed = await prisma.xhsSchedule.updateMany({ where: { status: "queued", dueAt: { lt: cutoff } }, data: {
    status: "missed", message: "错过执行时间，未补跑。请重新安排。",
  } });
  const interrupted = await prisma.xhsSchedule.updateMany({ where: { status: "running", updatedAt: { lt: new Date(+now - interruptedMs) } }, data: {
    status: "uncertain", message: "执行中断，请先查看作品或账号记录。系统不会自动重试。",
  } });
  const changed = Boolean(waitingForKey.count || missedForKey.count || missed.count || interrupted.count);
  const job = await prisma.xhsSchedule.findFirst({ where: { status: "queued", ...(!canGenerate ? { kind: "publish" } : {}),
    dueAt: { lte: now, gte: new Date(+now - graceMs) },
  }, orderBy: [{ dueAt: "asc" }, { id: "asc" }] });
  if (!job) return changed;
  const projectId = job.kind === "generate" ? `xhs-schedule-${job.id}` : job.projectId;
  const claim = await prisma.xhsSchedule.updateMany({ where: { id: job.id, status: "queued" }, data: { status: "running", message: null } });
  if (!claim.count) return changed;
  let status = "failed", message = "任务未完成。";
  try {
    if (!projectId) throw new Error("找不到预约作品。");
    if (job.kind === "generate") {
      const topics = await operations.fetchTrendTopics().catch(() => []);
      await prisma.$transaction(async tx => {
        const recent = await tx.xhsSchedule.findMany({ where: { id: { not: job.id }, kind: "generate", topicId: { not: null } }, orderBy: { updatedAt: "desc" }, take: 60, select: { topicId: true } });
        const selected = pickTrendTopic(topics, recent.map(row => row.topicId));
        if (!selected) throw new Error("没有获取到在线选题，本次未生成。请重新安排。");
        const active = await tx.xhsSchedule.updateMany({ where: { id: job.id, status: "running" }, data: { projectId, topicId: selected.id, label: selected.title } });
        if (!active.count) throw new Error("预约已结束，未启动生成。");
        await tx.project.upsert({ where: { id: projectId }, update: {}, create: {
          id: projectId, name: selected.title, platform: "xiaohongshu", style: "generic_clean",
          description: `内容目的：问题解答\n账号口吻：自然分享\n已核实素材：未补充；不要虚构亲历、商品参数或引用。\n创作要求：${selected.brief}`,
        } });
      });
      await runWithProviderCredentials(credentials, () => operations.createDetailRun(projectId, { mode: "xhs", idempotencyKey: `xhs:${projectId}` }, credentials));
      status = "started"; message = "已启动生成，打开作品查看最新进度。";
    } else if (job.kind === "publish") {
      if (!job.contentHash || !job.approvalId) throw new Error("缺少定时发布授权。");
      const result = await operations.submitXhsPublish({ projectId, contentHash: job.contentHash, approvalId: job.approvalId, confirmed: true });
      status = result.status === "published" ? "published" : "uncertain";
      message = result.message ?? "请核对账号中的发布结果。";
    } else throw new Error("不支持的预约类型。");
  } catch (error) {
    if (job.kind === "publish") {
      const state = await operations.getXhsPublishState().catch(() => null);
      if (!state || state.projectId === projectId && ["submitting", "uncertain"].includes(state.status)) status = "uncertain";
    }
    message = status === "uncertain" ? "发布结果待核实，请检查账号，系统不会自动重发。" : requestErrorMessage(error);
  }
  await prisma.xhsSchedule.updateMany({ where: { id: job.id, status: "running" }, data: { status, message } });
  return true;
}
