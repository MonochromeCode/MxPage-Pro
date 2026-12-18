import assert from "node:assert/strict";
import test from "node:test";

test("local schedules select fresh topics, claim once, and never replay uncertain work", async () => {
  // The suite runner applies migrations to this disposable database before importing services.
  assert.match(process.env.DATABASE_URL ?? "", /mxpage-test-suite-.*suite\.db$/);
  assert.match(process.env.STORAGE_ROOT ?? "", /mxpage-test-suite-.*storage$/);
  const { randomUUID } = await import("node:crypto");
  const { prisma } = await import("@/lib/db/prisma");
  const { scheduleGeneration, scheduleTime, tickXhsSchedules } = await import("@/lib/services/xhs-schedules");
  const { POST } = await import("../app/api/xiaohongshu/schedules/route");
  const { NextRequest } = await import("next/server");
  const now = Date.now(), time = new Date(now + 120_000).toISOString();
  assert.throws(() => scheduleTime(new Date(now - 1).toISOString(), now), /执行时间/);
  const first = await scheduleGeneration({ dueAt: time });
  const second = await scheduleGeneration({ dueAt: time });
  assert.equal(first.label, "到点获取在线选题");
  assert.equal(second.label, first.label);
  const rejected = await POST(new NextRequest("http://127.0.0.1:3000/api/xiaohongshu/schedules", {
    method: "POST", headers: { host: "127.0.0.1:3000", origin: "http://elsewhere.test", "Content-Type": "application/json" }, body: '{"action":"tick"}',
  }));
  assert.equal(rejected.status, 403);
  const due = new Date(now - 1000), old = new Date(now - 6 * 60_000);
  await prisma.xhsSchedule.update({ where: { id: first.id }, data: { dueAt: due } });
  assert.equal(await tickXhsSchedules({}), true, "report the missing key without claiming the generation");
  const waiting = await prisma.xhsSchedule.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(waiting.status, "queued");
  assert.match(waiting.message ?? "", /API Key/);
  assert.equal(await tickXhsSchedules({}), false, "identical checks do not update the same row repeatedly");
  const missingKey = await scheduleGeneration({ dueAt: time });
  await prisma.xhsSchedule.update({ where: { id: missingKey.id }, data: { dueAt: due } });
  await tickXhsSchedules({});
  await prisma.xhsSchedule.update({ where: { id: missingKey.id }, data: { dueAt: old } });
  await prisma.xhsSchedule.update({ where: { id: second.id }, data: { dueAt: old } });
  const publish = await prisma.xhsSchedule.create({ data: {
    kind: "publish", dueAt: new Date(now), label: "mock publication", projectId: "mock-project", approvalId: randomUUID(), contentHash: "a".repeat(64),
  } });
  const interrupted = await prisma.xhsSchedule.create({ data: { kind: "publish", dueAt: old, updatedAt: old, status: "running", label: "mock crash" } });
  const calls: string[] = [];
  const operations = {
    fetchTrendTopics: async () => [{ id: "online-test", title: "通勤穿搭测试", brief: "从热榜话题写一个可讨论的具体问题。" }],
    createDetailRun: async (id: string, input: unknown) => {
      assert.deepEqual(input, { mode: "xhs", idempotencyKey: `xhs:${id}` });
      const project = await prisma.project.findUniqueOrThrow({ where: { id } });
      assert.equal(project.name, "通勤穿搭测试");
      assert.match(project.description ?? "", /可讨论的具体问题/);
      calls.push("generate");
      return null;
    },
    submitXhsPublish: async (input: { approvalId?: string }) => {
      assert.equal(input.approvalId, publish.approvalId);
      calls.push("publish");
      return { status: "uncertain" as const, updatedAt: time, browserAttached: true };
    },
    getXhsPublishState: async () => ({ status: "idle" as const, updatedAt: time, browserAttached: false }),
  };
  const credentials = { apiKey: "mock-only" };
  await Promise.all([tickXhsSchedules(credentials, operations), tickXhsSchedules(credentials, operations)]);
  await tickXhsSchedules(credentials, operations);
  await tickXhsSchedules(credentials, operations);
  assert.deepEqual(calls.sort(), ["generate", "publish"]);
  const expiredWithoutKey = await prisma.xhsSchedule.findUniqueOrThrow({ where: { id: missingKey.id } });
  assert.equal(expiredWithoutKey.status, "missed");
  assert.match(expiredWithoutKey.message ?? "", /API Key/);
  for (const [id, status] of [[first.id, "started"], [second.id, "missed"], [publish.id, "uncertain"], [interrupted.id, "uncertain"]]) {
    assert.equal((await prisma.xhsSchedule.findUniqueOrThrow({ where: { id } })).status, status);
  }
  const offline = await scheduleGeneration({ dueAt: time });
  await prisma.xhsSchedule.update({ where: { id: offline.id }, data: { dueAt: due } });
  await tickXhsSchedules(credentials, { ...operations, fetchTrendTopics: async () => { throw new Error("offline"); } });
  const offlineResult = await prisma.xhsSchedule.findUniqueOrThrow({ where: { id: offline.id } });
  assert.equal(offlineResult.status, "failed");
  assert.equal(offlineResult.projectId, null);
  assert.equal(await prisma.project.count({ where: { id: `xhs-schedule-${offline.id}` } }), 0);
  assert.deepEqual(calls.sort(), ["generate", "publish"]);
  const partial = await scheduleGeneration({ dueAt: time });
  await prisma.xhsSchedule.update({ where: { id: partial.id }, data: { dueAt: due } });
  await tickXhsSchedules(credentials, { ...operations, createDetailRun: async () => { throw new Error("模型配置不可用"); } });
  const partialResult = await prisma.xhsSchedule.findUniqueOrThrow({ where: { id: partial.id } });
  assert.equal(partialResult.status, "failed");
  assert.equal(partialResult.projectId, `xhs-schedule-${partial.id}`);
  assert.equal(await prisma.project.count({ where: { id: partialResult.projectId } }), 1);
  await prisma.$disconnect();
});
