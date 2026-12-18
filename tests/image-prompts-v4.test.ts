import assert from "node:assert/strict";
import test from "node:test";
import { materializeImagePrompts } from "../lib/detail-runs/image-prompts-v4";
import { buildTranslationPrompt } from "../lib/translation/prompt";
import { buildXiaohongshuMarkdown } from "../components/xiaohongshu/xiaohongshu-flow-state";
import { xiaohongshuPlanSchema } from "../lib/ai/schemas/xiaohongshu";

test("paid image input uses finalized art direction and exact copy, not an earlier planning prompt", () => {
  const savedBeforeArt = [{ id: "hero", order: 0, visualPrompt: "stale planning objective" }];
  const [generation] = materializeImagePrompts(savedBeforeArt, [{ sectionIndex: 0, prompt: "Cream background; product on the right.", textBlocks: [{ text: "浅棕马克杯" }, { text: "数字：350 ml（示例）" }] }]);
  assert.equal(generation.id, "hero");
  assert.match(generation.visualPrompt, /Cream background/);
  assert.ok(generation.visualPrompt.endsWith("浅棕马克杯\n数字：350 ml（示例）"));
  assert.ok(!generation.visualPrompt.includes("stale planning"));
});

test("out-of-order storyboard entries bind to the matching section index", () => {
  const output = materializeImagePrompts([{ order: 0, visualPrompt: "" }, { order: 1, visualPrompt: "" }], [
    { sectionIndex: 1, prompt: "Detail closeup", textBlocks: [] },
    { sectionIndex: 0, prompt: "Hero composition", textBlocks: [] },
  ]);
  assert.match(output[0].visualPrompt, /^Hero composition/);
  assert.match(output[1].visualPrompt, /^Detail closeup/);
});

test("exact copy drops unpunctuated questions and verification notes while retaining product facts", () => {
  const [image] = materializeImagePrompts([{ order: 0, visualPrompt: "" }], [{
    sectionIndex: 0,
    prompt: "Planning only: 会不会更耐用",
    textBlocks: [
      { text: "这难道不是更好的选择" },
      { text: "会不会更省心" },
      { text: "不能据此判断是否更安全" },
      { text: "容量约 350 ml" },
      { text: "请放在平稳耐热的表面。" },
    ],
  }]);
  assert.deepEqual(image.artDirection.textBlocks.map(block => block.text), ["容量约 350 ml", "请放在平稳耐热的表面。"]);
  assert.match(image.visualPrompt, /^Planning only: 会不会更耐用/);
  assert.match(image.visualPrompt, /Exact copy:\n容量约 350 ml\n请放在平稳耐热的表面。$/);
});

test("translation preserves a genuine question and does not invent an answer for a rhetorical heading", () => {
  const prompt = buildTranslationPrompt("en-US");
  assert.match(prompt, /Keep a genuine question as a question/);
  assert.match(prompt, /rhetorical heading as a natural equivalent without inventing an answer/);
  assert.match(prompt, /Preserve tone, negatives, conditions and warnings/);
  assert.match(prompt, /recommended single-use duration and total product lifetime/);
});

test("the Markdown export starts with publication copy and keeps its paragraph breaks", () => {
  const plan = xiaohongshuPlanSchema.parse({
    coverTitle: "餐桌烛光",
    caption: "灯芯剪至约 5 mm。\n\n放在平稳耐热的表面。",
    pages: [{ title: "点燃前的准备", imagePrompt: "台面用侧光。" }],
  });
  const markdown = buildXiaohongshuMarkdown(plan);
  assert.match(markdown, /^# 餐桌烛光\n\n## 发布文案\n\n灯芯剪至约 5 mm。\n\n放在平稳耐热的表面。/);
  assert.match(markdown, /## 分页脚本\n\n### 1\. 点燃前的准备/);
  assert.doesNotMatch(markdown, /备选标题|读者：|正文：/);
});

test("duplicate or missing storyboard indices stop before paid requests", () => {
  const sections = [{ order: 0, visualPrompt: "" }, { order: 1, visualPrompt: "" }];
  const direction = (sectionIndex: number) => ({ sectionIndex, prompt: "test", textBlocks: [] });
  assert.throws(() => materializeImagePrompts(sections, [direction(0), direction(0)]), /编号重复/);
  assert.throws(() => materializeImagePrompts(sections, [direction(1), direction(2)]), /缺少第 1/);
});
