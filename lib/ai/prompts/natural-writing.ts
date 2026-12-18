/** Shared editorial policy. Facts and exact-copy contracts outrank style preferences. */
export const naturalWritingPolicy = `MXPAGE_NATURAL_WRITING_V1
只润色这次新写的文字。用目标语言，保留用户或品牌的口吻。开头交代读者关心的对象、动作或条件；标题先说要点，正文再补依据、做法、适用范围或例外。保留真正有用的对比、因果和术语。
一句话换个商品或主题也成立时，优先换成输入中已有的细节；没有依据就删掉。删通用开场、空泛赞美、硬凑排比、复述标题和口号式结尾。段落按意思展开，不强求相同长度。
不要补造经历、来源、引语、测评、销量或数字。保留原有否定、约数、适用条件和警示；风格样本只参考用词和节奏。
识别/OCR/事实提取逐字保留证据。结构字段、枚举、ID、URL、品牌、型号、数值、单位、表格、来源原文和需要逐字保留的引用照原样输出。用户指定或已经确认的成稿逐字保留；Exact copy 和已批准提示词优先。
在本次响应内检查有无套话、重复、虚构或丢失限定，按原任务的格式只给结果，不加编辑说明或评分。
Edit only new prose. Lead with a concrete, supported detail; add evidence, an action or a useful qualification rather than restating the headline. Preserve tone, facts, attribution, qualifiers and output format. Do not invent details or rewrite exact copy, quotations, or OCR evidence.`;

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
