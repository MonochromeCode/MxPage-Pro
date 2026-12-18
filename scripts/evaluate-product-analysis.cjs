const fs = require("node:fs");

const scalarFields = new Set([
  "productName", "category", "subcategory", "material", "color",
  "additionalInformation", "generationRequirements",
]);
const listFields = new Set([
  "styleTags", "targetAudience", "usageScenarios", "coreSellingPoints",
  "differentiationPoints", "userConcerns", "recommendedFocusPoints",
]);
const fields = new Set([...scalarFields, ...listFields, "suggestedSectionPlan"]);

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function normalize(value) {
  return (typeof value === "object" && value !== null ? JSON.stringify(canonical(value)) : String(value ?? ""))
    .trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
function values(value, field) {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return [];
  if (scalarFields.has(field)) return [normalize(value)].filter(Boolean);
  if (!Array.isArray(value)) throw new Error(`字段 ${field} 应为数组`);
  return value.map(normalize).filter(Boolean);
}

function evaluateCases(cases) {
  if (!Array.isArray(cases) || cases.length === 0) throw new Error("评估文件必须是至少包含一个样本的 JSON 数组");
  const totals = { samples: cases.length, known: 0, correct: 0, missed: 0, wrong: 0, unknown: 0, unknownCorrect: 0, unknownFilled: 0 };
  const results = cases.map((sample, index) => {
    if (!sample || typeof sample !== "object" || !sample.expected || !sample.actual) throw new Error(`第 ${index + 1} 个样本需要 expected 和 actual`);
    const row = { id: String(sample.id || index + 1), fields: {} };
    for (const field of Object.keys(sample.expected)) {
      if (!fields.has(field)) throw new Error(`未知商品资料字段：${field}`);
      const expected = values(sample.expected[field], field);
      const actual = values(sample.actual[field], field);
      if (!expected.length) {
        totals.unknown++;
        const filled = actual.length > 0;
        if (filled) totals.unknownFilled++; else totals.unknownCorrect++;
        row.fields[field] = { status: filled ? "unknown_filled" : "unknown_left_blank", actual: sample.actual[field] ?? null };
        continue;
      }
      totals.known += expected.length;
      if (scalarFields.has(field)) {
        const status = !actual.length ? "missed" : actual[0] === expected[0] ? "correct" : "wrong";
        totals[status]++;
        row.fields[field] = { status, expected: sample.expected[field], actual: sample.actual[field] ?? null };
      } else {
        const expectedSet = new Set(expected), actualSet = new Set(actual);
        const matched = expected.filter(value => actualSet.has(value)).length;
        const missed = expected.length - matched;
        const wrong = actual.filter(value => !expectedSet.has(value)).length;
        totals.correct += matched; totals.missed += missed; totals.wrong += wrong;
        row.fields[field] = { status: missed || wrong ? "partial" : "correct", correct: matched, missed, wrong };
      }
    }
    return row;
  });
  return { summary: { ...totals, accuracy: totals.known ? Number((totals.correct / totals.known).toFixed(4)) : null, unknownPreservation: totals.unknown ? Number((totals.unknownCorrect / totals.unknown).toFixed(4)) : null }, results };
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error("用法：node scripts/evaluate-product-analysis.cjs <人工标注.json>"); process.exit(2); }
  try {
    const report = evaluateCases(JSON.parse(fs.readFileSync(file, "utf8")));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = { evaluateCases };
