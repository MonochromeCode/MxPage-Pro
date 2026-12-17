import assert from "node:assert/strict";
import test from "node:test";
import { auditXhsPost } from "../lib/detail-runs/xhs-copy-audit";

test("XHS copy audit flags unsupported experience, claims, metrics and engagement bait", () => {
  const issues = auditXhsPost({ title: "亲测最好用的收纳盒", caption: "我用了 7 天，容量提升 30%，评论区求链接，欢迎收藏。", hashtags: ["收纳", "收纳"] });
  assert.deepEqual(new Set(issues.map(issue => issue.kind)), new Set(["experience", "claim", "metric", "engagement", "structure"]));
  assert.ok(issues.some(issue => issue.evidence.includes("7 天")));
});

test("XHS copy audit leaves grounded copy alone", () => {
  const issues = auditXhsPost({ title: "桌面收纳方法", caption: "把常用物品放在顺手的位置，按类别分区。", hashtags: ["收纳", "桌面整理", "生活方法"] });
  assert.deepEqual(issues, []);
});
