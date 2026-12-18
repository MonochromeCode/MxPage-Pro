import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { PromptReviewPanel } from "../components/editor/prompt-review-panel";

test("prompt review suggests edits to visible copy without inspecting instruction examples or blocking confirmation", () => {
  const review = { revision: 1, pages: [{ sectionId: "hero", kind: "HERO" as const, title: "杯子", prompt: "Avoid phrases like 让我们拭目以待\nExact copy:\n容量约 300 ml，仅限室内。" }] };
  const unchanged = JSON.stringify(review);
  const cleanHtml = renderToStaticMarkup(<PromptReviewPanel review={review} busy={false} onSubmit={async () => true}/>);
  assert.ok(!cleanHtml.includes("文案表达建议"));
  const flagged = { ...review, pages: [{ ...review.pages[0], prompt: "Cream background\nExact copy:\n随着技术的不断发展，杯子容量约 300 ml。" }] };
  const html = renderToStaticMarkup(<PromptReviewPanel review={flagged} busy={false} onSubmit={async () => true}/>);
  assert.ok(html.includes("文案表达建议"));
  assert.ok(html.includes("不会自动修改，也不影响确认"));
  assert.doesNotMatch(html, /<button[^>]*\sdisabled(?:=|\s|>)/);
  assert.equal(JSON.stringify(review), unchanged);
});
