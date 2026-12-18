import assert from "node:assert/strict";
import test from "node:test";
import { auditXhsClaimSources, auditXhsPost, xhsSourceNotesFromBrief } from "../lib/detail-runs/xhs-copy-audit";
import { findSimilarXhsPosts } from "../lib/detail-runs/xhs-similarity";

test("XHS copy audit flags unsupported experience, claims, metrics and engagement bait", () => {
  const issues = auditXhsPost({ title: "亲测最好用的收纳盒", caption: "我用了 7 天，容量提升 30%，评论区求链接，欢迎收藏。", hashtags: ["收纳", "收纳"] });
  assert.deepEqual(new Set(issues.map(issue => issue.kind)), new Set(["experience", "claim", "metric", "engagement", "structure"]));
  assert.ok(issues.some(issue => issue.evidence.includes("7 天")));
});

test("XHS copy audit leaves grounded copy alone", () => {
  const issues = auditXhsPost({ title: "桌面收纳方法", caption: "把常用物品放在顺手的位置，按类别分区。", hashtags: ["收纳", "桌面整理", "生活方法"] });
  assert.deepEqual(issues, []);
});

test("XHS style hints leave titles and publication text unchanged", () => {
  const post = { title: "日常收纳", caption: "随着科技的不断发展，让我们拭目以待。" };
  const original = JSON.stringify(post);
  const issues = auditXhsPost(post);
  assert.ok(issues.some(issue => issue.kind === "style" && issue.evidence.includes("随着")));
  assert.equal(JSON.stringify(post), original);
});

test("XHS claim source audit only matches exact user-provided excerpts and present copy", () => {
  const post = {
    title: "说明书标注 800W",
    caption: "额定功率为 800W，未实测耗电表现。",
    claimChecks: [
      { text: "额定功率为 800W", evidence: "额定功率 800W", kind: "fact" as const },
      { text: "续航 8 小时", evidence: "续航 8 小时", kind: "metric" as const },
    ],
  };
  const checks = auditXhsClaimSources(post, "说明书：额定功率 800W");
  assert.deepEqual(checks.map(check => check.status), ["matched", "needs_review"]);
  assert.match(checks[1].message, /与当前文案不一致/);
});

test("XHS source notes are extracted from the saved structured brief", () => {
  assert.equal(xhsSourceNotesFromBrief("内容目的：产品介绍\n已核实素材：官方说明书写明额定功率 800W\n创作要求：自然分享"), "官方说明书写明额定功率 800W");
  assert.equal(xhsSourceNotesFromBrief("已核实素材：未补充；不要虚构个人经历。\n创作要求：自然分享"), "");
});

test("XHS similarity reports repeated notes and skips short or unrelated copy", () => {
  const repeated = "这款收纳盒放在书桌旁边，常用物品按类别分开摆放，拿取时更容易找到每天需要的东西。整理桌面时先留下常用物品，再把其他东西放到固定位置。";
  const results = findSimilarXhsPosts({ title: "桌面收纳", caption: repeated }, [
    { id: "same", title: "桌面收纳", caption: repeated },
    { id: "different", title: "周末早餐", caption: "早晨先准备咖啡和水果，再整理餐桌，出门前给自己留一点安静的时间。" },
    { id: "short", title: "短文", caption: "很实用" },
  ]);
  assert.equal(results[0]?.id, "same");
  assert.ok(results[0].score >= 90);
  assert.ok(!results.some(result => result.id === "different" || result.id === "short"));
  assert.deepEqual(findSimilarXhsPosts({ title: "标题", caption: "太短" }, [{ id: "same", title: "标题", caption: repeated }]), []);
});
