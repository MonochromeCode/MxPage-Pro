import { z } from "zod";
import { conciseProductObservation } from "../product-observations";
import { comparableSourceValue, type SourceConflict } from "./source-review";

export const recognitionGapSchema = z.object({
  id: z.string().trim().min(1).max(100),
  label: z.string().trim().min(1).max(40),
  reason: z.enum(["missing", "unreadable"]),
  sourceId: z.string().nullable(),
});
type RecognitionGap = z.infer<typeof recognitionGapSchema>;

export const recognitionGapRules = `missingFields 最多八项，只列本套详情页必须核对、且无法从原图或描述确定的字段。
每个字段使用唯一、稳定的 id，一条只问一项；按对成稿的影响排序。label 只写简短字段名，如“型号”“净重”“适用炉具”，省略“外盒标注”“图片底部标注”等来源描述，不写问题或解释。不同规格或部件用完整字段名区分，例如“整机净重”和“包装毛重”。
未提供填 reason: missing、sourceId: null；相关原图文字模糊时填 reason: unreadable，sourceId 填对应的商品原图 ID，无对应图填 null。
已有明确答案、用户已说明未知或不展示、以及本次不影响成稿的字段都跳过。资料之间取值不一致时只列在 conflicts。没有需要补充的字段时返回空数组。`;

function shortQuestion(label: string) {
  const numericOrIdentifier = /(?:型号|货号|容量|容积|尺寸|高度|宽度|长度|厚度|直径|重量|净重|数量|电压|功率)$/;
  return `${label}${numericOrIdentifier.test(label) ? "是多少" : "是什么"}？`;
}

/** Keep user facing recognition copy declarative and concise. */
export function recognitionPrompt(field: { label?: string; question: string }) {
  const label = conciseProductObservation(field.label || field.question)
    .replace(/[？?。！!]+$/u, "")
    .replace(/(?:是多少|是什么|有哪些|哪种|哪个|什么)\s*$/u, "")
    .trim();
  return label ? `请填写${label}` : "请补充商品资料";
}

export function recognitionFieldKey(label: string) {
  return comparableSourceValue(label).toLowerCase();
}

export function prepareRecognitionGaps(
  gaps: RecognitionGap[],
  imageIds: Set<string>,
) {
  const fields: Array<RecognitionGap & { question: string }> = [];
  const byLabel = new Map<string, (typeof fields)[number]>();
  const aliases = new Map<string, string>();
  for (const gap of gaps) {
    const label = conciseProductObservation(gap.label)
      .replace(/^(?:外盒|包装(?:盒|袋)?|铭牌|说明书)(?:上|正面|背面|底部)?(?:标注|标|标有|印有|注明)\s*[:：]\s*/u, "")
      .replace(/[：:？?。]+$/u, "").trim();
    if (!label) continue;
    const key = recognitionFieldKey(label);
    const sourceId = gap.reason === "unreadable" && gap.sourceId && imageIds.has(gap.sourceId) ? gap.sourceId : null;
    const existing = byLabel.get(key);
    if (existing) {
      if (!aliases.has(gap.id)) aliases.set(gap.id, existing.id);
      if (!existing.sourceId && sourceId) Object.assign(existing, { reason: "unreadable", sourceId });
      continue;
    }
    if (aliases.has(gap.id)) continue;
    const field = { ...gap, label, sourceId, question: shortQuestion(label) };
    fields.push(field);
    byLabel.set(key, field);
    aliases.set(gap.id, gap.id);
  }
  return { fields, aliases };
}

export function missingFieldLabel(field: { label?: string; question: string }) {
  return field.label ?? field.question;
}

export function conflictQuestion(conflict: SourceConflict) {
  const values = [...new Map(conflict.options.map(({ value }) => [comparableSourceValue(value), value])).values()];
  return values.length === 2 && values.every(value => value.length <= 24)
    ? `请确认${conflict.label}，可采用${values[0]}或${values[1]}`
    : `请确认${conflict.label}`;
}
