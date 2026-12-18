import assert from "node:assert/strict";
import test from "node:test";
import { confirmedProductFactSources } from "../lib/detail-runs/confirmed-product-facts";

test("only user-confirmed V5 facts with a source are reusable", () => {
  const confirmed = {
    workflowVersion: 5,
    inputConfirmed: true,
    brief: {
      identity: "咖啡机",
      facts: [
        { id: "power", label: "额定功率", value: "800W", sourceId: "asset-manual" },
        { id: "capacity", label: "容量", value: "待核实", sourceId: "description" },
        { id: "origin", label: "产地", value: "中国", sourceId: "" },
      ],
    },
  };
  const draft = { workflowVersion: 5, inputConfirmed: false, brief: confirmed.brief };
  const old = { workflowVersion: 4, inputConfirmed: true, brief: confirmed.brief };
  const result = confirmedProductFactSources([
    { id: "confirmed", name: "咖啡机资料", detailRuns: [{ checkpoint: confirmed }] },
    { id: "draft", name: "未确认资料", detailRuns: [{ checkpoint: draft }] },
    { id: "v4", name: "历史资料", detailRuns: [{ checkpoint: old }] },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].identity, "咖啡机");
  assert.deepEqual(result[0].facts, [{ id: "power", label: "额定功率", value: "800W", sourceId: "asset-manual" }]);
});
