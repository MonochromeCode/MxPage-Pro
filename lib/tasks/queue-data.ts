import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { buildTaskQueue, queueRelationships, taskShouldShow, type TaskQueueItem } from "./queue";

const include = { project: { select: { name: true, platform: true } } };
const runInclude = { project: { select: { ...include.project.select,
  sections: { select: { id: true, currentImageAssetId: true } },
  detailRuns: { orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }], take: 1, select: { id: true } },
} } };
type QueueDb = Pick<Prisma.TransactionClient, "generationTask" | "detailRun" | "$queryRaw">;
type Id = { id: string };
type Key = { id: string; source: "run" | "task"; time: bigint };
const byIds = (ids: Id[]) => ids.map(row => row.id);
const timeKey = Prisma.sql`CASE typeof(createdAt) WHEN 'integer' THEN createdAt
  ELSE CAST(round((julianday(createdAt) - 2440587.5) * 86400000) AS INTEGER) END`;

async function loadRows(db: QueueDb, taskIds: string[], runIds: string[]) {
  // Keep SQLite bind counts bounded even when the user has many unfinished jobs.
  function chunks(ids: string[]) {
    return Array.from({ length: Math.ceil(ids.length / 400) }, (_, index) => ids.slice(index * 400, index * 400 + 400));
  }
  const [tasks, runs] = await Promise.all([
    Promise.all(chunks(taskIds).map(ids => db.generationTask.findMany({ where: { id: { in: ids } }, include }))),
    Promise.all(chunks(runIds).map(ids => db.detailRun.findMany({ where: { id: { in: ids } }, include: runInclude }))),
  ]);
  return { tasks: tasks.flat(), runs: runs.flat() };
}

async function loadQueueContext(db: QueueDb) {
  // Candidate conditions are intentionally broad. Final display status is decided by buildTaskQueue.
  const [taskIds, runIds] = await Promise.all([
    db.$queryRaw<Id[]>`SELECT id FROM GenerationTask
      WHERE status NOT IN ('SUCCESS', 'CANCELED')
        OR json_extract(inputPayload, '$.workflow') = 'detail-batch-v1'
        OR (json_extract(inputPayload, '$.workflow') = 'image-translation-v1' AND EXISTS (
          SELECT 1 FROM json_each(GenerationTask.outputPayload, '$.images') i WHERE i.type = 'object'
            AND (json_extract(i.value, '$.status') IN ('UNCERTAIN','FAILED')
              OR json_extract(i.value, '$.upstreamTask.id') IS NOT NULL)))
        OR json_type(outputPayload, '$.currentTaskId') = 'text'
        OR json_extract(outputPayload, '$.failedItems') > 0
        OR json_extract(outputPayload, '$.imageOutcome') = 'uncertain'
        OR json_extract(outputPayload, '$.upstreamImageTask.id') IS NOT NULL`,
    db.$queryRaw<Id[]>`SELECT id FROM DetailRun
      WHERE status NOT IN ('COMPLETED', 'CANCELED')
        OR EXISTS (SELECT 1 FROM json_each(DetailRun.checkpoint, '$.requests') r
          WHERE r.type = 'object' AND (json_extract(r.value, '$.state') IN ('failed','rejected')
            OR json_extract(r.value, '$.upstreamTask.status') = 'failed'))`,
  ]);
  const { tasks, runs } = await loadRows(db, byIds(taskIds), byIds(runIds));
  const relationships = queueRelationships(tasks, runs);
  const missingRuns = [...relationships.childRunIds].filter((id): id is string => typeof id === "string" && !relationships.runsById.has(id));
  const children = (await loadRows(db, [], missingRuns)).runs;
  for (const child of children) relationships.runsById.set(child.id, child);
  return { items: buildTaskQueue(tasks, runs, Date.now(), relationships), relationships };
}

export async function readOpenQueue() {
  return prisma.$transaction(async db => (await loadQueueContext(db)).items.filter(taskShouldShow), { timeout: 30000 });
}

function finishedCursor(key: Key) {
  return JSON.stringify([Number(key.time), key.source, key.id]);
}

function parseCursor(value: string | null): Key | null {
  if (!value) return null;
  try {
    const [time, source, id] = JSON.parse(value);
    if (Number.isSafeInteger(time) && (source === "run" || source === "task") && typeof id === "string" && id.length <= 128)
      return { time: BigInt(time), source, id };
  } catch { /* An invalid cursor starts at the first page. */ }
  return null;
}

export async function readFinishedQueue(options: { cursor: string | null; kind: string | null; search: string }) {
  return prisma.$transaction(async db => {
    const { items, relationships } = await loadQueueContext(db);
    const projected = new Map(items.map(item => [item.id, item]));
    const search = options.search.trim().toLocaleLowerCase();
    let cursor = parseCursor(options.cursor);
    const matches: { key: Key; item: TaskQueueItem }[] = [];
    const limit = 20, batchSize = 60, now = Date.now();
    while (matches.length <= limit) {
      // Merge the two sources using a stable key, with no fixed history cutoff.
      const boundary = cursor ? Prisma.sql`WHERE (time, source, id) < (${cursor.time}, ${cursor.source}, ${cursor.id})` : Prisma.empty;
      const keys = await db.$queryRaw<Key[]>`SELECT id, source, time FROM (
        SELECT id, 'task' AS source, ${timeKey} AS time FROM GenerationTask
        UNION ALL SELECT id, 'run' AS source, ${timeKey} AS time FROM DetailRun
      ) ${boundary} ORDER BY time DESC, source DESC, id DESC LIMIT ${batchSize}`;
      if (!keys.length) break;
      const unprojected = keys.filter(key => !projected.has(`${key.source}:${key.id}`)
        && !(key.source === "run" ? relationships.childRunIds : relationships.childTaskIds).has(key.id));
      const { tasks, runs } = await loadRows(db, byIds(unprojected.filter(key => key.source === "task")), byIds(unprojected.filter(key => key.source === "run")));
      const pageItems = new Map(buildTaskQueue(tasks, runs, now, relationships).map(item => [item.id, item]));
      for (const key of keys) {
        const id = `${key.source}:${key.id}`;
        const item = projected.get(id) ?? pageItems.get(id);
        if (item && !taskShouldShow(item) && (!options.kind || options.kind === "all" || options.kind === item.kind)
          && item.title.toLocaleLowerCase().includes(search)) matches.push({ key, item });
        if (matches.length > limit) break;
      }
      if (keys.length < batchSize) break;
      cursor = keys.at(-1)!;
    }
    return { items: matches.slice(0, limit).map(row => row.item), nextCursor: matches.length > limit ? finishedCursor(matches[limit - 1].key) : null };
  }, { timeout: 30000 });
}
