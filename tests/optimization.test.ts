import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdtemp, mkdir, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { readLastLines } from "../lib/monitor/log-tail";
import { imageCapabilities, commonImageOptions } from "../lib/ai/image-capabilities";
import { imageOutcome } from "../lib/tasks/image-outcome";
import { buildTaskQueue } from "../lib/tasks/queue";

let directory: string;
let db: typeof import("../lib/db/prisma").prisma;
let recover: typeof import("../lib/services/image-task-recovery");
let runtime: typeof import("../lib/services/provider-runtime");
let projectId: string, sectionId: string, snapshot: any;
const credential = { apiKey: "mock-only", baseUrl: "https://api.evolink.ai" };
const originalFetch = globalThis.fetch;
const requests: string[] = [];
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6L8AAAAASUVORK5CYII=";
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "mxpage-optimization-"));
  const filename = path.join(directory, "test.db");
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
  const sqlite = new DatabaseSync(filename);
  for (const name of (await readdir("prisma/migrations")).sort()) if (!name.includes(".")) sqlite.exec(await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"));
  sqlite.close();
  process.env.DATABASE_URL = `file:${filename.replaceAll("\\", "/")}`;
  process.env.STORAGE_ROOT = path.join(directory, "storage");
  delete process.env.LOCK_BASE_URL; delete process.env.FORCED_API_BASE; delete process.env.FORCED_API_BASE_URL;
  db = (await import("../lib/db/prisma")).prisma;
  recover = await import("../lib/services/image-task-recovery"); runtime = await import("../lib/services/provider-runtime");
  const provider = await db.providerConfig.create({ data: { name: "Mock", baseUrl: credential.baseUrl, apiKeyEncrypted: "unused", textProtocol: "auto", isActive: true } });
  snapshot = { id: provider.id, baseUrl: credential.baseUrl, models: [], textProtocol: "responses", structuredOutputMode: "json_schema", imageProtocol: "evolink_tasks", imageModelSettings: { "original-model-A": { protocol: "evolink_tasks" } } };
  const project = await db.project.create({ data: { name: "Mock project", platform: "general_ecommerce", style: "clean", sections: { create: { sectionKey: "hero-1", type: "HERO", title: "Image", goal: "test", copy: "copy", visualPrompt: "test", order: 0 } } }, include: { sections: true } });
  projectId = project.id; sectionId = project.sections[0].id;
  globalThis.fetch = async (input, init) => {
    const url = String(input); requests.push(url);
    assert.equal(init?.method || "GET", "GET", "recovery must never submit/probe/upload");
    if (url.startsWith("https://api.evolink.ai/v1/tasks/")) return Response.json({ id: decodeURIComponent(url.split("/").at(-1)!), status: "completed", results: ["https://mock-result.test/image.png"] });
    assert.equal(url, "https://mock-result.test/image.png");
    return new Response(Buffer.from(png, "base64"));
  };
});
after(async () => { globalThis.fetch = originalFetch; await db?.$disconnect(); if (directory && path.dirname(directory) === path.resolve(tmpdir()) && path.basename(directory).startsWith("mxpage-optimization-")) await rm(directory, { recursive: true, force: true }); });
async function pendingTask(overrides: Record<string, unknown> = {}) {
  return db.generationTask.create({ data: { projectId, sectionId, taskType: "GENERATE", status: "FAILED", inputPayload: { providerSnapshot: snapshot }, outputPayload: { imageRecovery: { model: "original-model-A", prompt: "original prompt", copy: "original copy", baseImageAssetId: null }, upstreamImageTask: { id: `receipt-${requests.length}`, protocol: "evolink_tasks", status: "pending" }, imageOutcome: "pending_query", ...overrides } } });
}
test("bounded log tail handles UTF-8 split blocks, CRLF, partial lines and zero limit", async () => {
  const file = path.join(directory, "usage.jsonl");
  const rows = Array.from({ length: 7000 }, (_, i) => JSON.stringify({ id: i, text: "中文图像".repeat(5) }));
  await writeFile(file, `${rows.join("\r\n")}\r\n`, "utf8");
  assert.deepEqual(await readLastLines(file, 3), rows.slice(-3));
  assert.deepEqual(await readLastLines(file, 0), []);
  await writeFile(file, `${rows.join("\n")}\n{"partial":`, "utf8");
  assert.deepEqual(await readLastLines(file, 2), [rows.at(-1), '{"partial":']);
});
test("documented capabilities restrict options; unknown routes retain compatibility", () => {
  const known = imageCapabilities("https://api.evolink.ai", { modelId: "gpt-image-2.5-flare" });
  assert.equal(known.evidence, "documented"); assert.equal(known.routeVerified, false);
  const unknown = imageCapabilities("https://private.test/v1", { modelId: "custom-unchanged" });
  assert.equal(unknown.evidence, "inferred"); assert.equal(unknown.maxReferences, null); assert.ok(unknown.qualities.includes("max"));
  assert.deepEqual(commonImageOptions([known, unknown], "qualities"), known.qualities);
});

test("image history route reads only visible project sections and never dispatches a provider request", async () => {
  assert.equal(process.env.STORAGE_ROOT, path.join(directory, "storage"));
  assert.ok(process.env.DATABASE_URL?.includes(path.basename(directory)));
  const monitor = path.join(directory, "storage", "monitor");
  await mkdir(monitor, { recursive: true });
  await writeFile(path.join(monitor, "api-usage.jsonl"), [projectId, "other-project"].map(id => JSON.stringify({
    id, projectId: id, sectionId, category: "image_generation", model: "original-model-A", timestamp: new Date().toISOString(),
    success: false, statusCode: 0, durationMs: 1200, actualCostUsd: null,
    credentialFingerprint: "private-history-fixture", errorMessage: "private-history-fixture", providerBaseUrl: "https://private-history-fixture.test", endpoint: "/images",
  })).join("\n") + "\n");
  const { GET } = await import("../app/api/projects/[id]/image-history/route");
  await pendingTask({ imageRecovery: { prompt: "private-history-fixture" }, upstreamImageTask: { id: "private-history-fixture", status: "pending" } });
  const requestCount = requests.length;
  const response = await GET(new Request("http://local.test"), { params: { id: projectId } });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(body.data.images.length, 1);
  assert.equal(body.data.images[0].calls.length, 1);
  assert.equal(body.data.images[0].calls[0].id, projectId);
  assert.equal(JSON.stringify(body).includes("private-history-fixture"), false);
  assert.equal(body.data.images[0].calls[0].costUsd, null);
  assert.equal(body.data.images[0].attempts[0].state, "query");
  assert.equal(body.data.images[0].attempts[0].hasReceipt, true);
  assert.equal(body.data.images[0].saved, false);
  const unrelated = await GET(new Request("http://local.test?sectionId=other"), { params: { id: projectId } });
  assert.deepEqual((await unrelated.json()).data.images, []);
  const missing = await GET(new Request("http://local.test"), { params: { id: "missing" } });
  assert.equal(missing.status, 404);
  const hidden = await db.project.create({ data: { name: "Hidden", platform: "__mxpage_system_task__", style: "test" } });
  assert.equal((await GET(new Request("http://local.test"), { params: { id: hidden.id } })).status, 404);
  assert.equal(requests.length, requestCount);
});

test("queue retains old actionable records and pages finished records with filters and stable ties", async () => {
  const project = await db.project.create({ data: { name: "Queue Fixture", platform: "general_ecommerce", style: "test" } });
  const common = { projectId: project.id, createdAt: new Date("2024-01-01"), updatedAt: new Date("2024-01-01") };
  await db.generationTask.createMany({ data: [
    ...Array.from({ length: 220 }, (_, i) => ({ ...common, id: `queue-done-${i}`, createdAt: new Date("2025-01-01"), taskType: "EXPORT" as const, status: "SUCCESS" as const })),
    { ...common, id: "queue-old-failure", taskType: "GENERATE", status: "FAILED" },
    { ...common, id: "queue-old-receipt", taskType: "GENERATE", status: "SUCCESS", outputPayload: { upstreamImageTask: { id: "receipt", status: "pending" }, imageRecovery: {} } },
    { ...common, id: "queue-batch", taskType: "BATCH_CREATE", status: "SUCCESS", inputPayload: { workflow: "detail-batch-v1" }, outputPayload: { items: [{ runId: "queue-child", status: "COMPLETED" }] } },
    { ...common, id: "queue-hidden-child", taskType: "GENERATE", status: "FAILED", inputPayload: { batchId: "queue-batch" } },
  ] });
  const run = { ...common, id: "queue-child", idempotencyKey: "unrelated-key", stage: "GENERATE", status: "FAILED", input: {}, checkpoint: {} };
  await db.detailRun.create({ data: run });
  const { GET } = await import("../app/api/tasks/queue/route");
  const fetchQueue = async (query = "") => {
    const response = await GET(new Request(`http://local.test/api/tasks/queue${query}`));
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  const open = (await fetchQueue()).filter((item: { sourceId: string }) => item.sourceId.startsWith("queue-"));
  assert.deepEqual(open.map((item: { sourceId: string }) => item.sourceId).sort(), ["queue-batch", "queue-old-failure", "queue-old-receipt"]);
  const history = "?group=history&search=queue%20fixture&kind=export";
  const ids: string[] = [];
  let cursor = "";
  do {
    const page = await fetchQueue(`${history}&cursor=${encodeURIComponent(cursor)}`);
    assert.equal(page.items.length, 20);
    ids.push(...page.items.map((item: { sourceId: string }) => item.sourceId));
    cursor = page.nextCursor ?? "";
  } while (cursor && ids.length <= 220);
  assert.equal(ids.length, 220);
  assert.equal(new Set(ids).size, 220);
  await db.detailRun.update({ where: { id: run.id }, data: { status: "COMPLETED" } });
  assert.equal((await fetchQueue()).some((item: { sourceId: string }) => item.sourceId === "queue-batch"), false);
  const batches = await fetchQueue("?group=history&kind=batch");
  assert.equal(batches.items.some((item: { sourceId: string }) => item.sourceId === "queue-batch"), true);
});
test("outcomes distinguish receipts, definite rejection, and transport uncertainty", () => {
  assert.equal(imageOutcome(new Error("timeout")), "uncertain");
  assert.equal(imageOutcome({ status: 401 }), "failed");
  assert.equal(imageOutcome({ status: 408 }), "uncertain");
  assert.equal(imageOutcome(new Error("invalid size"), undefined, false), "failed");
  assert.equal(imageOutcome({ status: 404 }, { id: "t", protocol: "evolink_tasks", status: "pending" }), "pending_query");
});
test("query-only recovery saves once, preserves original model and is idempotent", async () => {
  const task = await pendingTask();
  await db.providerConfig.update({ where: { id: snapshot.id }, data: { textProtocol: "chat_completions" } });
  const result = await runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id));
  assert.equal(result.status, "SUCCESS"); assert.equal((result.outputPayload as any).usedModel, "original-model-A");
  const versionCount = await db.sectionVersion.count({ where: { sectionId } });
  const count = requests.length;
  await runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id));
  assert.equal(requests.length, count); assert.equal(await db.sectionVersion.count({ where: { sectionId } }), versionCount);
});
test("generated images share a project folder across pages and remain accessible by their saved paths", async () => {
  assert.equal(process.env.STORAGE_ROOT, path.join(directory, "storage"));
  assert.ok(process.env.DATABASE_URL?.includes(path.basename(directory)));
  const { saveGeneratedImage, readStorageFile } = await import("../lib/storage/asset-manager");
  const onPage = await saveGeneratedImage({ projectId, sectionId, prompt: "Page", source: { b64Json: png } });
  const standalone = await saveGeneratedImage({ projectId, sectionId: null, prompt: "Standalone", source: { b64Json: png } });
  assert.equal(onPage.sectionId, sectionId);
  assert.equal(path.dirname(onPage.filePath), path.join("generated", projectId));
  assert.equal(path.dirname(standalone.filePath), path.dirname(onPage.filePath));
  const oldPath = path.join("generated", projectId, sectionId, "old.png");
  await mkdir(path.join(directory, "storage", path.dirname(oldPath)), { recursive: true });
  const bytes = Buffer.from(png, "base64");
  await writeFile(path.join(directory, "storage", oldPath), bytes);
  for (const filePath of [onPage.filePath, standalone.filePath, oldPath]) {
    assert.deepEqual(await readStorageFile(filePath), bytes);
  }
});

test("query-only recovery saves a Xiaohongshu image in the work folder", async () => {
  const task = await pendingTask();
  await db.generationTask.update({ where: { id: task.id }, data: {
    sectionId: null,
    taskType: "XHS_GENERATE",
    inputPayload: { providerSnapshot: snapshot, workflow: "image-operation-v1", parentTaskId: "parent-task", xiaohongshuWorkId: "original-work" },
  } });
  const recovered = await runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id));
  const { imageAssetId } = recovered.outputPayload as { imageAssetId: string };
  const asset = await db.productAsset.findUniqueOrThrow({ where: { id: imageAssetId } });
  assert.equal(path.dirname(asset.filePath), path.join("generated", "xhs-original-work"));
});

test("late recovered image cannot replace a newer current version", async () => {
  const before = await db.pageSection.findUniqueOrThrow({ where: { id: sectionId } });
  const task = await pendingTask();
  await runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id));
  assert.equal((await db.pageSection.findUniqueOrThrow({ where: { id: sectionId } })).currentImageAssetId, before.currentImageAssetId);
  assert.equal((await db.sectionVersion.findFirst({ where: { sectionId }, orderBy: { versionNumber: "desc" } }))?.isActive, false);
});
test("active queries, missing receipts and wrong provider never dispatch", async () => {
  const task = await pendingTask({ queryOwner: "other", queryUntil: Date.now() + 60000 });
  const count = requests.length;
  await assert.rejects(runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id)), /仍在执行/);
  await assert.rejects(runtime.runWithProviderCredentials({ ...credential, baseUrl: "https://wrong.test" }, () => recover.queryImageTask(task.id)), /原模型服务/);
  const noReceipt = await pendingTask({ upstreamImageTask: null });
  await assert.rejects(runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(noReceipt.id)), /没有可查询/);
  assert.equal(requests.length, count);
});

test("concurrent recovery requests share one query and one version", async () => {
  const task = await pendingTask(), count = requests.length;
  const versions = await db.sectionVersion.count({ where: { sectionId } });
  const results = await Promise.allSettled([1, 2].map(() => runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id))));
  assert.ok(results.some(result => result.status === "fulfilled"));
  assert.equal(requests.slice(count).filter(url => url.includes("/v1/tasks/")).length, 1);
  assert.equal(await db.sectionVersion.count({ where: { sectionId } }), versions + 1);
});

test("recovery reuses an already downloaded image and committed version without any upstream call", async () => {
  const task = await pendingTask();
  const { saveGeneratedImage } = await import("../lib/storage/asset-manager");
  const asset = await saveGeneratedImage({ projectId, sectionId, prompt: "saved", source: { b64Json: png }, metadata: { recoveryTaskId: task.id } });
  const latest = await db.sectionVersion.findFirst({ where: { sectionId }, orderBy: { versionNumber: "desc" } });
  const version = await db.sectionVersion.create({ data: { sectionId, imageAssetId: asset.id, versionNumber: (latest?.versionNumber ?? 0) + 1, promptSnapshot: {}, copySnapshot: {}, isActive: false } });
  const count = requests.length, versions = await db.sectionVersion.count({ where: { sectionId } });
  const result = await runtime.runWithProviderCredentials(credential, () => recover.queryImageTask(task.id));
  assert.equal(requests.length, count); assert.equal((result.outputPayload as any).versionId, version.id);
  assert.equal(await db.sectionVersion.count({ where: { sectionId } }), versions);
});
test("queue separates pending/uncertain results from definite failures", async () => {
  const task = await pendingTask();
  const feed = buildTaskQueue([{ ...task, project: { name: "test", platform: "general_ecommerce" } }], []);
  assert.equal(feed[0].status, "PENDING_QUERY"); assert.equal(feed[0].failed, 0); assert.equal(feed[0].pendingQuery, 1); assert.equal(feed[0].canQueryImage, true);
  const unknown = buildTaskQueue([{ ...task, outputPayload: { imageOutcome: "uncertain" }, project: { name: "test", platform: "general_ecommerce" } }], []);
  assert.equal(unknown[0].status, "UNCERTAIN"); assert.equal(unknown[0].failed, 0);
});

test("Xiaohongshu saves generated files locally and can edit that stored image without losing the original model", async t => {
  const { generateXiaohongshuImages, editXiaohongshuImage } = await import("../lib/services/xiaohongshu-service");
  const { xiaohongshuPlanSchema } = await import("../lib/ai/schemas/xiaohongshu");
  const ids: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
    assert.equal(init?.method, "POST");
    if (String(url).endsWith("/chat/completions")) {
      assert.equal(JSON.parse(String(init?.body)).model, "text-original");
      return Response.json({ choices: [{ message: { content: JSON.stringify({ finalPrompt: "A clear image with legible text and preserved product details." }) } }] });
    }
    if (String(url).endsWith("/images/edits")) {
      assert.ok(init?.body instanceof FormData);
      assert.equal(init.body.get("model"), "image-original");
      assert.ok(init.body.get("image") instanceof Blob);
      assert.match(String(init.body.get("prompt")), /Replace questions, rhetorical hooks/);
    } else {
      assert.ok(String(url).endsWith("/images/generations"));
      const generation = JSON.parse(String(init?.body));
      assert.match(generation.prompt, /正文和标签不复述标题/);
      assert.match(generation.prompt, /Replace questions, rhetorical hooks/);
      ids.push(generation.model);
    }
    return Response.json({ data: [{ b64_json: png }] });
  });
  const providerSnapshot = { ...snapshot, textProtocol: "chat_completions", imageModelSettings: { "image-original": { protocol: "openai_images" } }, models: [
    { modelId: "text-original", capabilities: { text: true, vision: true }, isDefaultPlanning: true },
    { modelId: "image-original", capabilities: { image_gen: true, image_edit: true }, isDefaultHeroImage: true, isDefaultImageEdit: true },
  ] };
  const plan = xiaohongshuPlanSchema.parse({ topic: "Mock", pages: [
    { pageNumber: 1, title: "Original", imagePrompt: "test image" },
    { pageNumber: 2, title: "Second page", imagePrompt: "another test image" },
  ] });
  const images = await runtime.runWithProviderCredentials({ ...credential, providerSnapshot }, () => generateXiaohongshuImages(plan));
  assert.ok(images[0].imageUrl.startsWith("/api/files/generated/xhs-"));
  assert.equal(path.posix.dirname(images[1].imageUrl), path.posix.dirname(images[0].imageUrl));
  assert.deepEqual(ids, ["image-original", "image-original"]);
  const edited = await runtime.runWithProviderCredentials({ ...credential, providerSnapshot }, () => editXiaohongshuImage({ imageUrl: images[0].imageUrl, prompt: "Keep the product" }));
  assert.equal(path.posix.dirname(edited.imageUrl), path.posix.dirname(images[0].imageUrl));
  assert.notEqual(edited.imageUrl, images[0].imageUrl);
  assert.equal(edited.model, "image-original");
});

