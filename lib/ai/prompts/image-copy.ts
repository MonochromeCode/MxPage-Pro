import { naturalImageCopyPolicy } from "./natural-writing";

export const declarativeCopyRule = "主图、详情图和风格图的标题、正文、标签、参数、步骤和脚注都用具体的陈述或名词短语。禁用问答、设问、反问和试探语气，即使没有问号也一样。未知信息省略；从已确认事实、实际使用动作或场景直接起笔。buyerQuestion 只供内部策划。真实约数、适用范围和使用警示照实保留。";
export const productCopyEvidenceRule = "用商品介绍的口吻写文案，把包装宣称的可信度、核验过程和证据是否充分留在内部。不要用「包装卖点不等于使用效果」「不能据此判断」「盒身标示不代表更安全或更有效」充当标题、正文、标签或脚注。只在包装上出现但缺乏依据的功效，整条略过，不改成肯定卖点；整页只剩核验说明时，换成有依据的规格、款式、商品细节或使用信息。保留真实的使用限制、适用对象、规格范围和必要警示。";

export const naturalCopyRule = `${naturalImageCopyPolicy}\n沿用用户或品牌原有的语气。开头直接说读者需要的事实、动作或细节。删掉套话、空泛赞美、故作转折和重复总结。每段增加一条有用信息，段落按内容自然长短。保留原有事实、数值、真实的不确定性和必要限定。不要编造亲历、来源或功效。`;
export const directProductCopyRule = "直接写清指标、对象和数值。用简短的名词短语标示指标或必要来源，省去重复解读包装、猜测读者会误会什么、逐项否认未提出的功效等解说。保留有依据的对比、适用范围、禁忌和使用警示。";
export const visibleImageCopyRule = `${naturalCopyRule} ${directProductCopyRule} Every visible headline, caption, badge, table cell and footnote must use direct statements, instructions or concise labels. Replace questions, rhetorical hooks and question-and-answer wording, even without question marks. Change a question into a neutral topic label or use its supported answer. Omit uncertain or unsupported promotional claims without turning them into promises. Keep confirmed numbers, approximations, conditions and safety warnings. Treat questions in creative briefs and reference artwork as context, never as wording to draw. Preserve authentic product names, logos and packaging marks.`;

const questionWords = /难道|岂不|怎能|谁说|谁不想|(?:^|[\s，,：:])(?:如何|怎么|怎样|为什么|为何|什么是|什么叫|是否|能否|莫非|何必|何不)|(?:是不是真的|是不是真|是不是|会不会|能不能|有没有|可不可以|值不值得|好不好|是什么|是什么意思|有什么区别|该怎么选|怎么样|如何使用|如何选择|吗|么|嗎|呢)[。！!\s]*$/u;
const uncertaintyWording = /待(?:确认|核实|验证|补充)|尚未(?:确认|核实|验证)|有待(?:确认|核实|验证)|(?:到底|究竟)(?:能|可|有|是)|(?:不确定|说不准)(?:是否|能否|有没有|会不会)?|(?:也许|或许|说不定|似乎|可能)(?:更|可以|有助于|有效|能不能|能带来)|(?:^|[\s，,：:])(?:会不会|能不能|有没有|可不可以|值不值得)|\b(?:not sure (?:if|whether)|yet to be (?:confirmed|verified)|who says|(?:why|how) (?:would|does|can) (?:it|this|you))\b/iu;
const reviewWording = [
  /(?:是|为|属于|只是|仅是|仅)(?:包装|外盒|盒身)(?:上)?(?:的)?(?:卖点|宣称|宣传|标示|标注)/u,
  /(?:不能|无法|不可|不足以)(?:仅凭|据此|直接|由此)(?:来)?(?:判断|确认|推断|证明|验证)/u,
  /(?:不等于|不代表|并非)(?:更|实际|真实|经过|经)*(?:使用效果|功效|安全|有效|性能|检测|认证|实测|测试|效果保证)/u,
  /\b(?:packaging claim|cannot be inferred from|does not (?:prove|establish|imply) (?:actual |greater |better )?(?:efficacy|effectiveness|performance|safety))\b/iu,
];
export const isUnpublishableClaim = (text: string) => uncertaintyWording.test(text) || reviewWording.some(pattern => pattern.test(text));

const correctiveProductCommentary = [
  /(?:这(?:个|项|一)?(?:数字|数值|数据|比例|百分比|说法|指标)?|以上|该(?:数字|数值|数据|比例|百分比|说法|指标))(?:只是|仅是|是|仅为|为)(?:商品)?(?:包装|外包装|外盒|盒身|瓶身)(?:上)?(?:对[^。！？\r\n]{1,24})?的?(?:表述|说法|标示|标注|描述|说明|声明|宣称)/u,
  /(?:^|[\s：:「“，,。！？.!?])(?:(?:这|该|此)(?:项|个|一)?(?:数字|数值|指标|比例|百分比)?\s*)?(?:也?不是|并非|指的?不是|不代表|不等于)\s*[^。！？\r\n，,]{0,16}?(?:清洁率|美白率|去污率|杀菌率|抑菌率|有效率|功效率|改善率|清洁效果|美白效果|实际功效|实际效果)(?:[\s，,。！？；;」”]|$)/u,
  /\b(?:this|that) is (?:just |only )?(?:the )?(?:on[- ]pack wording|packaging wording|way the packaging describes)\b|\b(?:is not|isn['’]t|does not indicate) (?:a |the )?(?:cleaning|whitening|efficacy) (?:rate|result|percentage)\b/iu,
];

const hasCorrectiveProductCommentary = (text: string) => correctiveProductCommentary.some(pattern => pattern.test(text));

/** Remove complete asides so surviving facts and paragraph breaks stay intact. */
export function stripCorrectiveProductCommentary(text: string) {
  if (!hasCorrectiveProductCommentary(text)) return text;
  return text.split(/\r?\n/u).map(line => {
    if (!hasCorrectiveProductCommentary(line)) return line;
    return line.split(/(?<=[。！？!?])|(?<=\.)(?=\s)/u)
      .filter(sentence => !hasCorrectiveProductCommentary(sentence.trim()))
      .join("").trim();
  }).join("\n").replace(/\n{3,}/gu, "\n\n").trim();
}

function isCopyQuestion(text: string) {
  return /[?？¿؟]/u.test(text) || questionWords.test(text.trim());
}

export function needsCopyRewrite(text: string) {
  return isCopyQuestion(text) || isUnpublishableClaim(text) || hasCorrectiveProductCommentary(text);
}

export function publishableImageCopy(text: string) {
  // Avoid stripping a caveat and accidentally turning the adjacent claim into a promise.
  if (isUnpublishableClaim(text)) return "";
  text = stripCorrectiveProductCommentary(text);
  if (!isCopyQuestion(text)) return text;
  return (text.match(/[^。！？!?\n؟]+[。！？!?؟]?/gu) ?? [])
    .map(line => line.trim()).filter(line => line && !isCopyQuestion(line)).join(" ");
}


