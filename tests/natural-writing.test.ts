import assert from "node:assert/strict";
import test from "node:test";
import { inspectNaturalWriting, naturalWritingPolicy, withNaturalWritingPolicy } from "../lib/ai/prompts/natural-writing";
import { naturalCopyRule, visibleImageCopyRule } from "../lib/ai/prompts/image-copy";
import { buildTranslationPrompt } from "../lib/translation/prompt";
import { createXhsPromptPack } from "../lib/detail-runs/xhs-rules";

test("editorial hints identify specific Chinese and English patterns without rewriting", () => {
  const draft = "随着技术的不断发展，这不仅仅是一个杯子，更是美好生活。专家一致认为它好用。总而言之，让我们拭目以待。希望这对你有帮助。";
  const issues = inspectNaturalWriting(draft);
  assert.deepEqual(issues.map(issue => issue.kind), ["opener", "contrast", "authority", "closer", "wrapper"]);
  assert.ok(issues.every(issue => draft.includes(issue.evidence)));
  assert.ok(inspectNaturalWriting("In today's fast-paced world, the possibilities are endless.").length >= 2);
});
test("real conditions, technical terms, uncertainty and plain voice are not style failures", () => {
  for (const text of [
    "闭环反馈用于调整输出。容量约 300 ml，仅限室内，未验证保温效果。",
    "随着文件数量增加，读取时间也在增长。先保存文件，再关闭窗口。",
    "故障发生在保存阶段，而不是上传阶段。支持导出、搜索和批量重命名。",
    "The result may improve with caching; tests are still in progress. Keep 20–25 °C.",
    "我喜欢这个颜色，不过还没用过。",
  ]) assert.deepEqual(inspectNaturalWriting(text), [], text);
});
test("shared policy is idempotent and preserves the original instruction exactly", () => {
  const source = 'Return JSON: {"model":"A-100","value":"约 300 ml"}. Quote https://example.test unchanged.';
  const result = withNaturalWritingPolicy(source);
  assert.ok(result.endsWith(source));
  assert.equal(withNaturalWritingPolicy(result), result);
  assert.ok(naturalWritingPolicy.includes("识别/OCR/事实提取逐字保留证据"));
  assert.ok(naturalWritingPolicy.includes("已经确认的成稿逐字保留"));
  assert.ok(naturalWritingPolicy.includes("不要补造经历"));
});
test("image copy and translation receive natural writing with exact copy and factual boundaries", () => {
  assert.ok(naturalCopyRule.includes("不为显得真实编造经历"));
  assert.ok(visibleImageCopyRule.includes("Exact copy"));
  for (const language of ["zh-CN", "en-US", "ar-SA"] as const) {
    const prompt = buildTranslationPrompt(language, "Keep model X-100, 20–25 °C, https://example.test");
    assert.ok(prompt.includes("Return only the complete translated image"));
    assert.ok(!prompt.includes("MXPAGE_NATURAL_WRITING_V1"));
    assert.ok(prompt.includes("Do not crop, add claims, summarize"));
    assert.ok(prompt.endsWith("Keep model X-100, 20–25 °C, https://example.test"));
  }
});

test("Xiaohongshu discussion belongs in the caption while the render stage uses exact image copy", () => {
  const brief = "租房做饭，你会为了省台面选小电饭煲吗？";
  const pack = createXhsPromptPack(brief);
  assert.equal(pack.brief, brief);
  assert.match(pack.planning, /问题可以放在 post\.caption/);
  assert.match(pack.planning, /只对配图的可见文字应用以下规则：[^\n]+禁用问答/);
  assert.match(pack.planning, /claimChecks[^\n]+evidence只能逐字摘自/);
  assert.match(pack.render, /render only the Exact copy/);
});
