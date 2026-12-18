import test from "node:test";
import assert from "node:assert/strict";
import { buildImageHistory } from "../lib/tasks/image-history";
import type { ApiUsageEntry } from "../lib/monitor/api-usage";
import { taskCenterGroup } from "../lib/tasks/queue";

const sections = [{ id: "one", title: "Hero", currentImageAssetId: null }, { id: "two", title: "Detail", currentImageAssetId: "saved" }];
function entry(overrides: Partial<ApiUsageEntry> = {}): ApiUsageEntry {
  return { id: "call", projectId: "project", sectionId: "one", category: "image_generation", timestamp: "2026-12-18T10:00:00Z", model: "discovered-model", success: true, statusCode: 200, durationMs: 1234, actualCostUsd: null,
    credentialFingerprint: "PRIVATE", errorMessage: "PRIVATE", endpoint: "PRIVATE", providerBaseUrl: "PRIVATE", upstreamTaskId: "PRIVATE", ...overrides } as ApiUsageEntry;
}
test("image history scopes calls to exact project and image, with chronological order", () => {
  const [image] = buildImageHistory("project", sections, [entry(), entry({ id: "old", timestamp: "2026-12-17T10:00:00Z" }), entry({ projectId: "other" }), entry({ sectionId: "other" }), entry({ category: "structured" })]);
  assert.deepEqual(image.calls.map(call => call.id), ["old", "call"]);
  assert.equal(image.saved, false, "API success does not prove local persistence");
});
test("history exposes only selected metadata, distinguishes provider price and estimates", () => {
  const data = buildImageHistory("project", sections, [entry({ actualCostUsd: 0, billing: { costUsd: 5, source: "approximation", ruleVersion: "test", notes: ["PRIVATE"] } })]);
  assert.equal(JSON.stringify(data).includes("PRIVATE"), false);
  assert.equal(data[0].calls[0].costUsd, 0);
  assert.equal(data[0].calls[0].costSource, "provider");
  assert.equal(data[1].saved, true);
  assert.deepEqual(data[1].calls, []);
});
test("failed and interrupted calls never imply zero cost", () => {
  const [image] = buildImageHistory("project", sections, [entry({ success: false, statusCode: 0 })]);
  assert.equal(image.calls[0].costUsd, null);
  assert.equal(image.calls[0].costSource, "unknown");
});
test("a current image cannot make an unrelated request look saved", () => {
  const date = new Date("2026-12-18T10:00:00Z");
  const activeSections = [{ ...sections[1], currentImageAsset: { createdAt: date } }];
  const images = [{ sectionId: "two", assetId: "saved", correctionCount: 1 }];
  const attempts = [
    { id: "legacy", status: "COMPLETED", leaseUntil: null, checkpoint: { workflowVersion: 4, images, requests: { "GENERATE:two": { state: "completed", requestId: "PRIVATE-old" } } } },
    { id: "recent", status: "PARTIAL", leaseUntil: null, checkpoint: { workflowVersion: 5, images, requests: {
      "GENERATE:two:0": { state: "uncertain", resultSource: { url: "PRIVATE" } },
      "GENERATE:two:1": { state: "uncertain" },
    } } },
  ];
  const [image] = buildImageHistory("project", activeSections, [], attempts, [], [{ id: "saved", sectionId: "two", metadata: { requestId: "PRIVATE-new", runId: "single" } }]);
  assert.equal(image.savedAt, date.toISOString());
  assert.deepEqual(image.attempts.map(({ state, current }) => [state, current]), [["unknown", false], ["receipt_only", false], ["uncertain", false]]);
  assert.doesNotMatch(JSON.stringify(image), /PRIVATE/);
  const [matched] = buildImageHistory("project", activeSections, [], [attempts[0]], [], [{ id: "saved", sectionId: "two", metadata: { requestId: "PRIVATE-old", runId: "legacy" } }]);
  assert.equal(matched.attempts[0].state, "saved");
  assert.equal(matched.attempts[0].current, true);
});
test("task center uses disjoint groups and keeps active partial work running", () => {
  assert.equal(taskCenterGroup({ status: "RUNNING", failed: 2 }), "running");
  for (const status of ["WAITING_PROMPTS", "WAITING_SAMPLE_APPROVAL", "PENDING_QUERY", "UNCERTAIN", "PARTIAL", "INTERRUPTED"]) assert.equal(taskCenterGroup({ status }), "attention");
  for (const status of ["SUCCESS", "COMPLETED", "CANCELED"]) assert.equal(taskCenterGroup({ status }), "history");
});
