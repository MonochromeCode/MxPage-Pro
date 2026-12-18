CREATE TABLE "XhsSchedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "dueAt" DATETIME NOT NULL,
    "projectId" TEXT,
    "topicId" TEXT,
    "label" TEXT NOT NULL,
    "contentHash" TEXT,
    "approvalId" TEXT,
    "message" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "XhsSchedule_approvalId_key" ON "XhsSchedule"("approvalId");
CREATE INDEX "XhsSchedule_status_dueAt_idx" ON "XhsSchedule"("status","dueAt");
CREATE INDEX "XhsSchedule_createdAt_idx" ON "XhsSchedule"("createdAt");
