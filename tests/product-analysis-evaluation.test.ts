import { test } from "node:test";
import assert from "node:assert/strict";
const { evaluateCases } = require("../scripts/evaluate-product-analysis.cjs") as { evaluateCases: (cases: unknown[]) => { summary: Record<string, number | null> } };

test("product analysis evaluator counts exact, missed, wrong, and unknown values", () => {
  const report = evaluateCases([{
    id: "synthetic-1",
    expected: { productName: "示例商品", material: "", styleTags: ["简约", "耐用"] },
    actual: { productName: "示例商品", material: "铝合金", styleTags: ["简约", "复古"] },
  }]);
  assert.deepEqual(report.summary, { samples: 1, known: 3, correct: 2, missed: 1, wrong: 1, unknown: 1, unknownCorrect: 0, unknownFilled: 1, accuracy: 0.6667, unknownPreservation: 0 });
});

test("product analysis evaluator rewards leaving unknown facts blank", () => {
  const report = evaluateCases([{ expected: { color: null }, actual: { color: "" } }]);
  assert.equal(report.summary.unknownCorrect, 1);
  assert.equal(report.summary.unknownFilled, 0);
});
