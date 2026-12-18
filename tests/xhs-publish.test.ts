import test from "node:test";
import assert from "node:assert/strict";

import { normalizeXhsTopics, isLocalXhsPublisherEnabled, isLocalXhsPublishRequest, xhsPublishContentHash, xhsPublishFailureStatus } from "@/lib/detail-runs/xhs-publish";
import { assertXhsDraftMatches } from "@/lib/services/xhs-publish-draft";

test("submission rejects changes to live titles, body, topic identity, and ordered image previews", () => {
  const prepared = { title: "标题", body: "正文", topicTokens: ["topic-id"], images: ["first", "second"] };
  assert.doesNotThrow(() => assertXhsDraftMatches(prepared, { ...prepared, images: [...prepared.images] }));
  for (const changed of [
    { title: "新标题" }, { body: "新正文" }, { topicTokens: ["different-id"] },
    { images: ["second", "first"] }, { images: ["first"] }, { images: ["first", "replacement"] },
  ]) {
    assert.throws(() => assertXhsDraftMatches(prepared, { ...prepared, ...changed }), /本次未发布/);
  }
});

test("publish topics normalize hash prefixes and omit duplicates and empty entries", () => {
  assert.deepEqual(normalizeXhsTopics([" #收纳 ", "生活", "##", "收纳"]), ["收纳", "生活"]);
});

test("publish hash follows the exact normalized content sent to the creator page", () => {
  const first = xhsPublishContentHash(" 标题 ", "正文", ["#收纳"]);
  assert.equal(first, xhsPublishContentHash("标题", " 正文 ", ["收纳"]));
  assert.notEqual(first, xhsPublishContentHash("标题", "正文", ["清洁"]));
});

test("publisher accepts only loopback hosts", () => {
  for (const host of ["localhost:3000", "127.0.0.1:4312", "[::1]:3000"]) assert.equal(isLocalXhsPublishRequest(host), true);
  for (const host of ["mxpage.example:3000", "192.168.1.20:3000", "localhost.attacker.test", "localhost.evil@127.0.0.1", null]) assert.equal(isLocalXhsPublishRequest(host), false);
});

test("a click with no confirmed result becomes uncertain and cannot be replayed automatically", () => {
  assert.equal(xhsPublishFailureStatus(false), "draft_ready");
  assert.equal(xhsPublishFailureStatus(true), "uncertain");
});

test("web publishing requires an explicit opt-in and a loopback-only server", () => {
  assert.equal(isLocalXhsPublisherEnabled("desktop", undefined, undefined), true);
  assert.equal(isLocalXhsPublisherEnabled("web", "1", "1"), true);
  assert.equal(isLocalXhsPublisherEnabled("web", "1", undefined), false);
  assert.equal(isLocalXhsPublisherEnabled("web", "0", "1"), false);
  assert.equal(isLocalXhsPublisherEnabled("web", undefined, "1"), false);
});
