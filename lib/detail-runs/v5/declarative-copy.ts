import type { CreativeStrategy, PageDirection, ProductBrief } from "./contracts";
import { directionIssues } from "./prompts";

type Page = CreativeStrategy["pages"][number];

export const declarativeCopyRule = "成稿的标题、正文、标签和脚注用简洁陈述或名词短语，直接给顾客结论，不用疑问句、反问句、问号或问答式标题。buyerQuestion 只供内部策划。示例：用「97% 和 98% 为天然来源比例」替代「97% 和 98% 是什么意思？」；仅在有对应依据时使用具体数字，保留单位和必要限定。";

const questionWords = /(?:^|[\s，,：:])(?:如何|怎么|怎样|为什么|为何|什么是|什么叫|是否|能否)|(?:是什么|是什么意思|有什么区别|该怎么选|怎么样|如何使用|如何选择|吗|么|嗎)[。！!\s]*$/u;

export function isCopyQuestion(text: string) {
  return /[?？¿؟]/u.test(text) || questionWords.test(text.trim());
}

function statements(text: string) {
  if (!isCopyQuestion(text)) return text;
  return (text.match(/[^。！？!?\n؟]+[。！？!?؟]?/gu) ?? [])
    .map(line => line.trim()).filter(line => line && !isCopyQuestion(line)).join(" ");
}

export function declarativePageHeading(page: Page, brief: ProductBrief) {
  return statements(page.conclusion) ||
    brief.facts.find(fact => page.factIds.includes(fact.id) && fact.label.trim() && !isCopyQuestion(fact.label))?.label ||
    statements(brief.identity) || "商品展示";
}

export function declarativeDirection(direction: PageDirection, page: Page, brief: ProductBrief): PageDirection {
  if (!direction.copyBlocks?.some(block => isCopyQuestion(block.text))) return direction;
  const copyBlocks = direction.copyBlocks.flatMap(block => {
    if (!isCopyQuestion(block.text)) return [block];
    const retained = statements(block.text);
    if (retained) return [{ ...block, text: retained }];
    if (block.role === "headline") {
      const factIds = brief.facts.filter(fact => block.factIds.includes(fact.id) || page.factIds.includes(fact.id)).map(fact => fact.id);
      const headings = [declarativePageHeading(page, brief), declarativePageHeading({ ...page, conclusion: "", factIds }, brief), "商品展示"];
      const text = headings.find(text => !directionIssues({ ...direction, textBlocks: [], copyBlocks: [{ ...block, text, factIds }] }, brief).length);
      return text ? [{ ...block, text, factIds }] : [];
    }
    const facts = brief.facts.filter(fact => block.factIds.includes(fact.id) && fact.value.trim() && !isCopyQuestion(fact.value));
    return facts.length ? [{ ...block, text: facts.map(fact => fact.value).join("；") }] : [];
  });
  const ids = new Set(copyBlocks.map(block => block.id));
  const contentUnits = direction.contentUnits?.flatMap(unit => {
    const textBlockIds = unit.textBlockIds.filter(id => ids.has(id));
    return textBlockIds.length ? [{ ...unit, textBlockIds }] : [];
  });
  return { ...direction, copyBlocks, contentUnits };
}
