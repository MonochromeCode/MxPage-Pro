/** Shared editorial policy. Facts and exact-copy contracts outrank style preferences. */
export const naturalWritingPolicy = `MXPAGE_NATURAL_WRITING_V1
适用范围：你新写的选题、标题、正文、图上文案、策划说明、补充建议与分析解释，按目标语言和使用场景自然表达。
先说清具体对象、动作、条件或已有事实。保留用户或品牌原有语气；商品说明要准确，小红书正文可以有生活语气，技术分析保留术语，不把所有内容强改成口语。
删除没有独立信息的时代背景开场、客服问候、空泛赞美、假对比、强凑排比、复述标题和结尾喊口号。不要默认套用“随着…不断发展”“不仅仅是…更是…”“赋能美好生活”“总而言之，让我们…”或“希望这对你有帮助”。真实对比、因果、顺序和有内容的总结照常保留。
形容词不能代替信息。同一事实不要轮换同义词反复讲，不为凑三点或填满版面扩写；段落按意思连贯展开，不机械使用相同句式、短句碎片、装饰表情、粗体或破折号。小红书也不默认添加“家人们”“绝绝子”“闭眼冲”或求赞求藏；用户明确的账号口吻可保留，但不能覆盖事实边界。
“具体”只能来自输入与已确认资料：不要补造经历、情绪、测评、销量、专家、报告、引语或数字。不要把“可能、约、据称、计划、仅限、尚未验证”变成确定结论，不删否定、比较范围、适用条件和警示。风格样本只学表达，不移入其中的事实和经历。
数据保护优先：JSON字段名、枚举、ID、URL、代码、型号、品牌、数值、单位、表格数据、来源原文和需要逐字保留的引用保持原样。识别/OCR/事实提取逐字保留证据，不润色原文。翻译用自然目标语完整传达原义，不能删减、增补事实或强化承诺。用户指定必须保留或已经确认的成稿逐字保留，风格规则不能覆盖 Exact copy、已批准提示词或文字渲染要求。
只在本次响应内完成写作与自查：检查是否套话、重复、虚构或丢失限定，然后按原任务的格式只输出最终结果。不输出编辑过程、自评分或“已去AI味”等说明，不改变JSON结构，不为润色请求重试或额外调用。
Write naturally in the requested language and genre. Preserve the writer's voice, facts, attribution, uncertainty, scope, negatives, numbers and units. Avoid stock intros, empty praise, artificial contrasts, forced triads, repetitive summaries and chatbot wrappers. Keep meaningful comparisons and necessary technical terms. Never invent personal experience, sources or measurements to sound human. Exact copy, approved wording, quotations, OCR evidence, identifiers and structured contracts take priority over style. Self-edit within this response only; return the required final output without commentary or scores.`;

export function withNaturalWritingPolicy(system: string) {
  return system.includes("MXPAGE_NATURAL_WRITING_V1") ? system : `${naturalWritingPolicy}\n\n${system}`;
}

/** Image requests need copy guidance, without the text transport's JSON instructions. */
export const naturalImageCopyPolicy = "新增文案用目标语言和用户或品牌的原有语气，直接写具体对象、动作或已有事实。删空泛时代开场、假对比、强凑排比、重复赞美和口号式收尾；不用模板网络热词填空，不强改技术术语和有信息的对比。不为显得真实编造经历、情绪、来源、测评或数字。保留数值、单位、约数、否定、范围与警示。已经指定的成稿、Exact copy、已批准提示词、原包装标识优先，逐字绘制，不借润色擅自改动。Use natural target-language copy without stock intros, empty praise, forced triads or repeated slogans. Never invent experience or evidence. Preserve facts and qualifiers. Exact copy and approved wording override style preferences.";

export type WritingIssue = { kind: "opener" | "contrast" | "praise" | "authority" | "closer" | "wrapper"; evidence: string; message: string };
const patterns: { kind: WritingIssue["kind"]; pattern: RegExp; message: string }[] = [
  { kind: "opener", pattern: /在这个(?:日新月异|瞬息万变|飞速发展)的时代|随着[^。！？\n]{1,20}的(?:不断|飞速|快速)发展|\b(?:in today['’]s (?:fast[- ]paced|ever[- ]evolving) world|let['’]s delve into)\b/iu, message: "开场可能只有背景铺垫，试着直接写主题里的对象、动作或事实。" },
  { kind: "contrast", pattern: /不仅(?:仅)?是[^。！？\n]{1,36}[，,]\s*更是|\bnot (?:just|merely)\b[^.!?\n]{1,60}\bbut (?:also|a)\b/iu, message: "检查这处对比是否提供了两条不同信息；只有抬高语气时可直接说重点。" },
  { kind: "praise", pattern: /赋能美好生活|开启[^。！？\n]{0,12}全新篇章|彰显了[^。！？\n]{0,24}(?:不懈追求|卓越品质)|\b(?:a testament to (?:our|their) (?:unwavering )?commitment|revolutionize your everyday life)\b/iu, message: "这处赞美较空泛，可换成资料中已有的特点；没有依据时少写一句。" },
  { kind: "authority", pattern: /专家一致认为|研究表明|业内人士指出|\b(?:experts agree|studies show)\b/iu, message: "这处借用了研究或专家，请核对是否附有可追溯来源，不要补造出处。" },
  { kind: "closer", pattern: /(?:总而言之|综上所述)[，,]?\s*让我们[^。！？\n]{0,30}|让我们拭目以待|\b(?:in conclusion,? let us|the possibilities are endless)\b/iu, message: "收尾可能没有新增信息，可停在最后一条具体结论或行动上。" },
  { kind: "wrapper", pattern: /希望这(?:些|个)?(?:对你|对您|能)[^。！？\n]{0,12}帮助|以下是为[你您][^。！？\n]{0,16}(?:打造|整理|生成)的|\b(?:I hope (?:this|you find this) (?:helps|helpful)|here is (?:the|your) (?:requested|polished) (?:article|copy))\b/iu, message: "这句像交付说明，独立正文里可以去掉，保留实际内容。" },
];

/** Advisory patterns, never an authorship detector, score, deletion or retry trigger. */
export function inspectNaturalWriting(text: string): WritingIssue[] {
  return patterns.flatMap(({ kind, pattern, message }) => {
    const match = text.match(pattern);
    return match ? [{ kind, evidence: match[0], message }] : [];
  });
}
