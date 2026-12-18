import { Prisma, type GenerationTask, type TaskStatus, type TaskType } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { assertNoDetailRun } from "@/lib/detail-runs/lock";
import { readTaskTiming, startTiming, touchTiming } from "@/lib/tasks/timing";

export type MxTaskType = TaskType;

const globalTaskAbortControllers = globalThis as typeof globalThis & {
  mxpageTaskAbortControllers?: Map<string, AbortController>;
};
const taskAbortControllers =
  globalTaskAbortControllers.mxpageTaskAbortControllers ?? new Map<string, AbortController>();

if (process.env.NODE_ENV !== "production") {
  globalTaskAbortControllers.mxpageTaskAbortControllers = taskAbortControllers;
}

function toJsonValue(value: unknown) {
  return (value ?? Prisma.JsonNull) as Prisma.InputJsonValue;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function currentTiming(task: GenerationTask | null, finish = false) {
  return touchTiming(readTaskTiming(asRecord(task?.outputPayload).taskTiming) ?? startTiming(undefined, task?.startedAt?.getTime() ?? Date.now()), finish);
}

type TaskInput = {
  projectId: string;
  sectionId?: string | null;
  taskType: MxTaskType;
  inputPayload?: unknown;
  outputPayload?: unknown;
  status?: TaskStatus;
};

function taskData(input: TaskInput) {
  const status = input.status ?? "RUNNING";
  return {
    projectId: input.projectId,
    sectionId: input.sectionId ?? null,
    taskType: input.taskType,
    status,
    startedAt: status === "RUNNING" ? new Date() : null,
    inputPayload: toJsonValue(input.inputPayload),
    outputPayload: toJsonValue({ ...asRecord(input.outputPayload), ...(status === "RUNNING" ? { taskTiming: startTiming() } : {}) }),
  };
}

export async function createTask(input: TaskInput) {
  if (input.taskType !== "EXPORT") await assertNoDetailRun(input.projectId);
  return prisma.generationTask.create({ data: taskData(input) });
}

export async function claimSingleImageTask(input: Omit<TaskInput, "status"> & { sectionId: string; taskType: "GENERATE" | "REGENERATE" }) {
  await assertNoDetailRun(input.projectId);
  return prisma.$transaction(async tx => {
    // Acquire SQLite's writer lock before observing active work, so two requests
    // cannot both see an empty slot. No model or file I/O takes place in this transaction.
    await tx.$executeRaw`UPDATE "GenerationTask" SET "id" = "id" WHERE 0`;
    const active = await tx.generationTask.findFirst({
      where: { projectId: input.projectId, sectionId: input.sectionId, taskType: { in: ["GENERATE", "REGENERATE"] },
        status: "RUNNING", startedAt: { gte: new Date(Date.now() - 20 * 60_000) } },
      select: { id: true },
    });
    if (active) throw Object.assign(new Error("这张图片已有任务在运行，请等待完成后再试。"), { code: "IMAGE_TASK_IN_PROGRESS" });
    return tx.generationTask.create({ data: taskData(input) });
  });
}

export async function findRecentRunningTask(input: {
  projectId: string;
  taskType: MxTaskType;
  sectionId?: string | null;
  maxAgeMinutes?: number;
}) {
  const maxAgeMinutes = input.maxAgeMinutes ?? 10;
  const startedAfter = new Date(Date.now() - maxAgeMinutes * 60 * 1000);

  return prisma.generationTask.findFirst({
    where: {
      projectId: input.projectId,
      sectionId: input.sectionId ?? null,
      taskType: input.taskType,
      status: "RUNNING",
      startedAt: {
        gte: startedAfter,
      },
    },
    orderBy: {
      startedAt: "desc",
    },
  });
}

export async function getTask(taskId: string) {
  return prisma.generationTask.findUnique({
    where: { id: taskId },
  });
}

export async function startTask(taskId: string, patch?: unknown) {
  const current = await getTask(taskId);
  return prisma.generationTask.update({
    where: { id: taskId },
    data: {
      status: "RUNNING",
      startedAt: current?.status === "RUNNING" ? current.startedAt ?? new Date() : new Date(),
      completedAt: null,
      outputPayload: toJsonValue({
        ...asRecord(current?.outputPayload),
        ...asRecord(patch),
        taskTiming: current?.status === "RUNNING" ? currentTiming(current) : startTiming(asRecord(current?.outputPayload).taskTiming),
      }),
    },
  });
}

export async function updateTaskProgress(taskId: string, patch: Record<string, unknown>) {
  const current = await getTask(taskId);
  if (!current || current.status === "SUCCESS" || current.status === "FAILED" || current.status === "CANCELED") {
    return current;
  }

  return prisma.generationTask.update({
    where: { id: taskId },
    data: {
      outputPayload: toJsonValue({
        ...asRecord(current.outputPayload),
        ...patch,
        taskTiming: currentTiming(current),
        updatedAt: new Date().toISOString(),
      }),
    },
  });
}

export async function completeTask(taskId: string, outputPayload?: unknown) {
  const current = await getTask(taskId);
  if (current?.status === "SUCCESS" || current?.status === "FAILED" || current?.status === "CANCELED") {
    return current;
  }

  return prisma.generationTask.update({
    where: { id: taskId },
    data: {
      status: "SUCCESS",
      completedAt: new Date(),
      outputPayload: toJsonValue({
        ...asRecord(current?.outputPayload),
        ...asRecord(outputPayload),
        taskTiming: currentTiming(current, true),
        completedAt: new Date().toISOString(),
      }),
    },
  });
}

export async function failTask(taskId: string, errorMessage: string, outputPayload?: unknown) {
  const current = await getTask(taskId);
  if (current?.status === "SUCCESS" || current?.status === "FAILED" || current?.status === "CANCELED") {
    return current;
  }

  return prisma.generationTask.update({
    where: { id: taskId },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage,
      outputPayload: toJsonValue({
        ...asRecord(current?.outputPayload),
        ...asRecord(outputPayload),
        taskTiming: currentTiming(current, true),
        failedAt: new Date().toISOString(),
      }),
    },
  });
}

export async function cancelTask(taskId: string) {
  const task = await getTask(taskId);
  if (!task) {
    throw new Error("Task not found.");
  }
  if (task.status === "SUCCESS" || task.status === "FAILED" || task.status === "CANCELED") {
    return task;
  }

  const output = asRecord(task.outputPayload);
  const currentTaskId = typeof output.currentTaskId === "string" ? output.currentTaskId : null;
  const currentTask = currentTaskId ? await getTask(currentTaskId) : null;
  const canceled = await prisma.generationTask.update({
    where: { id: taskId },
    data: {
      status: "CANCELED",
      completedAt: new Date(),
      errorMessage: "Canceled by user.",
      outputPayload: toJsonValue({ ...output, taskTiming: currentTiming(task, true) }),
    },
  });

  if (currentTaskId) {
    await prisma.generationTask.updateMany({
      where: { id: currentTaskId, status: { in: ["PENDING", "RUNNING"] } },
      data: {
        status: "CANCELED",
        completedAt: new Date(),
        errorMessage: "Canceled by user.",
      },
    });
    taskAbortControllers.get(currentTaskId)?.abort(new Error("Task canceled."));
  }

  taskAbortControllers.get(taskId)?.abort(new Error("Task canceled."));

  const sectionIds = [task.sectionId, currentTask?.sectionId].filter(
    (sectionId): sectionId is string => typeof sectionId === "string",
  );
  for (const sectionId of new Set(sectionIds)) {
    const section = await prisma.pageSection.findUnique({
      where: { id: sectionId },
      select: { currentImageAssetId: true },
    });
    if (section) {
      await prisma.pageSection.update({
        where: { id: sectionId },
        data: { status: section.currentImageAssetId ? "SUCCESS" : "IDLE" },
      });
    }
  }

  return canceled;
}

export function registerTaskAbortController(taskId: string) {
  const controller = new AbortController();
  taskAbortControllers.set(taskId, controller);
  return controller.signal;
}

export function releaseTaskAbortController(taskId: string) {
  taskAbortControllers.delete(taskId);
}

export async function recoverStaleBulkGenerationTask(task: GenerationTask | null) {
  if (
    !task ||
    task.taskType !== "GENERATE" ||
    task.sectionId !== null ||
    (task.status !== "PENDING" && task.status !== "RUNNING")
  ) {
    return task;
  }

  const output = asRecord(task.outputPayload);
  const heartbeatAt = typeof output.heartbeatAt === "string" ? Date.parse(output.heartbeatAt) : Number.NaN;
  const fallbackActivityAt = task.updatedAt.getTime();
  const lastActivityAt = Number.isFinite(heartbeatAt) ? heartbeatAt : fallbackActivityAt;
  const staleAfterMs = Number.isFinite(heartbeatAt) ? 90_000 : 5 * 60_000;
  if (Date.now() - lastActivityAt <= staleAfterMs) {
    return task;
  }

  const message = "批量生成后台执行已中断，系统已结束遗留任务，请重新生成未完成模块。";
  const currentTaskId = typeof output.currentTaskId === "string" ? output.currentTaskId : null;
  const currentTask = currentTaskId ? await getTask(currentTaskId) : null;

  await prisma.generationTask.update({
    where: { id: task.id },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage: message,
      outputPayload: toJsonValue({
        ...output,
        currentStep: "stale_task_recovered",
        staleRecoveredAt: new Date().toISOString(),
      }),
    },
  });

  if (currentTaskId) {
    await prisma.generationTask.updateMany({
      where: { id: currentTaskId, status: { in: ["PENDING", "RUNNING"] } },
      data: { status: "FAILED", completedAt: new Date(), errorMessage: message },
    });
    taskAbortControllers.get(currentTaskId)?.abort(new Error("Task canceled."));
  }

  if (currentTask?.sectionId) {
    const section = await prisma.pageSection.findUnique({
      where: { id: currentTask.sectionId },
      select: { currentImageAssetId: true },
    });
    if (section) {
      await prisma.pageSection.update({
        where: { id: currentTask.sectionId },
        data: { status: section.currentImageAssetId ? "SUCCESS" : "IDLE" },
      });
    }
  }

  taskAbortControllers.get(task.id)?.abort(new Error("Task canceled."));
  return getTask(task.id);
}

export async function getTaskWithStaleRecovery(taskId: string) {
  return recoverStaleBulkGenerationTask(await getTask(taskId));
}

export async function assertTaskNotCanceled(taskId: string) {
  const task = await getTask(taskId);
  if (task?.status === "CANCELED") {
    throw new Error("Task canceled.");
  }
  if (task?.status === "FAILED") {
    throw new Error(task.errorMessage || "Task stopped.");
  }
  return task;
}

export function runTaskInBackground(handler: () => Promise<void>) {
  void handler().catch((error) => {
    console.error("[Task Runner] Unhandled background task error", error);
  });
}
