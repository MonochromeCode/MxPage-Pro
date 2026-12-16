import type { CreativeStrategy, PageDirection, ProductBrief } from "./contracts";
import { directionIssues } from "./prompts";

type Page = CreativeStrategy["pages"][number];

export const declarativeCopyRule = "主图、详情图和风格图的标题、正文、标签、参数、步骤和脚注都用具体的陈述或名词短语。禁用问答、设问、反问和试探语气，即使没有问号也一样。未知信息省略；从已确认事实、实际使用动作或场景直接起笔。buyerQuestion 只供内部策划。真实约数、适用范围和使用警示照实保留。";
export const productCopyEvidenceRule = "用商品介绍的口吻写文案，把包装宣称的可信度、核验过程和证据是否充分留在内部。不要用「包装卖点不等于使用效果」「不能据此判断」「盒身标示不代表更安全或更有效」充当标题、正文、标签或脚注。只在包装上出现但缺乏依据的功效，整条略过，不改成肯定卖点；整页只剩核验说明时，换成有依据的规格、款式、商品细节或使用信息。保留真实的使用限制、适用对象、规格范围和必要警示。";

const questionWords = /难道|岂不|怎能|谁说|谁不想|(?:^|[\s，,：:])(?:如何|怎么|怎样|为什么|为何|什么是|什么叫|是否|能否|莫非|何必|何不)|(?:是不是真的|是不是真|是不是|会不会|能不能|有没有|可不可以|值不值得|好不好|是什么|是什么意思|有什么区别|该怎么选|怎么样|如何使用|如何选择|吗|么|嗎|呢)[。！!\s]*$/u;
const uncertaintyWording = /待(?:确认|核实|验证|补充)|尚未(?:确认|核实|验证)|有待(?:确认|核实|验证)|(?:到底|究竟)(?:能|可|有|是)|(?:不确定|说不准)(?:是否|能否|有没有|会不会)?|(?:也许|或许|说不定|似乎|可能)(?:更|可以|有助于|有效|能不能|能带来)|(?:^|[\s，,：:])(?:会不会|能不能|有没有|可不可以|值不值得)|\b(?:not sure (?:if|whether)|yet to be (?:confirmed|verified)|who says|(?:why|how) (?:would|does|can) (?:it|this|you))\b/iu;
const reviewWording = [
  /(?:是|为|属于|只是|仅是|仅)(?:包装|外盒|盒身)(?:上)?(?:的)?(?:卖点|宣称|宣传|标示|标注)/u,
  /(?:不能|无法|不可|不足以)(?:仅凭|据此|直接|由此)(?:来)?(?:判断|确认|推断|证明|验证)/u,
  /(?:不等于|不代表|并非)(?:更|实际|真实|经过|经)*(?:使用效果|功效|安全|有效|性能|检测|认证|实测|测试|效果保证)/u,
  /\b(?:packaging claim|cannot be inferred from|does not (?:prove|establish|imply) (?:actual |greater |better )?(?:efficacy|effectiveness|performance|safety))\b/iu,
];
const isUnpublishableClaim = (text: string) => uncertaintyWording.test(text) || reviewWording.some(pattern => pattern.test(text));

function isCopyQuestion(text: string) {
  return /[?？¿؟]/u.test(text) || questionWords.test(text.trim());
}

export function needsCopyRewrite(text: string) {
  return isCopyQuestion(text) || isUnpublishableClaim(text);
}

function statements(text: string) {
  // Avoid stripping a caveat and accidentally turning the adjacent claim into a promise.
  if (isUnpublishableClaim(text)) return "";
  if (!isCopyQuestion(text)) return text;
  return (text.match(/[^。！？!?\n؟]+[。！？!?؟]?/gu) ?? [])
    .map(line => line.trim()).filter(line => line && !isCopyQuestion(line)).join(" ");
}

export function declarativePageHeading(page: Page, brief: ProductBrief) {
  return statements(page.conclusion) ||
    brief.facts.find(fact => page.factIds.includes(fact.id) && fact.label.trim() &&
      !needsCopyRewrite(fact.label) && !needsCopyRewrite(fact.value))?.label ||
    statements(brief.identity) || "商品展示";
}

export function declarativeDirection(direction: PageDirection, page: Page, brief: ProductBrief): PageDirection {
  if (!direction.copyBlocks?.some(block => needsCopyRewrite(block.text))) return direction;
  const copyBlocks = direction.copyBlocks.flatMap(block => {
    if (!needsCopyRewrite(block.text)) return [block];
    const retained = statements(block.text);
    if (retained) return [{ ...block, text: retained }];
    if (block.role === "headline") {
      const factIds = brief.facts.filter(fact => block.factIds.includes(fact.id) || page.factIds.includes(fact.id)).map(fact => fact.id);
      const headings = [declarativePageHeading(page, brief), declarativePageHeading({ ...page, conclusion: "", factIds }, brief), "商品展示"];
      const text = headings.find(text => !directionIssues({ ...direction, textBlocks: [], copyBlocks: [{ ...block, text, factIds }] }, brief).length);
      return text ? [{ ...block, text, factIds }] : [];
    }
    if (isUnpublishableClaim(block.text)) return [];
    const facts = brief.facts.filter(fact => block.factIds.includes(fact.id) && fact.value.trim() && !needsCopyRewrite(fact.value));
    return facts.length ? [{ ...block, text: facts.map(fact => fact.value).join("；") }] : [];
  });
  const ids = new Set(copyBlocks.map(block => block.id));
  const contentUnits = direction.contentUnits?.flatMap(unit => {
    const textBlockIds = unit.textBlockIds.filter(id => ids.has(id));
    return textBlockIds.length ? [{ ...unit, textBlockIds }] : [];
  });
  return { ...direction, copyBlocks, contentUnits };
}
