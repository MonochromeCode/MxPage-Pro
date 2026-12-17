import assert from "node:assert/strict";
import { test } from "node:test";
import { conflictQuestion, prepareRecognitionGaps, recognitionPrompt } from "../lib/detail-runs/v5/recognition-gaps";

test("recognition copy uses direct instructions", () => {
  assert.equal(recognitionPrompt({ label: "型号", question: "型号是多少？" }), "请填写型号");
  assert.equal(recognitionPrompt({ label: "材质", question: "材质是什么？" }), "请填写材质");
});

test("conflict copy lists candidate values without a question", () => {
  assert.equal(conflictQuestion({ label: "容量", fieldId: "capacity", use: "specification", options: [
    { value: "400 mL", sourceId: "a", evidence: "400 mL" },
    { value: "500 mL", sourceId: "b", evidence: "500 mL" },
  ] }), "请确认容量，可采用400 mL或500 mL");
});

test("recognition gaps remove source wording and keep a direct prompt", () => {
  const { fields } = prepareRecognitionGaps([{ id: "model", label: "外盒标注：型号", reason: "missing", sourceId: null }], new Set());
  assert.equal(fields[0].label, "型号");
  assert.equal(fields[0].question, "型号是多少？");
  assert.equal(recognitionPrompt(fields[0]), "请填写型号");
});

test("legacy fields without labels still produce a short prompt", () => {
  assert.equal(recognitionPrompt({ question: "型号是多少？" }), "请填写型号");
  assert.equal(recognitionPrompt({ question: "适用炉具是什么？" }), "请填写适用炉具");
});
